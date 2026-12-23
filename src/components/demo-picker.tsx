"use client";
import { useActionState } from "react";
import { signIn } from "@/server/actions";

export function DemoPicker({ accounts }: { accounts: { email: string; label: string; note: string }[] }) {
  const [state, run, pending] = useActionState(signIn, {});
  return (
    <form action={run}>
      <h3 style={{ marginBottom: ".6rem" }}>Or look around as</h3>
      {accounts.map((a) => <button key={a.email} className="pick" name="demo" value={a.email} disabled={pending}><b>{a.label}</b><span>{a.note}</span></button>)}
      {state.error && <p role="alert" className="say bad">{state.error}</p>}
    </form>
  );
}
