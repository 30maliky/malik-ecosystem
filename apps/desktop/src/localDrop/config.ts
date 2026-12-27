import fs from "node:fs";
import { app } from "electron";
import { getPreference, setPreference } from "../database";
import { generatePin } from "./auth";
import { PREF_RECEIVE_DIR } from "./constants";
import { state } from "./state";

/** PIN'i oturum bazlı üretir ve alma klasörünü kalıcı tercihlerden yükler. */
export function ensureConfig(): void {
  if (!state.pin) {
    // Rotate PIN fresh on every desktop session for shared Wi-Fi safety
    state.pin = generatePin();
  }
  if (!state.receiveDir) {
    const savedDir = getPreference<string>(PREF_RECEIVE_DIR);
    if (typeof savedDir === "string" && savedDir.trim().length > 0 && fs.existsSync(savedDir)) {
      state.receiveDir = savedDir;
    } else {
      state.receiveDir = app.getPath("downloads");
    }
  }
}

export function setReceiveDir(dir: string): void {
  state.receiveDir = dir;
  setPreference(PREF_RECEIVE_DIR, dir);
}
