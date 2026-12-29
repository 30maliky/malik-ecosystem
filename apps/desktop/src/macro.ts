import { spawn, type ChildProcess } from "node:child_process";
import { ipcMain, type BrowserWindow } from "electron";

export type MacroTriggerMode = "toggle" | "hold";

export interface MacroChannelConfig {
  enabled: boolean;
  mode: MacroTriggerMode;
  toggleKey: string;
  vKey: number;
  minCps: number;
  maxCps: number;
}

export interface MouseMacroConfig {
  left: MacroChannelConfig;
  right: MacroChannelConfig;
  beepEnabled: boolean;
}

export interface MouseMacroStatus {
  running: boolean;
  leftActive: boolean;
  rightActive: boolean;
  config: MouseMacroConfig;
  error?: string;
}

const DEFAULT_LEFT: MacroChannelConfig = {
  enabled: true,
  mode: "toggle",
  toggleKey: "R",
  vKey: 0x52,
  minCps: 14,
  maxCps: 18
};

const DEFAULT_RIGHT: MacroChannelConfig = {
  enabled: true,
  mode: "toggle",
  toggleKey: "F",
  vKey: 0x46,
  minCps: 14,
  maxCps: 18
};

const DEFAULT_CONFIG: MouseMacroConfig = {
  left: { ...DEFAULT_LEFT },
  right: { ...DEFAULT_RIGHT },
  beepEnabled: true
};

let worker: ChildProcess | null = null;
let currentConfig: MouseMacroConfig = cloneConfig(DEFAULT_CONFIG);
let leftActive = false;
let rightActive = false;
let lastError: string | undefined;
let windowGetter: (() => BrowserWindow | null) | null = null;

function cloneConfig(cfg: MouseMacroConfig): MouseMacroConfig {
  return {
    left: { ...cfg.left },
    right: { ...cfg.right },
    beepEnabled: cfg.beepEnabled
  };
}

function sanitizeChannel(
  raw: Partial<MacroChannelConfig> | undefined,
  fallback: MacroChannelConfig,
  selfVKey: number
): MacroChannelConfig {
  const minCps = Math.max(1, Math.min(50, Math.round(Number(raw?.minCps) || fallback.minCps)));
  const maxCps = Math.max(
    minCps,
    Math.min(50, Math.round(Number(raw?.maxCps) || Math.max(minCps, fallback.maxCps)))
  );
  const vKey = Math.max(1, Math.min(254, Math.round(Number(raw?.vKey) || fallback.vKey)));
  const toggleKey = String(raw?.toggleKey || fallback.toggleKey).trim().slice(0, 16) || fallback.toggleKey;
  const enabled = typeof raw?.enabled === "boolean" ? raw.enabled : fallback.enabled;
  // Self-click (e.g. hold LMB to rapid-fire LMB) always runs in "hold" mode to prevent lock-in.
  const rawMode: MacroTriggerMode = raw?.mode === "hold" || raw?.mode === "toggle" ? raw.mode : fallback.mode;
  const mode: MacroTriggerMode = vKey === selfVKey ? "hold" : rawMode;
  return { enabled, mode, toggleKey, vKey, minCps, maxCps };
}

function sanitizeConfig(raw?: Partial<MouseMacroConfig>): MouseMacroConfig {
  return {
    left: sanitizeChannel(raw?.left, DEFAULT_LEFT, 0x01),
    right: sanitizeChannel(raw?.right, DEFAULT_RIGHT, 0x02),
    beepEnabled: typeof raw?.beepEnabled === "boolean" ? raw.beepEnabled : true
  };
}

function getStatusSnapshot(): MouseMacroStatus {
  return {
    running: Boolean(worker && !worker.killed && worker.exitCode === null),
    leftActive,
    rightActive,
    config: cloneConfig(currentConfig),
    error: lastError
  };
}

function emitStatus(): void {
  const win = windowGetter?.();
  if (win && !win.isDestroyed()) {
    win.webContents.send("macro:status", getStatusSnapshot());
  }
}

function buildPowerShellScript(cfg: MouseMacroConfig): string {
  const lEn = cfg.left.enabled ? "$true" : "$false";
  const rEn = cfg.right.enabled ? "$true" : "$false";
  const lHold = cfg.left.mode === "hold" ? "$true" : "$false";
  const rHold = cfg.right.mode === "hold" ? "$true" : "$false";
  const lSelf = cfg.left.vKey === 0x01 ? "$true" : "$false";
  const rSelf = cfg.right.vKey === 0x02 ? "$true" : "$false";
  const lKey = `0x${cfg.left.vKey.toString(16).toUpperCase()}`;
  const rKey = `0x${cfg.right.vKey.toString(16).toUpperCase()}`;
  const lMin = cfg.left.minCps;
  const lMaxEx = cfg.left.maxCps + 1;
  const rMin = cfg.right.minCps;
  const rMaxEx = cfg.right.maxCps + 1;

  const needsMouseHook =
    (cfg.left.enabled && (cfg.left.vKey === 0x01 || cfg.left.vKey === 0x02 || cfg.left.vKey === 0x04)) ||
    (cfg.right.enabled && (cfg.right.vKey === 0x01 || cfg.right.vKey === 0x02 || cfg.right.vKey === 0x04));

  const lBeepOn = cfg.beepEnabled && cfg.left.mode === "toggle" ? "[console]::Beep(920,75);" : "";
  const lBeepOff = cfg.beepEnabled && cfg.left.mode === "toggle" ? "[console]::Beep(460,75);" : "";
  const rBeepOn = cfg.beepEnabled && cfg.right.mode === "toggle" ? "[console]::Beep(760,75);" : "";
  const rBeepOff = cfg.beepEnabled && cfg.right.mode === "toggle" ? "[console]::Beep(380,75);" : "";

  // C# native Win32 bridge with WH_MOUSE_LL hook that ignores LLMHF_INJECTED (0x01 / 0x02)
  // and our own magic dwExtraInfo (0x4D414C4B) events.
  // This lets "Hold LMB to rapid-fire LMB" (or RMB) track ONLY the real physical mouse button
  // so our own synthetic mouse_event clicks never cancel or interfere with the physical hold.
  const csCode = `using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;

namespace U {
  public static class M {
    [StructLayout(LayoutKind.Sequential)]
    private struct POINT { public int x; public int y; }

    [StructLayout(LayoutKind.Sequential)]
    private struct MSLLHOOKSTRUCT {
      public POINT pt;
      public uint mouseData;
      public uint flags;
      public uint time;
      public IntPtr dwExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MSG {
      public IntPtr hwnd;
      public uint message;
      public IntPtr wParam;
      public IntPtr lParam;
      public uint time;
      public POINT pt;
    }

    private delegate IntPtr HookProc(int nCode, IntPtr wParam, IntPtr lParam);
    private static readonly HookProc _proc = HookCallback;
    private static IntPtr _hookId = IntPtr.Zero;
    private static readonly UIntPtr MAGIC = new UIntPtr(0x4D414C4Bu);

    public static volatile bool PhysLmb = false;
    public static volatile bool PhysRmb = false;
    public static volatile bool PhysMmb = false;

    [DllImport("user32.dll")]
    public static extern short GetAsyncKeyState(int vKey);

    [DllImport("user32.dll")]
    private static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, UIntPtr dwExtraInfo);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr SetWindowsHookEx(int idHook, HookProc lpfn, IntPtr hMod, uint dwThreadId);

    [DllImport("user32.dll")]
    private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern int GetMessage(out MSG lpMsg, IntPtr hWnd, uint wMsgFilterMin, uint wMsgFilterMax);

    [DllImport("user32.dll")]
    private static extern bool TranslateMessage(ref MSG lpMsg);

    [DllImport("user32.dll")]
    private static extern IntPtr DispatchMessage(ref MSG lpMsg);

    [DllImport("kernel32.dll", CharSet = CharSet.Auto)]
    private static extern IntPtr GetModuleHandle(string lpModuleName);

    public static void ClickEvent(uint flags) {
      mouse_event(flags, 0, 0, 0, MAGIC);
    }

    private static IntPtr HookCallback(int nCode, IntPtr wParam, IntPtr lParam) {
      if (nCode >= 0) {
        MSLLHOOKSTRUCT info = (MSLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(MSLLHOOKSTRUCT));
        // Ignore injected (synthetic) mouse clicks and our own tagged clicks
        if ((info.flags & 3u) == 0u && info.dwExtraInfo.ToInt64() != 0x4D414C4BL) {
          int msg = wParam.ToInt32();
          if (msg == 0x0201) PhysLmb = true;
          else if (msg == 0x0202) PhysLmb = false;
          else if (msg == 0x0204) PhysRmb = true;
          else if (msg == 0x0205) PhysRmb = false;
          else if (msg == 0x0207) PhysMmb = true;
          else if (msg == 0x0208) PhysMmb = false;
        }
      }
      return CallNextHookEx(_hookId, nCode, wParam, lParam);
    }

    public static bool StartHook() {
      ManualResetEvent ready = new ManualResetEvent(false);
      bool ok = false;
      Thread t = new Thread(() => {
        IntPtr hMod = IntPtr.Zero;
        try {
          using (Process curProc = Process.GetCurrentProcess())
          using (ProcessModule curMod = curProc.MainModule) {
            hMod = GetModuleHandle(curMod.ModuleName);
          }
        } catch {
          hMod = GetModuleHandle(null);
        }
        _hookId = SetWindowsHookEx(14, _proc, hMod, 0);
        ok = (_hookId != IntPtr.Zero);
        ready.Set();
        if (!ok) return;
        MSG msg;
        while (GetMessage(out msg, IntPtr.Zero, 0, 0) > 0) {
          TranslateMessage(ref msg);
          DispatchMessage(ref msg);
        }
      });
      t.IsBackground = true;
      t.Start();
      ready.WaitOne(2000);
      return ok;
    }

    public static bool IsKeyDown(int vKey) {
      if (vKey == 0x01) return PhysLmb;
      if (vKey == 0x02) return PhysRmb;
      if (vKey == 0x04) return PhysMmb;
      return (GetAsyncKeyState(vKey) & 0x8000) != 0;
    }
  }
}`;

  // Non-blocking dual-channel Stopwatch state machine supporting both Toggle and Hold modes
  // (including physical self-click LMB/RMB hold with 80ms single-click grace window).
  return [
    `$cs = @'`,
    csCode,
    `'@`,
    `Add-Type -TypeDefinition $cs`,
    needsMouseHook ? `$hookOk = [U.M]::StartHook(); if (-not $hookOk) { [Console]::Error.WriteLine("Mouse hook baslatilamadi."); exit 1 }` : ``,
    `$r = New-Object System.Random`,
    `$sw = [System.Diagnostics.Stopwatch]::StartNew()`,
    `$lEn = ${lEn}; $lHold = ${lHold}; $lSelf = ${lSelf}; $lAct = $false; $lWas = $false; $lDown = $false; $lRel = 0L; $lNext = 0L; $lHoldAt = 0L`,
    `$rEn = ${rEn}; $rHold = ${rHold}; $rSelf = ${rSelf}; $rAct = $false; $rWas = $false; $rDown = $false; $rRel = 0L; $rNext = 0L; $rHoldAt = 0L`,
    `[Console]::Out.WriteLine("READY"); [Console]::Out.Flush()`,
    `while ($true) {`,
    `  $now = $sw.ElapsedMilliseconds`,
    `  if ($lEn) {`,
    `    $lp = [U.M]::IsKeyDown(${lKey})`,
    `    if ($lHold) {`,
    `      if ($lp -and -not $lWas) { $lHoldAt = $now }`,
    `      $lWant = $lp -and (-not $lSelf -or ($now - $lHoldAt) -ge 140)`,
    `      if ($lWant -and -not $lAct) {`,
    `        $lAct = $true`,
    `        if ($lSelf) { [U.M]::ClickEvent(4); $lNext = $now + 12 } else { $lNext = $now }`,
    `        [Console]::Out.WriteLine("LEFT:ON"); [Console]::Out.Flush()`,
    `      } elseif (-not $lp -and $lAct) {`,
    `        $lAct = $false`,
    `        if ($lDown) { [U.M]::ClickEvent(4); $lDown = $false }`,
    `        [Console]::Out.WriteLine("LEFT:OFF"); [Console]::Out.Flush()`,
    `      }`,
    `    } else {`,
    `      if ($lp -and -not $lWas) {`,
    `        $lAct = -not $lAct`,
    `        if ($lAct) { $lNext = $now; ${lBeepOn} [Console]::Out.WriteLine("LEFT:ON"); [Console]::Out.Flush() }`,
    `        else { if ($lDown) { [U.M]::ClickEvent(4); $lDown = $false } ${lBeepOff} [Console]::Out.WriteLine("LEFT:OFF"); [Console]::Out.Flush() }`,
    `      }`,
    `    }`,
    `    $lWas = $lp`,
    `    if ($lAct) {`,
    `      if (-not $lDown -and $now -ge $lNext) {`,
    `        $d = [math]::Round(1000 / $r.Next(${lMin}, ${lMaxEx}))`,
    `        $h = $r.Next(18, 35)`,
    `        [U.M]::ClickEvent(2)`,
    `        $lDown = $true`,
    `        $lRel = $now + $h`,
    `        $wt = $d - $h + $r.Next(-10, 10); if ($wt -lt 15) { $wt = 15 }`,
    `        $lNext = $lRel + $wt`,
    `      } elseif ($lDown -and $now -ge $lRel) {`,
    `        [U.M]::ClickEvent(4)`,
    `        $lDown = $false`,
    `      }`,
    `    }`,
    `  }`,
    `  if ($rEn) {`,
    `    $rp = [U.M]::IsKeyDown(${rKey})`,
    `    if ($rHold) {`,
    `      if ($rp -and -not $rWas) { $rHoldAt = $now }`,
    `      $rWant = $rp -and (-not $rSelf -or ($now - $rHoldAt) -ge 140)`,
    `      if ($rWant -and -not $rAct) {`,
    `        $rAct = $true`,
    `        if ($rSelf) { [U.M]::ClickEvent(16); $rNext = $now + 12 } else { $rNext = $now }`,
    `        [Console]::Out.WriteLine("RIGHT:ON"); [Console]::Out.Flush()`,
    `      } elseif (-not $rp -and $rAct) {`,
    `        $rAct = $false`,
    `        if ($rDown) { [U.M]::ClickEvent(16); $rDown = $false }`,
    `        [Console]::Out.WriteLine("RIGHT:OFF"); [Console]::Out.Flush()`,
    `      }`,
    `    } else {`,
    `      if ($rp -and -not $rWas) {`,
    `        $rAct = -not $rAct`,
    `        if ($rAct) { $rNext = $now; ${rBeepOn} [Console]::Out.WriteLine("RIGHT:ON"); [Console]::Out.Flush() }`,
    `        else { if ($rDown) { [U.M]::ClickEvent(16); $rDown = $false } ${rBeepOff} [Console]::Out.WriteLine("RIGHT:OFF"); [Console]::Out.Flush() }`,
    `      }`,
    `    }`,
    `    $rWas = $rp`,
    `    if ($rAct) {`,
    `      if (-not $rDown -and $now -ge $rNext) {`,
    `        $d = [math]::Round(1000 / $r.Next(${rMin}, ${rMaxEx}))`,
    `        $h = $r.Next(18, 35)`,
    `        [U.M]::ClickEvent(8)`,
    `        $rDown = $true`,
    `        $rRel = $now + $h`,
    `        $wt = $d - $h + $r.Next(-10, 10); if ($wt -lt 15) { $wt = 15 }`,
    `        $rNext = $rRel + $wt`,
    `      } elseif ($rDown -and $now -ge $rRel) {`,
    `        [U.M]::ClickEvent(16)`,
    `        $rDown = $false`,
    `      }`,
    `    }`,
    `  }`,
    `  if ([U.M]::IsKeyDown(0x7B)) {`,
    `    if ($lAct -or $lDown) { $lAct = $false; if ($lDown) { [U.M]::ClickEvent(4); $lDown = $false }; [Console]::Out.WriteLine("LEFT:OFF"); [Console]::Out.Flush() }`,
    `    if ($rAct -or $rDown) { $rAct = $false; if ($rDown) { [U.M]::ClickEvent(16); $rDown = $false }; [Console]::Out.WriteLine("RIGHT:OFF"); [Console]::Out.Flush() }`,
    `    Start-Sleep -Milliseconds 120`,
    `    continue`,
    `  }`,
    `  if ($lAct -or $rAct) { Start-Sleep -Milliseconds 4 } else { Start-Sleep -Milliseconds 10 }`,
    `}`
  ]
    .filter(Boolean)
    .join("\r\n");
}

export function stopMacroEngine(): MouseMacroStatus {
  if (worker) {
    try {
      worker.kill("SIGTERM");
    } catch {
      // ignore
    }
    worker = null;
  }
  leftActive = false;
  rightActive = false;
  emitStatus();
  return getStatusSnapshot();
}

export function startMacroEngine(rawConfig?: Partial<MouseMacroConfig>): MouseMacroStatus {
  if (process.platform !== "win32") {
    lastError = "Fare makrosu yalnızca Windows işletim sisteminde çalışır.";
    emitStatus();
    return getStatusSnapshot();
  }

  stopMacroEngine();
  currentConfig = sanitizeConfig(rawConfig);
  lastError = undefined;
  leftActive = false;
  rightActive = false;

  if (!currentConfig.left.enabled && !currentConfig.right.enabled) {
    lastError = "En az bir kanal (Sol Tık veya Sağ Tık) etkinleştirilmelidir.";
    emitStatus();
    return getStatusSnapshot();
  }

  const script = buildPowerShellScript(currentConfig);
  const encodedScript = Buffer.from(script, "utf16le").toString("base64");
  const child = spawn(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-OutputFormat",
      "Text",
      "-WindowStyle",
      "Hidden",
      "-EncodedCommand",
      encodedScript
    ],
    {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"]
    }
  );

  worker = child;

  let stdoutBuffer = "";
  child.stdout?.on("data", (chunk: Buffer) => {
    if (worker !== child) return;
    stdoutBuffer += chunk.toString("utf8");
    const lines = stdoutBuffer.split(/\r?\n/);
    stdoutBuffer = lines.pop() ?? "";
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (line === "LEFT:ON") {
        leftActive = true;
        emitStatus();
      } else if (line === "LEFT:OFF") {
        leftActive = false;
        emitStatus();
      } else if (line === "RIGHT:ON") {
        rightActive = true;
        emitStatus();
      } else if (line === "RIGHT:OFF") {
        rightActive = false;
        emitStatus();
      } else if (line === "READY") {
        emitStatus();
      }
    }
  });

  child.on("error", (err) => {
    if (worker === child) {
      worker = null;
      leftActive = false;
      rightActive = false;
      lastError = err.message || "Makro motoru başlatılamadı.";
      emitStatus();
    }
  });

  child.stderr?.on("data", (chunk: Buffer) => {
    if (worker !== child) return;
    const msg = chunk
      .toString("utf8")
      .replace(/^#<\s*CLIXML\s*/i, "")
      .trim();
    if (msg) {
      lastError = msg.slice(0, 220);
      emitStatus();
    }
  });

  child.on("exit", () => {
    if (worker === child) {
      worker = null;
      leftActive = false;
      rightActive = false;
      emitStatus();
    }
  });

  emitStatus();
  return getStatusSnapshot();
}

export function registerMacroIpc(getMainWindow: () => BrowserWindow | null): void {
  windowGetter = getMainWindow;

  ipcMain.handle("macro:getStatus", () => getStatusSnapshot());

  ipcMain.handle("macro:start", (_event, config?: Partial<MouseMacroConfig>) =>
    startMacroEngine(config)
  );

  ipcMain.handle("macro:stop", () => stopMacroEngine());
}
