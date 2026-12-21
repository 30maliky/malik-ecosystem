/**
 * Yerel Aktarım (LocalDrop) — yüksek hızlı LAN dosya & metin paylaşım modülü.
 * Kamu arayüzü: `startLocalDropServer`, `stopLocalDropServer`, `registerLocalDropIpc`.
 */
export { registerLocalDropIpc } from "./localDrop/ipc";
export { startLocalDropServer, stopLocalDropServer } from "./localDrop/server";
