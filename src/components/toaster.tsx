"use client";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "./icons";

const EVENT = "prudent:toast";
/** Confirms something in a corner of the screen, wherever the person has moved to. */
export const toast = (message: string) => window.dispatchEvent(new CustomEvent(EVENT, { detail: message }));

export function Toaster() {
  const [items, setItems] = useState<{ id: number; message: string }[]>([]);
  useEffect(() => {
    let next = 0;
    const add = (e: Event) => {
      const id = next++;
      setItems((l) => [...l.slice(-2), { id, message: (e as CustomEvent<string>).detail }]);
      setTimeout(() => setItems((l) => l.filter((x) => x.id !== id)), 7000);
    };
    window.addEventListener(EVENT, add);
    return () => window.removeEventListener(EVENT, add);
  }, []);
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-[86px] z-50 grid justify-items-center gap-2 lg:bottom-6"
    >
      {items.map((t) => (
        <p
          key={t.id}
          className="sack pointer-events-auto flex max-w-md items-start gap-2.5 rounded-xl bg-rail px-4 py-3 font-[570] text-white shadow-float"
        >
          <Icon name="check" size={18} className="mt-0.5 text-mint" />
          {t.message}
        </p>
      ))}
    </div>
  );
}

/** For messages carried over from the page before. Shows once, then tidies the address. */
export function ToastOnLoad({ message, param }: { message: string; param: string }) {
  const asked = useSearchParams().get(param);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!asked || !url.searchParams.has(param)) return;
    url.searchParams.delete(param);
    window.history.replaceState(null, "", url);
    toast(message);
  }, [asked, message, param]);
  return null;
}
