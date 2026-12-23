"use client";
import { useState } from "react";
export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return <div className="flex gap-2"><input readOnly value={url} aria-label="One-time link" onFocus={(e) => e.target.select()} /><button type="button" className="btn quiet" onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => setCopied(false))}>{copied ? "Copied" : "Copy"}</button></div>;
}
