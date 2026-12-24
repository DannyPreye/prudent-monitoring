"use client";
import { Alone } from "@/components/door";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <Alone
      title="This page did not load"
      intro="Your records are safe. Try again, and if it keeps happening, come back in a few minutes."
    >
      <button className="btn" onClick={reset}>
        Try again
      </button>
    </Alone>
  );
}
