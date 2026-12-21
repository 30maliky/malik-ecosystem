import path from "node:path";
import { app } from "electron";
import { getPreference, setPreference } from "../database";
import { generatePin, isWellFormedPin } from "./auth";
import { PREF_PIN, PREF_RECEIVE_DIR } from "./constants";
import { state } from "./state";

/** PIN ve alma klasörünü (kalıcı tercihlerden) tembel biçimde yapılandırır. */
export function ensureConfig(): void {
  if (!state.pin) {
    const savedPin = getPreference<string>(PREF_PIN);
    if (isWellFormedPin(savedPin)) {
      state.pin = savedPin;
    } else {
      state.pin = generatePin();
      setPreference(PREF_PIN, state.pin);
    }
  }
  if (!state.receiveDir) {
    const savedDir = getPreference<string>(PREF_RECEIVE_DIR);
    if (typeof savedDir === "string" && savedDir.trim()) {
      state.receiveDir = savedDir.trim();
    } else {
      state.receiveDir = path.join(app.getPath("downloads"), "MalikDrop");
    }
  }
}

export function setReceiveDir(dir: string): void {
  state.receiveDir = dir;
  setPreference(PREF_RECEIVE_DIR, dir);
}
