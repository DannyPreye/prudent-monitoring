"use client";
import { createContext, startTransition, useActionState, useContext, useEffect, useId, useRef, useState } from "react";
import type { FormState } from "@/server/actions";
import { echo as echoOf, grouped, type Amount } from "./amounts";
import { CopyLink } from "./copy-link";
import { useDrawer } from "./drawer";
import { Icon, type IconName } from "./icons";
import { StrengthMeter } from "./strength";
import { toast } from "./toaster";

export type Action = (s: FormState, f: FormData) => Promise<FormState>;
/** What is wrong with each field, by name, so every field can show its own problem. */
export const Problems = createContext<Record<string, string>>({});

/** Sends a form without losing what was typed, then says what happened. */
export function useSend(action: Action, { form, reset, inline, onDone }: { form: React.RefObject<HTMLFormElement | null>; reset?: boolean; inline?: boolean; onDone?: (s: FormState) => void }) {
  const [state, run, pending] = useActionState(async (before: FormState, data: FormData) => {
    const now = await action(before, data);
    // Said here and not after drawing, because saving can take this form off the page.
    if (now.done && !inline && !now.link) toast(now.done);
    return now;
  }, {});
  const from = useRef<Element | null>(null), close = useDrawer(), handled = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!state.n || handled.current === state.n) return;
    handled.current = state.n;
    if (state.done) {
      if (reset) form.current?.reset();
      if (!inline && !state.link) close?.();
      onDone?.(state);
      return;
    }
    // Anyone who has already moved on to another field is left there.
    const at = document.activeElement;
    if (at !== from.current && at !== document.body) return;
    const root = form.current?.closest("dialog, main") ?? form.current;
    (root?.querySelector<HTMLElement>("[aria-invalid=true]") ?? root?.querySelector<HTMLElement>("[role=alert]"))?.focus();
  }, [state, reset, inline, onDone, close, form]);
  const send = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    e.stopPropagation();
    from.current = document.activeElement;
    const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => run(data));
  };
  return { state, send, pending };
}

export function Say({ state, inline }: { state: FormState; inline?: boolean }) {
  return (
    <>
      {state.error && <p role="alert" tabIndex={-1} className="say bad"><Icon name="alert" size={18} className="mt-0.5" />{state.error}</p>}
      {state.done && (inline || state.link) && <p role="status" className="say"><Icon name="check" size={18} className="mt-0.5" />{state.done}</p>}
      {state.link && <CopyLink url={state.link} />}
    </>
  );
}

type FormProps = {
  action: Action;
  submit: string;
  icon?: IconName;
  /** Extra button classes: "second", "small", "risky". */
  look?: string;
  reset?: boolean;
  /** Shows the result in the form instead of in the corner. For pages outside the dashboard. */
  inline?: boolean;
  /** Fills the width with the button, for short forms on their own page. */
  wide?: boolean;
  className?: string;
  onDone?: (s: FormState) => void;
  children?: React.ReactNode;
};
export function ActionForm({ action, submit, icon, look = "", reset, inline, wide, className = "form", onDone, children }: FormProps) {
  const form = useRef<HTMLFormElement>(null), { state, send, pending } = useSend(action, { form, reset, inline, onDone });
  return (
    <Problems value={state.fields ?? {}}>
      <form ref={form} className={className} noValidate onSubmit={send}>
        {children}
        <Say state={state} inline={inline} />
        <button className={`btn ${look} ${wide ? "w-full" : "justify-self-start"}`} disabled={pending}>
          {icon && <Icon name={icon} size={18} />}
          {pending ? "Working…" : submit}
        </button>
      </form>
    </Problems>
  );
}

/** A set of radio buttons, with its problem shown like any other field. */
export function Choices({ label, name, children }: { label: string; name: string; children: React.ReactNode }) {
  const bad = useContext(Problems)[name], note = useId();
  return (
    <fieldset role="radiogroup" aria-label={label} aria-invalid={bad ? true : undefined} aria-describedby={bad ? note : undefined} tabIndex={bad ? -1 : undefined} className="field !gap-3 outline-none">
      {children}
      {bad && <span id={note} className="bad">{bad}</span>}
    </fieldset>
  );
}

type FieldProps = {
  label: string;
  name: string;
  hint?: React.ReactNode;
  /** Where to look for this field's problem, when its name repeats. */
  problem?: string;
  /** Shows how strong a new password is. */
  meter?: boolean;
  /** Repeats a typed amount the short way, such as ₦50m, so extra zeros stand out. */
  amount?: Amount;
  wide?: boolean;
  rows?: number;
  as?: "input" | "textarea" | "select";
  children?: React.ReactNode;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "children">;

export function Field({ label, name, hint, problem, meter, amount, wide, as: Tag = "input", children, onChange, onBlur, ...rest }: FieldProps) {
  const bad = useContext(Problems)[problem ?? name], id = useId(), note = `${id}-note`, secret = rest.type === "password";
  const [shown, setShown] = useState(false), [typed, setTyped] = useState(String(rest.value ?? rest.defaultValue ?? ""));
  const Any = Tag as React.ElementType, echo = amount && echoOf[amount](rest.value !== undefined ? String(rest.value) : typed), help = echo ?? hint;
  const control = (
    <Any
      id={id}
      name={name}
      className="box"
      aria-invalid={bad ? true : undefined}
      aria-describedby={[bad || help ? note : "", meter ? `${id}-meter` : ""].filter(Boolean).join(" ") || undefined}
      {...rest}
      onChange={(e: React.ChangeEvent<HTMLInputElement>) => { if (amount) setTyped(e.target.value); onChange?.(e); }}
      onBlur={(e: React.FocusEvent<HTMLInputElement>) => { if (amount && rest.value === undefined) e.target.value = grouped(e.target.value); onBlur?.(e); }}
      {...(secret ? { type: shown ? "text" : "password", autoCapitalize: "none", autoCorrect: "off", spellCheck: false } : {})}
    >
      {Tag === "input" ? undefined : children}
    </Any>
  );
  return (
    <div className={`field ${wide ? "wide" : ""}`}>
      <label htmlFor={id}>{label}</label>
      {secret ? (
        <div className="secret">
          {control}
          <button type="button" aria-controls={id} aria-label={`${shown ? "Hide" : "Show"} ${label.toLowerCase()}`} title={shown ? "Hide" : "Show"} onClick={() => setShown(!shown)}>
            <Icon name={shown ? "eye" : "hidden"} size={22} />
          </button>
        </div>
      ) : control}
      {bad ? <span id={note} className="bad">{bad}</span> : help ? <span id={note} className="hint">{help}</span> : null}
      {meter && <StrengthMeter inputId={id} noteId={`${id}-meter`} />}
    </div>
  );
}
