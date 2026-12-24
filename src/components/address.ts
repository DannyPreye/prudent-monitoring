"use client";
import { useSearchParams } from "next/navigation";
import { startTransition, useCallback, useOptimistic } from "react";

/** The questions in the address, such as `tab=risks`. A change shows at once, and the address stays the only record of it. */
export function useAddress() {
  const [query, show] = useOptimistic(useSearchParams().toString());
  const change = useCallback(
    (edit: (p: URLSearchParams) => void) =>
      startTransition(() => {
        const url = new URL(window.location.href);
        edit(url.searchParams);
        show(url.searchParams.toString());
        window.history.replaceState(null, "", url);
      }),
    [show],
  );
  return [new URLSearchParams(query), change] as const;
}
