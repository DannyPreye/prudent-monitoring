"use client";
import { useId, useState } from "react";
import { Icon } from "./icons";

const size = (n: number) =>
  n < 1_000_000 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1_048_576).toFixed(1)} MB`;
const LIMIT = 4 * 1024 * 1024;

/** Drop files on it, or tap it. On a phone it offers the camera. */
export function FilePicker({ form }: { form?: string }) {
  const id = useId(),
    [files, setFiles] = useState<File[]>([]),
    [over, setOver] = useState(false),
    total = files.reduce((n, f) => n + f.size, 0);
  return (
    <div className="field">
      <label htmlFor={id}>Evidence to add</label>
      <div
        className={`relative grid justify-items-center gap-1 rounded-xl border-2 border-dashed px-5 py-7 text-center transition-colors has-[:focus-visible]:border-green ${over ? "border-green bg-wash" : "border-line-strong bg-sunk hover:border-edge"}`}
        onDragEnter={() => setOver(true)}
        onDragLeave={() => setOver(false)}
        onDrop={() => setOver(false)}
      >
        <Icon name="upload" size={24} className="text-green" />
        <span className="font-[590]">Drop files here, or choose them</span>
        <span className="hint" id={`${id}-note`}>
          Photos, documents or inspection reports. PDF, JPEG, PNG or WebP, up to 4 MB each time you save.
        </span>
        <input
          id={id}
          type="file"
          name="files"
          form={form}
          multiple
          accept="application/pdf,image/jpeg,image/png,image/webp"
          aria-describedby={`${id}-note`}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
          onChange={(e) => setFiles([...(e.target.files ?? [])])}
        />
      </div>
      {files.length > 0 && (
        <ul className="mt-1 grid gap-1.5" aria-live="polite">
          {files.map((f) => (
            <li key={f.name} className="flex items-center gap-2.5 rounded-lg bg-canvas px-3 py-2 text-sm">
              <Icon name={f.type.startsWith("image/") ? "image" : "file"} size={16} className="text-soft" />
              <span className="min-w-0 flex-1 truncate font-[570]">{f.name}</span>
              <span className="text-soft">{size(f.size)}</span>
            </li>
          ))}
        </ul>
      )}
      {total > LIMIT && (
        <span className="bad">These come to {size(total)}. Save up to 4 MB at a time, then add the rest.</span>
      )}
    </div>
  );
}
