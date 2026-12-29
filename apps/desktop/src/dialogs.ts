import fs from "node:fs";
import { ipcMain, shell } from "electron";
import { isUncPath } from "./security.js";

export function registerDialogIpc(): void {
  ipcMain.handle("shell:openPath", async (_event, targetPath: string) => {
    if (!targetPath || typeof targetPath !== "string" || isUncPath(targetPath)) {
      return "Geçersiz klasör yolu.";
    }
    try {
      const stat = fs.statSync(targetPath);
      if (!stat.isDirectory()) return "Yalnızca klasörler açılabilir.";
      return shell.openPath(targetPath);
    } catch {
      return "Hedef klasör bulunamadı.";
    }
  });
}
