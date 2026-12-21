/* Pure helpers for FileDropzone. */

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface SizedFile {
  name: string;
  size: number;
}

/** Splits files into accepted / rejected (larger than `maxSizeMb`), preserving order. */
export function partitionFilesBySize<T extends SizedFile>(
  files: T[],
  maxSizeMb: number
): { accepted: T[]; rejected: T[] } {
  const maxBytes = maxSizeMb * 1024 * 1024;
  const accepted: T[] = [];
  const rejected: T[] = [];
  for (const file of files) {
    if (file.size > maxBytes) {
      rejected.push(file);
    } else {
      accepted.push(file);
    }
  }
  return { accepted, rejected };
}
