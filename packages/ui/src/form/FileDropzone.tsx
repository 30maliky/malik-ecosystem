import { useRef, useState } from "react";
import { CloseIcon } from "../icons.js";
import { formatFileSize, partitionFilesBySize } from "./fileUtils.js";

/* ===== Drag & Drop File Dropzone ===== */
export interface FileDropzoneProps {
  files: File[];
  accept?: string;
  multiple?: boolean;
  maxSizeMb?: number;
  /** When true, skips the client-side size cap (e.g. for local LAN transfers). */
  unlimited?: boolean;
  /** Optional custom heading text. */
  title?: string;
  /** Optional custom subtitle text. */
  subtitle?: string;
  /** Optional custom click handler (e.g. native Electron file dialog) while still supporting drag & drop. */
  onClickSelect?: () => void;
  onChange: (files: File[]) => void;
  onError?: (message: string) => void;
}

export function FileDropzone({
  files,
  accept,
  multiple = true,
  maxSizeMb = 10,
  unlimited = false,
  title = "Dosyaları buraya sürükleyin veya seçin",
  subtitle,
  onClickSelect,
  onChange,
  onError
}: FileDropzoneProps) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function ingestFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    const raw = Array.from(list);
    if (unlimited) {
      onChange(multiple ? [...files, ...raw] : [raw[0]!]);
      return;
    }
    const { accepted, rejected } = partitionFilesBySize(raw, maxSizeMb);
    for (const file of rejected) {
      onError?.(`"${file.name}" dosyası ${maxSizeMb} MB sınırını aşıyor.`);
    }

    if (accepted.length === 0) return;
    onChange(multiple ? [...files, ...accepted] : [accepted[0]!]);
  }

  function triggerSelect() {
    if (onClickSelect) {
      onClickSelect();
    } else {
      inputRef.current?.click();
    }
  }

  const resolvedSubtitle =
    subtitle ??
    (unlimited
      ? `Sınırsız boyut ${accept ? `· ${accept}` : "· Tüm dosya türleri"}`
      : `Maksimum ${maxSizeMb} MB ${accept ? `· ${accept}` : "· Tüm dosya türleri"}`);

  return (
    <div className="ui-dropzone-wrap">
      <div
        role="button"
        tabIndex={0}
        className={`ui-dropzone ${dragging ? "is-dragging" : ""}`}
        onClick={triggerSelect}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            triggerSelect();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          ingestFiles(e.dataTransfer.files);
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          className="ui-dropzone-native"
          onChange={(e) => {
            ingestFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <strong className="ui-dropzone-title">{title}</strong>
        <span className="ui-dropzone-sub">{resolvedSubtitle}</span>
      </div>

      {files.length > 0 && (
        <ul className="ui-file-list">
          {files.map((file, idx) => (
            <li key={`${file.name}-${idx}`} className="ui-file-item">
              <div className="ui-file-meta">
                <span className="ui-file-name">{file.name}</span>
                <span className="ui-file-size">{formatFileSize(file.size)}</span>
              </div>
              <button
                type="button"
                className="ui-select-clear"
                aria-label={`${file.name} kaldır`}
                onClick={() => onChange(files.filter((_, i) => i !== idx))}
              >
                <CloseIcon size={11} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
