"use client";
import { useEffect, useState } from "react";
import { MIN_PASSWORD, ownWords, strength } from "@/lib/password";

/** Follows the password field, and the name and email beside it, as people type. Nothing leaves the page. */
export function StrengthMeter({ inputId, noteId }: { inputId: string; noteId: string }) {
  const [now, setNow] = useState<ReturnType<typeof strength> | null>(null);
  useEffect(() => {
    const input = document.getElementById(inputId) as HTMLInputElement | null, form = input?.form;
    if (!input || !form) return;
    const read = () => { const f = new FormData(form); setNow(input.value ? strength(input.value, ownWords(String(f.get("name") ?? ""), String(f.get("email") ?? ""))) : null); };
    const clear = () => setNow(null);
    form.addEventListener("input", read); form.addEventListener("reset", clear); read();
    return () => { form.removeEventListener("input", read); form.removeEventListener("reset", clear); };
  }, [inputId]);
  return (
    <div className="strength" data-level={now?.level}>
      <div className="steps" aria-hidden>{[0, 1, 2, 3].map((i) => <i key={i} className={now && i <= now.level ? (now.level ? "solid" : "gap") : ""} />)}</div>
      <p id={noteId} className="hint" aria-live="polite">{now ? <><b>{now.label}.</b> {now.tip}</> : `At least ${MIN_PASSWORD} characters. A few unrelated words work well.`}</p>
    </div>
  );
}
