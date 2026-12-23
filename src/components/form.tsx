"use client";
import { createContext, startTransition, useActionState, useContext, useEffect, useId, useRef, useState } from "react";
import type { FormState } from "@/server/actions";
import { CopyLink } from "./copy-link";
import { StrengthMeter } from "./strength";

const Errors = createContext<Record<string, string>>({});
type Action = (s: FormState, f: FormData) => Promise<FormState>;

/** Keeps what was typed when something is refused, and says why next to the field. */
export function ActionForm({ action, children, submit, also, quiet, slim, reset, className = "form", confirm }: { action: Action; children?: React.ReactNode; submit: string; /** A second way to send the same form. */ also?: { name: string; label: string }; quiet?: boolean; slim?: boolean; reset?: boolean; className?: string; confirm?: string }) {
  const [state, run, pending] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null), from = useRef<Element | null>(null);
  useEffect(() => {
    if (state.done && reset) ref.current?.reset();
    // Anyone who has already moved on to another field is left there.
    const at = document.activeElement;
    if (state.error && (at === from.current || at === document.body)) (ref.current?.querySelector<HTMLElement>("[aria-invalid=true]") ?? ref.current?.querySelector<HTMLElement>("[role=alert]"))?.focus();
  }, [state, reset]);
  return (
    <Errors value={state.fields ?? {}}>
      <form ref={ref} className={className} noValidate onSubmit={(e) => { e.preventDefault(); from.current = document.activeElement; const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter); startTransition(() => run(data)); }}>
        {children}
        {state.error && <p role="alert" tabIndex={-1} className="say bad">{state.error}</p>}
        {state.done && <p role="status" className="say">{state.done}</p>}
        {state.link && <CopyLink url={state.link} />}
        {confirm && <p className="small soft">{confirm}</p>}
        <div className="flex flex-wrap gap-3"><button className={`btn${quiet ? " quiet" : ""}${slim ? " slim" : ""}`} disabled={pending}>{pending ? "Working…" : submit}</button>{also && <button className="btn" name={also.name} value="1" disabled={pending}>{also.label}</button>}</div>
      </form>
    </Errors>
  );
}

/** Open while the password can be read, crossed out while it is hidden. */
const Eye = ({ open }: { open: boolean }) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" aria-hidden><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />{!open && <path d="M4 4l16 16" />}</svg>;

type Props = { label: string; name: string; hint?: string; /** Shows how strong a new password is. */ meter?: boolean; wide?: boolean; as?: "input" | "textarea" | "select"; children?: React.ReactNode } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "children">;
export function Field({ label, name, hint, meter, wide, as: Tag = "input", children, ...rest }: Props) {
  const bad = useContext(Errors)[name], id = useId(), note = `${id}-note`;
  const Any = Tag as React.ElementType, secret = rest.type === "password", [shown, setShown] = useState(false);
  const control = <Any id={id} name={name} aria-invalid={bad ? true : undefined} aria-describedby={[bad || hint ? note : "", meter ? `${id}-meter` : ""].filter(Boolean).join(" ") || undefined} {...rest} {...(secret ? { type: shown ? "text" : "password", autoCapitalize: "none", autoCorrect: "off", spellCheck: false } : {})}>{Tag === "input" ? undefined : children}</Any>;
  return (
    <div className={`field${wide ? " wide" : ""}`}>
      <label htmlFor={id}>{label}</label>
      {secret ? <div className="secret">{control}<button type="button" aria-controls={id} aria-label={`${shown ? "Hide" : "Show"} ${label.toLowerCase()}`} title={shown ? "Hide" : "Show"} onClick={() => setShown(!shown)}><Eye open={shown} /></button></div> : control}
      {bad ? <span id={note} className="bad">{bad}</span> : hint ? <span id={note} className="hint">{hint}</span> : null}
      {meter && <StrengthMeter inputId={id} noteId={`${id}-meter`} />}
    </div>
  );
}
