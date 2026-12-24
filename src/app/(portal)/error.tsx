"use client";
import { Card, Empty } from "@/components/ui";

export default function PortalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <Card>
      <Empty
        icon="refresh"
        title="This page did not load"
        action={
          <button className="btn" onClick={reset}>
            Try again
          </button>
        }
      >
        Your records are safe. If it keeps happening, come back in a few minutes.
      </Empty>
    </Card>
  );
}
