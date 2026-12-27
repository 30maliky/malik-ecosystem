import fs from "node:fs";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { app, ipcMain } from "electron";

export interface EngineCallRequest {
  engine: string;
  action: string;
  payload?: Record<string, unknown>;
  timeoutMs?: number;
}

export interface EngineCallResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
  durationMs?: number;
}

function getPythonEngineDir(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "engines", "python");
  }
  return path.resolve(__dirname, "..", "..", "..", "engines", "python");
}

function commandExists(cmd: string, args: string[] = ["--version"]): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      execFile(
        cmd,
        args,
        {
          windowsHide: true,
          timeout: 3000
        },
        (err) => {
          resolve(!err);
        }
      );
    } catch {
      resolve(false);
    }
  });
}

interface PythonInvocation {
  command: string;
  args: string[];
  label: string;
  usesUv: boolean;
}

const INVOCATION_CACHE_TTL_MS = 60_000;
let cachedInvocation: { engineDir: string; value: PythonInvocation | null; checkedAt: number } | null = null;

async function resolvePythonInvocation(engineDir: string): Promise<PythonInvocation | null> {
  if (
    cachedInvocation &&
    cachedInvocation.engineDir === engineDir &&
    Date.now() - cachedInvocation.checkedAt < INVOCATION_CACHE_TTL_MS
  ) {
    return cachedInvocation.value;
  }

  const runnerScript = path.join(engineDir, "runner.py");
  if (!fs.existsSync(runnerScript)) {
    cachedInvocation = { engineDir, value: null, checkedAt: Date.now() };
    return null;
  }

  // 1. Prefer `uv` (modern zero-manual-setup Python runner)
  if (await commandExists("uv")) {
    const value: PythonInvocation = {
      command: "uv",
      args: ["run", "--project", engineDir, "python", runnerScript],
      label: "uv",
      usesUv: true
    };
    cachedInvocation = { engineDir, value, checkedAt: Date.now() };
    return value;
  }

  // 2. Fallback to project-local `.venv`
  const venvWin = path.join(engineDir, ".venv", "Scripts", "python.exe");
  const venvUnix = path.join(engineDir, ".venv", "bin", "python");
  const venvPython = process.platform === "win32" ? venvWin : venvUnix;
  if (fs.existsSync(venvPython)) {
    const value: PythonInvocation = {
      command: venvPython,
      args: [runnerScript],
      label: ".venv",
      usesUv: false
    };
    cachedInvocation = { engineDir, value, checkedAt: Date.now() };
    return value;
  }

  // 3. Fallback to system python / py launcher
  const candidates = process.platform === "win32" ? ["python", "py"] : ["python3", "python"];
  for (const bin of candidates) {
    if (await commandExists(bin)) {
      const value: PythonInvocation = {
        command: bin,
        args: [runnerScript],
        label: bin,
        usesUv: false
      };
      cachedInvocation = { engineDir, value, checkedAt: Date.now() };
      return value;
    }
  }

  cachedInvocation = { engineDir, value: null, checkedAt: Date.now() };
  return null;
}

async function callPythonEngine(request: EngineCallRequest): Promise<EngineCallResponse> {
  const startedAt = Date.now();
  const engineDir = getPythonEngineDir();
  const invocation = await resolvePythonInvocation(engineDir);

  if (!invocation) {
    return {
      ok: false,
      error: "Python motoru bulunamadı. Bilgisayarında Python veya `uv` kurulu olduğundan emin ol.",
      durationMs: Date.now() - startedAt
    };
  }

  const rawTimeout = Number(request.timeoutMs ?? 60_000);
  const timeoutMs = Number.isFinite(rawTimeout)
    ? Math.max(1_000, Math.min(300_000, Math.round(rawTimeout)))
    : 60_000;

  return new Promise((resolve) => {
    const child = spawn(invocation.command, invocation.args, {
      cwd: engineDir,
      windowsHide: true,
      env: { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" }
    });
    activeEngineProcesses.add(child);

    let stdout = "";
    let stderr = "";
    let settled = false;

    const finish = (response: EngineCallResponse) => {
      if (settled) return;
      settled = true;
      activeEngineProcesses.delete(child);
      clearTimeout(timer);
      resolve({ ...response, durationMs: Date.now() - startedAt });
    };

    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // ignore
      }
      finish({ ok: false, error: `Motor isteği zaman aşımına uğradı (${timeoutMs}ms).` });
    }, timeoutMs);

    const MAX_STDIO_BYTES = 5 * 1024 * 1024;
    child.stdout.on("data", (chunk: Buffer) => {
      if (stdout.length < MAX_STDIO_BYTES) {
        stdout += chunk.toString("utf8");
      }
    });

    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < MAX_STDIO_BYTES) {
        stderr += chunk.toString("utf8");
      }
    });

    child.on("error", (err) => {
      finish({ ok: false, error: err.message });
    });

    child.on("close", (code) => {
      if (code !== 0) {
        finish({
          ok: false,
          error: stderr.trim() || `Motor çıkış kodu ${code} ile sonlandı.`
        });
        return;
      }

      try {
        const parsed = JSON.parse(stdout.trim()) as EngineCallResponse;
        finish(parsed);
      } catch {
        finish({
          ok: false,
          error: `Motor geçersiz JSON döndürdü: ${stdout.slice(0, 240)}`
        });
      }
    });

    child.stdin.on("error", () => undefined);
    child.stdin.write(
      JSON.stringify({
        engine: request.engine,
        action: request.action,
        payload: request.payload ?? {}
      })
    );
    child.stdin.end();
  });
}

const activeEngineProcesses = new Set<ReturnType<typeof spawn>>();

export function stopAllEngineProcesses(): void {
  for (const child of Array.from(activeEngineProcesses)) {
    try {
      if (process.platform === "win32" && typeof child.pid === "number" && child.pid > 0) {
        const killer = spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
          windowsHide: true,
          stdio: "ignore"
        });
        killer.on("error", () => undefined);
      } else {
        child.kill("SIGTERM");
      }
    } catch {
      // ignore
    }
  }
  activeEngineProcesses.clear();
}

export function registerEngineIpc(): void {
  ipcMain.handle("engine:health", async () => {
    const engineDir = getPythonEngineDir();
    const invocation = await resolvePythonInvocation(engineDir);
    return {
      pythonAvailable: Boolean(invocation),
      pythonCommand: invocation?.label ?? null,
      uvAvailable: Boolean(invocation?.usesUv)
    };
  });

  ipcMain.handle("engine:call", async (_event, request: EngineCallRequest) => {
    if (!request || typeof request.engine !== "string" || typeof request.action !== "string") {
      return { ok: false, error: "Geçersiz motor isteği." };
    }
    return callPythonEngine(request);
  });
}
