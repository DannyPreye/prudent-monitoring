"use client";
import { useEffect, useState } from "react";
import { MIN_PASSWORD, ownWords, strength } from "@/lib/password";

const HUES = ["bg-risk", "bg-sun", "bg-green", "bg-green"];
/** Follows the password field, and the name and email beside it, as people type. Nothing leaves the page. */
export function StrengthMeter({
  inputId,
  noteId,
  quiet,
}: {
  inputId: string;
  noteId: string;
  /** The field is already saying what is wrong. */ quiet?: boolean;
}) {
  const [now, setNow] = useState<ReturnType<typeof strength> | null>(null);
  useEffect(() => {
    const input = document.getElementById(inputId) as HTMLInputElement | null,
      form = input?.form;
    if (!input || !form) return;
    const read = () => {
      const f = new FormData(form);
      setNow(
        input.value ? strength(input.value, ownWords(String(f.get("name") ?? ""), String(f.get("email") ?? ""))) : null,
      );
    };
    const clear = () => setNow(null);
    form.addEventListener("input", read);
    form.addEventListener("reset", clear);
    read();
    return () => {
      form.removeEventListener("input", read);
      form.removeEventListener("reset", clear);
    };
  }, [inputId]);
  return (
    <div className="mt-1">
      <div className="flex gap-1" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <i
            key={i}
            className={`h-1.5 flex-1 rounded-full transition-colors ${now && i <= now.level ? HUES[now.level] : "bg-line"}`}
          />
        ))}
      </div>
      <p id={noteId} className="mt-1.5 text-[0.8125rem] text-soft" aria-live="polite" hidden={quiet}>
        {now ? (
          <>
            <b className={now.level === 0 ? "text-risk" : now.level > 1 ? "text-green" : "text-amber"}>{now.label}.</b>{" "}
            {now.tip}
          </>
        ) : (
          `At least ${MIN_PASSWORD} characters. A few unrelated words work well.`
        )}
      </p>
    </div>
  );
}
