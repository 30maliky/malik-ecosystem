/** Yerel Aktarım (LocalDrop) sabitleri. */

export const DEFAULT_PORT = 47831;
/** Port doluysa DEFAULT_PORT'tan itibaren denenecek ek port sayısı. */
export const PORT_RETRY_COUNT = 15;

export const PREF_PIN = "local-drop-pin";
export const PREF_RECEIVE_DIR = "local-drop-receive-dir";

/** Bir istemci bu süre boyunca görünmezse bağlı sayılmaz. */
export const CLIENT_TTL_MS = 45_000;
export const CLIENT_SWEEP_INTERVAL_MS = 10_000;
export const SSE_HEARTBEAT_MS = 20_000;

/** Listede tutulan en fazla öğe sayısı. */
export const MAX_ITEMS = 100;
/** Metin/link gönderiminde kabul edilen en fazla gövde boyutu (bayt). */
export const MAX_TEXT_BODY_BYTES = 512 * 1024;
/** Öğe adı olarak kullanılan metin önizlemesi uzunluğu. */
export const ITEM_NAME_PREVIEW_LENGTH = 60;
/** Dosya adı için üst sınır (karakter). */
export const MAX_FILENAME_LENGTH = 180;

export const API_FILE_PREFIX = "/api/file/";
