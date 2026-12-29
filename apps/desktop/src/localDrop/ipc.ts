import fs from "node:fs";
import path from "node:path";
import { clipboard, dialog, ipcMain, shell, type BrowserWindow } from "electron";
import { isUncPath } from "../security.js";
import { ensureConfig, setReceiveDir } from "./config";
import { buildFileItem, buildTextItem, prependItem } from "./items";
import { guessMime } from "./mime";
import { startLocalDropServer, stopLocalDropServer } from "./server";
import { state } from "./state";
import { broadcastStatus, buildStatus } from "./status";

/** Masaüstü (renderer) ↔ ana süreç IPC kanalları (`drop:*`). */
export function registerLocalDropIpc(getWindow: () => BrowserWindow | null): void {
  state.windowGetter = getWindow;

  ipcMain.handle("drop:getStatus", () => buildStatus());
  ipcMain.handle("drop:start", () => startLocalDropServer());
  ipcMain.handle("drop:stop", () => stopLocalDropServer());

  ipcMain.handle("drop:addFiles", async (_event, filePaths?: string[]) => {
    let chosen: string[] = Array.isArray(filePaths) ? filePaths.filter((p) => typeof p === "string") : [];
    if (chosen.length === 0) {
      const win = getWindow();
      const res = win
        ? await dialog.showOpenDialog(win, {
            title: "Telefona Gönderilecek Dosyaları Seç",
            properties: ["openFile", "multiSelections"]
          })
        : await dialog.showOpenDialog({
            title: "Telefona Gönderilecek Dosyaları Seç",
            properties: ["openFile", "multiSelections"]
          });
      if (res.canceled) return buildStatus();
      chosen = res.filePaths;
    }

    for (const fp of chosen) {
      if (isUncPath(fp)) continue;
      try {
        const stat = fs.statSync(fp);
        if (!stat.isFile()) continue;
        const item = buildFileItem({
          idPrefix: "pc",
          direction: "pc_to_device",
          name: path.basename(fp),
          sizeBytes: stat.size,
          mimeType: guessMime(fp),
          filePath: fp,
          fromDevice: "PC"
        });
        state.items = prependItem(state.items, item);
      } catch {
        // skip unreadable file
      }
    }
    broadcastStatus();
    return buildStatus();
  });

  ipcMain.handle("drop:sendText", (_event, text: string) => {
    const trimmed = String(text || "").trim();
    if (!trimmed) return buildStatus();
    const item = buildTextItem({ idPrefix: "pctxt", direction: "pc_to_device", text: trimmed, fromDevice: "PC" });
    state.items = prependItem(state.items, item);
    broadcastStatus();
    return buildStatus();
  });

  ipcMain.handle("drop:copyText", (_event, text: string) => {
    clipboard.writeText(String(text || ""));
    return true;
  });

  ipcMain.handle("drop:removeItem", (_event, id: string) => {
    state.items = state.items.filter((i) => i.id !== id);
    broadcastStatus();
    return buildStatus();
  });

  ipcMain.handle("drop:clearItems", () => {
    state.items = [];
    broadcastStatus();
    return buildStatus();
  });

  ipcMain.handle("drop:chooseReceiveDir", async () => {
    const win = getWindow();
    const res = win
      ? await dialog.showOpenDialog(win, {
          title: "Gelen Dosyaların Kaydedileceği Klasör",
          properties: ["openDirectory", "createDirectory"]
        })
      : await dialog.showOpenDialog({
          title: "Gelen Dosyaların Kaydedileceği Klasör",
          properties: ["openDirectory", "createDirectory"]
        });
    if (!res.canceled && res.filePaths[0]) {
      setReceiveDir(res.filePaths[0]);
      broadcastStatus();
    }
    return buildStatus();
  });

  ipcMain.handle("drop:openReceiveDir", async () => {
    try {
      ensureConfig();
      fs.mkdirSync(state.receiveDir, { recursive: true });
      await shell.openPath(state.receiveDir);
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle("drop:showInFolder", (_event, filePath: string) => {
    if (!filePath || typeof filePath !== "string" || isUncPath(filePath)) return false;
    const resolved = path.resolve(filePath);
    const isKnownItem = state.items.some((i) => i.filePath && path.resolve(i.filePath) === resolved);
    const receiveRoot = state.receiveDir ? path.resolve(state.receiveDir) : "";
    const inReceiveDir = receiveRoot && resolved.startsWith(receiveRoot + path.sep);
    if ((isKnownItem || inReceiveDir) && fs.existsSync(resolved)) {
      shell.showItemInFolder(resolved);
      return true;
    }
    return false;
  });
}
