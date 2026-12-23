import "server-only";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import type { Viewer } from "./access";
import { MAX_PASSWORD, MIN_PASSWORD } from "./people";

/** Links are built from configuration, never from the request, so a forged Host header cannot change them. */
export const siteUrl = () => process.env.BETTER_AUTH_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3210");

const make = () => betterAuth({
  database: drizzleAdapter(getDb(), { provider: "pg", schema }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: siteUrl(),
  // Accounts are opened by invitation. Nobody can register or choose their own role.
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: MIN_PASSWORD, maxPasswordLength: MAX_PASSWORD },
  user: { additionalFields: {
    role: { type: "string", required: true, input: false },
    orgId: { type: "string", required: false, input: false },
    isAdmin: { type: "boolean", required: false, input: false },
    disabledAt: { type: "date", required: false, input: false },
  } },
  // A working day, extended while in use. Sign-in attempts are limited in people.ts.
  session: { expiresIn: 12 * 60 * 60, updateAge: 60 * 60 },
  databaseHooks: { session: { create: { before: async (s) => {
    const [u] = await getDb().select({ off: schema.user.disabledAt }).from(schema.user).where(eq(schema.user.id, s.userId));
    if (!u || u.off) throw new APIError("UNAUTHORIZED");
  } } } },
  plugins: [nextCookies()],
});
let instance: ReturnType<typeof make> | undefined;
export const auth = () => (instance ??= make());

export const currentViewer = cache(async (): Promise<Viewer | null> => {
  const s = await auth().api.getSession({ headers: await headers() });
  if (!s) return null;
  const u = s.user as typeof s.user & { role: Viewer["role"]; orgId?: string | null; isAdmin?: boolean; disabledAt?: Date | null };
  if (u.disabledAt) return null;
  return { userId: u.id, name: u.name, role: u.role, orgId: u.orgId ?? null, isAdmin: !!u.isAdmin };
});
export async function requireViewer() {
  return (await currentViewer()) ?? redirect("/login");
}
export async function requirePrudent() {
  const v = await requireViewer();
  if (v.role !== "prudent") redirect("/");
  return v;
}
