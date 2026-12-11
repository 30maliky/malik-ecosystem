import { useSyncExternalStore } from "react";
import type { MacroChannelConfig, MouseMacroConfig, MouseMacroStatus } from "@malik/shared";
import { ecosystemServices } from "../../core/services";

export type MacroChannelId = "left" | "right";

export const DEFAULT_LEFT_CHANNEL: MacroChannelConfig = {
  enabled: true,
  mode: "hold",
  toggleKey: "Sol Tık",
  vKey: 0x01,
  minCps: 10,
  maxCps: 14
};

export const DEFAULT_RIGHT_CHANNEL: MacroChannelConfig = {
  enabled: true,
  mode: "toggle",
  toggleKey: "F",
  vKey: 0x46,
  minCps: 10,
  maxCps: 14
};

export const DEFAULT_MACRO_CONFIG: MouseMacroConfig = {
  left: { ...DEFAULT_LEFT_CHANNEL },
  right: { ...DEFAULT_RIGHT_CHANNEL },
  beepEnabled: true
};

export interface MacroStoreState {
  ready: boolean;
  running: boolean;
  leftActive: boolean;
  rightActive: boolean;
  config: MouseMacroConfig;
  error?: string;
}

let state: MacroStoreState = {
  ready: false,
  running: false,
  leftActive: false,
  rightActive: false,
  config: {
    left: { ...DEFAULT_LEFT_CHANNEL },
    right: { ...DEFAULT_RIGHT_CHANNEL },
    beepEnabled: true
  }
};

const listeners = new Set<() => void>();
let bootstrapped = false;

function setState(patch: Partial<MacroStoreState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

export function keyEventToWindowsVKey(e: KeyboardEvent): { label: string; vKey: number } | null {
  const code = e.code;

  if (/^Key[A-Z]$/.test(code)) {
    const ch = code.slice(3);
    return { label: ch, vKey: ch.charCodeAt(0) };
  }
  if (/^Digit[0-9]$/.test(code)) {
    const ch = code.slice(5);
    return { label: ch, vKey: ch.charCodeAt(0) };
  }
  if (/^F([1-9]|1[0-2])$/.test(code)) {
    const n = Number(code.slice(1));
    return { label: code, vKey: 0x6f + n };
  }

  const SPECIAL: Record<string, { label: string; vKey: number }> = {
    CapsLock: { label: "CapsLock", vKey: 0x14 },
    Tab: { label: "Tab", vKey: 0x09 },
    Space: { label: "Space", vKey: 0x20 },
    Insert: { label: "Insert", vKey: 0x2d },
    Home: { label: "Home", vKey: 0x24 },
    End: { label: "End", vKey: 0x23 },
    PageUp: { label: "PageUp", vKey: 0x21 },
    PageDown: { label: "PageDown", vKey: 0x22 },
    ShiftLeft: { label: "Sol Shift", vKey: 0xa0 },
    ShiftRight: { label: "Sağ Shift", vKey: 0xa1 },
    ControlLeft: { label: "Sol Ctrl", vKey: 0xa2 },
    ControlRight: { label: "Sağ Ctrl", vKey: 0xa3 },
    AltLeft: { label: "Sol Alt", vKey: 0xa4 },
    AltRight: { label: "Sağ Alt", vKey: 0xa5 },
    Backquote: { label: "`", vKey: 0xc0 }
  };

  return SPECIAL[code] ?? null;
}

function migrateSavedConfig(raw: unknown): MouseMacroConfig {
  if (!raw || typeof raw !== "object") {
    return {
      left: { ...DEFAULT_LEFT_CHANNEL },
      right: { ...DEFAULT_RIGHT_CHANNEL },
      beepEnabled: true
    };
  }
  const rec = raw as Record<string, unknown>;
  // Backwards compatibility with v1 single right-click config
  if (!rec.left && !rec.right && typeof rec.toggleKey === "string") {
    return {
      left: { ...DEFAULT_LEFT_CHANNEL, enabled: false },
      right: {
        enabled: true,
        mode: "toggle",
        toggleKey: rec.toggleKey,
        vKey: typeof rec.vKey === "number" ? rec.vKey : DEFAULT_RIGHT_CHANNEL.vKey,
        minCps: typeof rec.minCps === "number" ? rec.minCps : DEFAULT_RIGHT_CHANNEL.minCps,
        maxCps: typeof rec.maxCps === "number" ? rec.maxCps : DEFAULT_RIGHT_CHANNEL.maxCps
      },
      beepEnabled: typeof rec.beepEnabled === "boolean" ? rec.beepEnabled : true
    };
  }

  const leftRaw = (rec.left as Partial<MacroChannelConfig> | undefined) ?? {};
  const rightRaw = (rec.right as Partial<MacroChannelConfig> | undefined) ?? {};

  const leftMerged: MacroChannelConfig = {
    ...DEFAULT_LEFT_CHANNEL,
    ...leftRaw,
    mode:
      leftRaw.vKey === 0x01
        ? "hold"
        : leftRaw.mode === "hold" || leftRaw.mode === "toggle"
          ? leftRaw.mode
          : leftRaw.vKey && leftRaw.vKey !== 0x01
            ? "toggle"
            : DEFAULT_LEFT_CHANNEL.mode
  };
  const rightMerged: MacroChannelConfig = {
    ...DEFAULT_RIGHT_CHANNEL,
    ...rightRaw,
    mode:
      rightRaw.vKey === 0x02
        ? "hold"
        : rightRaw.mode === "hold" || rightRaw.mode === "toggle"
          ? rightRaw.mode
          : DEFAULT_RIGHT_CHANNEL.mode
  };

  return {
    left: leftMerged,
    right: rightMerged,
    beepEnabled: typeof rec.beepEnabled === "boolean" ? rec.beepEnabled : true
  };
}

function applyStatus(status: MouseMacroStatus) {
  setState({
    running: status.running,
    leftActive: status.leftActive,
    rightActive: status.rightActive,
    error: status.error,
    config: status.running ? status.config : state.config
  });
}

async function bootstrap() {
  if (bootstrapped) return;
  bootstrapped = true;

  ecosystemServices.macro.onStatus((status) => {
    applyStatus(status);
  });

  const [savedCfg, liveStatus] = await Promise.all([
    ecosystemServices.storage.read<unknown>("macro", "config").catch(() => null),
    ecosystemServices.macro.getStatus().catch(() => null)
  ]);

  const mergedConfig = migrateSavedConfig(savedCfg);

  setState({
    ready: true,
    config: mergedConfig,
    running: liveStatus?.running ?? false,
    leftActive: liveStatus?.leftActive ?? false,
    rightActive: liveStatus?.rightActive ?? false,
    error: liveStatus?.error
  });
}

export function useMacroStore(): MacroStoreState {
  if (!bootstrapped) void bootstrap();
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    () => state
  );
}

async function persistAndSync(next: MouseMacroConfig) {
  setState({ config: next, error: undefined });
  await ecosystemServices.storage.write("macro", "config", next);
  if (state.running) {
    if (!next.left.enabled && !next.right.enabled) {
      const status = await ecosystemServices.macro.stop();
      applyStatus(status);
    } else {
      const status = await ecosystemServices.macro.start(next);
      applyStatus(status);
    }
  }
}

export const macroActions = {
  async start() {
    const status = await ecosystemServices.macro.start(state.config);
    applyStatus(status);
    return status;
  },

  async stop() {
    const status = await ecosystemServices.macro.stop();
    applyStatus(status);
    return status;
  },

  async updateChannel(channel: MacroChannelId, patch: Partial<MacroChannelConfig>) {
    const selfVKey = channel === "left" ? 0x01 : 0x02;
    const merged: MacroChannelConfig = { ...state.config[channel], ...patch };
    if (merged.vKey === selfVKey) {
      merged.mode = "hold";
    }
    const next: MouseMacroConfig = {
      ...state.config,
      [channel]: merged
    };
    await persistAndSync(next);
  },

  async setBeepEnabled(beepEnabled: boolean) {
    const next: MouseMacroConfig = { ...state.config, beepEnabled };
    await persistAndSync(next);
  }
};
