import { getDb } from "@/db";
import { currentViewer } from "@/server/auth";
import { getEvidenceFile } from "@/server/queries";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const v = await currentViewer();
  // Same answer for "not signed in", "not yours" and "does not exist".
  const file = v && (await getEvidenceFile(getDb(), v, (await params).id));
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.mime,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
