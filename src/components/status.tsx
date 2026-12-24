import type { Health } from "@/lib/signals";
import type { IconName } from "./icons";
import { Chip, type Tone } from "./ui";

type Look = [tone: Tone, icon: IconName, label: string];
const REPORT = {
  draft: ["wait", "edit", "Draft"],
  verified: ["wait", "shield", "Verified, not published"],
  published: ["good", "check", "Published"],
  superseded: ["plain", "history", "Replaced"],
} satisfies Record<string, Look>;
export type ReportStatus = keyof typeof REPORT;
export function ReportChip({ status }: { status: ReportStatus }) {
  const [tone, icon, label] = REPORT[status];
  return (
    <Chip tone={tone} icon={icon}>
      {label}
    </Chip>
  );
}

const HEALTH = {
  critical: ["hot", "alert", "Critical risk"],
  high: ["risk", "alert", "High risk"],
  watch: ["wait", "eye", "Watch"],
  uncounted: ["plain", "clock", "Not counted yet"],
  repaid: ["good", "check", "Repaid"],
  ok: ["good", "check", "On track"],
} satisfies Record<Health, Look>;
export function HealthChip({ is }: { is: Health }) {
  const [tone, icon, label] = HEALTH[is];
  return (
    <Chip tone={tone} icon={icon}>
      {label}
    </Chip>
  );
}
export const toneOf = (severity: "watch" | "high" | "critical"): Tone => HEALTH[severity][0];
