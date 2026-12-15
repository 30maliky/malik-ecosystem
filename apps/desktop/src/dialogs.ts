import fs from "node:fs";
import { ipcMain, shell } from "electron";

export function registerDialogIpc(): void {
  ipcMain.handle("shell:openPath", async (_event, targetPath: string) => {
    if (!targetPath || typeof targetPath !== "string") return "";
    try {
      const stat = fs.statSync(targetPath);
      if (!stat.isDirectory()) return "Yalnızca klasörler açılabilir.";
      return shell.openPath(targetPath);
    } catch {
      return "Hedef klasör bulunamadı.";
    }
  });
}
