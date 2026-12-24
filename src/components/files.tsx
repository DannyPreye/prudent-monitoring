"use client";
import { useId, useState } from "react";
import { fileSize, MAX_UPLOAD, tooBig, weight } from "@/lib/uploads";
import { useProblem } from "./form";
import { Icon } from "./icons";

const isPhoto = (f: File) => f.type.startsWith("image/");

/** A copy of a photo that weighs no more than `most`, with as much detail as that allows. */
async function smaller(photo: File, most: number) {
  const picture = await createImageBitmap(photo, { imageOrientation: "from-image" }),
    canvas = document.createElement("canvas"),
    pen = canvas.getContext("2d")!,
    longest = Math.max(picture.width, picture.height);
  // Some phones draw a blank picture above about 4,000 pixels.
  let scale = Math.min(1, 4000 / longest),
    copy: Blob | null = null;
  while (longest * scale > 800) {
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
    copy = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
    if (!copy || copy.size <= most) break;
    // Weight follows the number of pixels, so the second try is usually the last.
    scale *= Math.min(0.9, Math.sqrt(most / copy.size) * 0.95);
  }
  picture.close();
  if (!copy || copy.size >= photo.size) return photo;
  return new File([copy], photo.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
}

/** The files as they will be sent. Photos are made smaller only when everything together is too big. */
export async function fit(files: File[]) {
  if (weight(files) <= MAX_UPLOAD) return files;
  const photos = files.filter(isPhoto).sort((a, b) => a.size - b.size),
    copies = new Map<File, File>();
  let left = MAX_UPLOAD - weight(files.filter((f) => !isPhoto(f)));
  // Smallest first, so the room that small photos do not need goes to the big ones.
  for (const [i, photo] of photos.entries()) {
    const share = left / (photos.length - i),
      copy = share > 0 && photo.size > share ? await smaller(photo, share).catch(() => photo) : photo;
    copies.set(photo, copy);
    left -= copy.size;
  }
  return files.map((f) => copies.get(f) ?? f);
}

/** Drop files on it, or tap it. On a phone it offers the camera. */
export function FilePicker({ form }: { form?: string }) {
  const id = useId(),
    [bad, fixed] = useProblem("files"),
    [files, setFiles] = useState<File[]>([]),
    [over, setOver] = useState(false);
  const papers = files.filter((f) => !isPhoto(f)),
    problem = weight(papers) > MAX_UPLOAD ? tooBig(papers) : bad;
  return (
    <div className="field">
      <label htmlFor={id}>Evidence to add</label>
      <div
        className={`relative grid justify-items-center gap-1 rounded-xl border-2 border-dashed px-5 py-7 text-center transition-colors has-[:focus-visible]:border-green ${over ? "border-green bg-wash" : problem ? "border-risk bg-sunk" : "border-line-strong bg-sunk hover:border-edge"}`}
        onDragEnter={() => setOver(true)}
        onDragLeave={() => setOver(false)}
        onDrop={() => setOver(false)}
      >
        <Icon name="upload" size={24} className="text-green" />
        <span className="font-[590]">Drop files here, or choose them</span>
        <span className="hint" id={`${id}-note`}>
          Photos, documents or inspection reports. PDF, JPEG, PNG or WebP, up to 4 MB each time you save. Bigger photos
          are made smaller for you.
        </span>
        <input
          id={id}
          type="file"
          name="files"
          form={form}
          multiple
          accept="application/pdf,image/jpeg,image/png,image/webp"
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-bad ${id}-note` : `${id}-note`}
          className="absolute inset-0 size-full cursor-pointer scroll-mb-20 opacity-0"
          onChange={(e) => {
            fixed();
            setFiles([...(e.target.files ?? [])]);
          }}
        />
      </div>
      {files.length > 0 && (
        <ul className="mt-1 grid min-w-0 grid-cols-1 gap-1.5" aria-live="polite">
          {files.map((f, i) => (
            <li key={`${i} ${f.name}`} className="flex items-center gap-2.5 rounded-lg bg-canvas px-3 py-2 text-sm">
              <Icon name={isPhoto(f) ? "image" : "file"} size={16} className="text-soft" />
              <span className="min-w-0 flex-1 truncate font-[570]">{f.name}</span>
              <span className="text-soft">{fileSize(f.size)}</span>
            </li>
          ))}
        </ul>
      )}
      {problem ? (
        <span id={`${id}-bad`} className="bad">
          {problem}
        </span>
      ) : (
        weight(files) > MAX_UPLOAD && (
          <span className="hint">
            {files.length === 1 ? "This photo is" : "These come to"} {fileSize(weight(files))}.{" "}
            {files.length === 1 ? "It is" : "Photos are"} made smaller when you save.
          </span>
        )
      )}
    </div>
  );
}
