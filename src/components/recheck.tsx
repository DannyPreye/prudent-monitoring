"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * A sign-in page can be left open in another tab, or come back from the browser's memory. It asks the server again
 * whenever it is looked at, so someone who has signed in since is sent to their portal. Typed answers are kept.
 */
export function Recheck() {
  const router = useRouter();
  useEffect(() => {
    const seen = () => { if (document.visibilityState === "visible") router.refresh(); };
    const back = (e: PageTransitionEvent) => { if (e.persisted) router.refresh(); };
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("pageshow", back);
    return () => { document.removeEventListener("visibilitychange", seen); window.removeEventListener("pageshow", back); };
  }, [router]);
  return null;
}
