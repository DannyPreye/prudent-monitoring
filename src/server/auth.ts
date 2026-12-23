import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import type { Viewer } from "./access";

const make = () => betterAuth({
  database: drizzleAdapter(getDb(), { provider: "pg", schema }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined),
  // Accounts are opened by Prudent. Nobody can register or choose their own role.
  emailAndPassword: { enabled: true, disableSignUp: true },
  user: { additionalFields: {
    role: { type: "string", required: true, input: false },
    orgId: { type: "string", required: false, input: false },
  } },
  rateLimit: { enabled: process.env.NODE_ENV === "production" && !process.env.E2E, window: 60, max: 60, customRules: { "/sign-in/email": { window: 60, max: 10 } } },
  plugins: [nextCookies()],
});
let instance: ReturnType<typeof make> | undefined;
export const auth = () => (instance ??= make());

export const currentViewer = cache(async (): Promise<Viewer | null> => {
  const s = await auth().api.getSession({ headers: await headers() });
  if (!s) return null;
  const u = s.user as typeof s.user & { role: Viewer["role"]; orgId?: string | null };
  return { userId: u.id, name: u.name, role: u.role, orgId: u.orgId ?? null };
});
export async function requireViewer() {
  return (await currentViewer()) ?? redirect("/login");
}
export async function requirePrudent() {
  const v = await requireViewer();
  if (v.role !== "prudent") redirect("/");
  return v;
}
