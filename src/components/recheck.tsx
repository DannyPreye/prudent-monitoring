"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * For pages that go out of date while nobody looks at them: a sign-in page left open in another tab, or the page of
 * someone waiting for Prudent. Each asks the server again when it is looked at. Typed answers are kept.
 */
export function Recheck() {
  const router = useRouter();
  useEffect(() => {
    // Coming back to a tab fires two of these at once. Once is enough.
    let last = 0;
    const again = () => {
      if (Date.now() - last > 250) {
        last = Date.now();
        router.refresh();
      }
    };
    const seen = () => {
      if (document.visibilityState === "visible") again();
    };
    const back = (e: PageTransitionEvent) => {
      if (e.persisted) again();
    };
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("focus", seen);
    window.addEventListener("pageshow", back);
    return () => {
      document.removeEventListener("visibilitychange", seen);
      window.removeEventListener("focus", seen);
      window.removeEventListener("pageshow", back);
    };
  }, [router]);
  return null;
}
