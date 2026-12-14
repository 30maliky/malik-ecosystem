import fs from "node:fs";
import { dialog, ipcMain, shell, type BrowserWindow } from "electron";

interface FileFilter {
  name: string;
  extensions: string[];
}

interface OpenFileOptions {
  title?: string;
  multiple?: boolean;
  filters?: FileFilter[];
  defaultPath?: string;
}

interface SaveFileOptions {
  title?: string;
  defaultPath?: string;
  filters?: FileFilter[];
}

export function registerDialogIpc(getMainWindow: () => BrowserWindow | null): void {
  ipcMain.handle("dialog:openFile", async (_event, options: OpenFileOptions = {}) => {
    const win = getMainWindow();
    const properties: Array<"openFile" | "multiSelections"> = ["openFile"];
    if (options.multiple) properties.push("multiSelections");

    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: options.title ?? "Dosya Seç",
      defaultPath: options.defaultPath,
      filters: options.filters,
      properties
    });

    return res.canceled ? [] : res.filePaths;
  });

  ipcMain.handle("dialog:saveFile", async (_event, options: SaveFileOptions = {}) => {
    const win = getMainWindow();
    const res = await dialog.showSaveDialog(win ?? undefined!, {
      title: options.title ?? "Dosyayı Kaydet",
      defaultPath: options.defaultPath,
      filters: options.filters
    });

    return res.canceled ? null : (res.filePath ?? null);
  });

  ipcMain.handle("dialog:openFolder", async (_event, title?: string) => {
    const win = getMainWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: title ?? "Klasör Seç",
      properties: ["openDirectory", "createDirectory"]
    });

    return res.canceled ? null : (res.filePaths[0] ?? null);
  });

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
