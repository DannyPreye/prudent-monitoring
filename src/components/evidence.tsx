import { fileSize } from "@/lib/uploads";
import { removeEvidence } from "@/server/actions";
import type { TransactionDetail } from "@/server/read";
import { ActionForm } from "./form";
import { Icon } from "./icons";

type File = TransactionDetail["reports"][number]["evidence"][number];
const KIND: Record<string, string> = {
  "application/pdf": "PDF",
  "image/jpeg": "JPEG photo",
  "image/png": "PNG image",
  "image/webp": "WebP image",
};

/** The files behind a report. The fingerprint lets anyone check that a file was never swapped. */
export function EvidenceTiles({ files, removable }: { files: File[]; removable?: boolean }) {
  return (
    <ul className="grid gap-3.5 sm:grid-cols-2 2xl:grid-cols-3">
      {files.map((e) => (
        <li key={e.id} className="flex flex-col overflow-hidden rounded-xl border border-line bg-white">
          <a href={`/evidence/${e.id}`} target="_blank" rel="noreferrer" className="group block flex-1">
            {e.mime.startsWith("image/") ? (
              // eslint-disable-next-line @next/next/no-img-element -- private file, must not pass through the image cache
              <img
                src={`/evidence/${e.id}`}
                alt={`Evidence: ${e.name}`}
                className="h-36 w-full bg-canvas object-cover"
              />
            ) : (
              <span className="grid h-36 place-items-center bg-canvas text-soft">
                <Icon name="file" size={34} />
              </span>
            )}
            <span className="block px-3.5 py-3">
              <span className="line-clamp-2 font-[590] [overflow-wrap:anywhere] group-hover:underline group-hover:underline-offset-3">
                {e.name}
              </span>
              <span className="meta block text-[0.8125rem]">
                {KIND[e.mime] ?? "File"}, {fileSize(e.size)}
              </span>
              <span className="block text-[0.8125rem] text-faint" title={`SHA-256 ${e.sha256}`}>
                Fingerprint {e.sha256.slice(0, 12)}
              </span>
            </span>
          </a>
          {removable && (
            <div className="px-3.5 pb-3.5">
              <ActionForm action={removeEvidence} submit="Remove" icon="trash" look="second small" className="">
                <input type="hidden" name="id" value={e.id} />
              </ActionForm>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
