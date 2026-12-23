"use client";
import { createContext, startTransition, useActionState, useContext, useEffect, useId, useRef } from "react";
import type { FormState } from "@/server/actions";
import { CopyLink } from "./copy-link";

const Errors = createContext<Record<string, string>>({});
type Action = (s: FormState, f: FormData) => Promise<FormState>;

/** Keeps what was typed when something is refused, and says why next to the field. */
export function ActionForm({ action, children, submit, also, quiet, slim, reset, className = "form", confirm }: { action: Action; children?: React.ReactNode; submit: string; /** A second way to send the same form. */ also?: { name: string; label: string }; quiet?: boolean; slim?: boolean; reset?: boolean; className?: string; confirm?: string }) {
  const [state, run, pending] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.done && reset) ref.current?.reset();
    if (state.error) (ref.current?.querySelector<HTMLElement>("[aria-invalid=true]") ?? ref.current?.querySelector<HTMLElement>("[role=alert]"))?.focus();
  }, [state, reset]);
  return (
    <Errors value={state.fields ?? {}}>
      <form ref={ref} className={className} noValidate onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter); startTransition(() => run(data)); }}>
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

type Props = { label: string; name: string; hint?: string; wide?: boolean; as?: "input" | "textarea" | "select"; children?: React.ReactNode } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "children">;
export function Field({ label, name, hint, wide, as: Tag = "input", children, ...rest }: Props) {
  const bad = useContext(Errors)[name], id = useId(), note = `${id}-note`;
  const Any = Tag as React.ElementType;
  return (
    <div className={`field${wide ? " wide" : ""}`}>
      <label htmlFor={id}>{label}</label>
      <Any id={id} name={name} aria-invalid={bad ? true : undefined} aria-describedby={bad || hint ? note : undefined} {...rest}>{Tag === "input" ? undefined : children}</Any>
      {bad ? <span id={note} className="bad">{bad}</span> : hint ? <span id={note} className="hint">{hint}</span> : null}
    </div>
  );
}
