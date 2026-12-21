import { useState } from "react";
import { CloseIcon } from "../icons.js";
import { resolveTagCommit } from "./tagUtils.js";

/* ===== Freeform Tag Input (Enter / Comma to add) ===== */
export interface TagInputProps {
  id?: string;
  tags: string[];
  placeholder?: string;
  maxTags?: number;
  hasError?: boolean;
  onChange: (tags: string[]) => void;
}

export function TagInput({
  id,
  tags,
  placeholder = "Etiket yazıp Enter'a basın...",
  maxTags = 8,
  hasError = false,
  onChange
}: TagInputProps) {
  const [draft, setDraft] = useState("");

  function commitTag(raw: string) {
    const result = resolveTagCommit(tags, raw, maxTags);
    if (result.action === "ignore") return;
    if (result.action === "add") onChange(result.tags);
    setDraft("");
  }

  return (
    <div className={`ui-tag-input-wrap ${hasError ? "has-error" : ""}`}>
      {tags.map((tag) => (
        <span key={tag} className="ui-tag-chip">
          <span>{tag}</span>
          <button
            type="button"
            className="ui-tag-remove"
            aria-label={`${tag} etiketini sil`}
            onClick={() => onChange(tags.filter((t) => t !== tag))}
          >
            <CloseIcon size={10} />
          </button>
        </span>
      ))}
      <input
        id={id}
        type="text"
        className="ui-tag-input"
        value={draft}
        placeholder={tags.length >= maxTags ? `Maksimum ${maxTags} etiket` : placeholder}
        disabled={tags.length >= maxTags}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            commitTag(draft);
          } else if (e.key === "Backspace" && !draft && tags.length > 0) {
            onChange(tags.slice(0, -1));
          }
        }}
        onBlur={() => commitTag(draft)}
      />
    </div>
  );
}
