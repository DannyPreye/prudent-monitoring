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
import { MAX_PASSWORD, MIN_PASSWORD } from "@/lib/password";

/** Links are built from configuration, never from the request, so a forged Host header cannot change them. */
export const siteUrl = () => process.env.BETTER_AUTH_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3210");

const make = () => betterAuth({
  database: drizzleAdapter(getDb(), { provider: "pg", schema }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: siteUrl(),
  // Sign-up goes through joining.ts, which never lets anyone choose Prudent or an existing business.
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: MIN_PASSWORD, maxPasswordLength: MAX_PASSWORD },
  user: { additionalFields: {
    role: { type: "string", required: false, input: false },
    joiningAs: { type: "string", required: false, input: false },
    onboardedAt: { type: "date", required: false, input: false },
    orgId: { type: "string", required: false, input: false },
    isAdmin: { type: "boolean", required: false, input: false },
    disabledAt: { type: "date", required: false, input: false },
    emailRefusedAt: { type: "date", required: false, input: false },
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

type Person = { id: string; name: string; email: string; emailVerified: boolean; emailRefusedAt?: Date | null; role?: Viewer["role"] | null; orgId?: string | null; joiningAs?: "investor" | "investee" | null; onboardedAt?: Date | null; isAdmin?: boolean; disabledAt?: Date | null };
/** Anyone signed in, including people still setting up. Only the welcome pages should use this. */
export const currentPerson = cache(async (): Promise<Person | null> => {
  const s = await auth().api.getSession({ headers: await headers() });
  const u = s?.user as Person | undefined;
  return u && !u.disabledAt ? u : null;
});
/** Someone who has finished setting up. Every dashboard page and change needs one. */
export const currentViewer = cache(async (): Promise<Viewer | null> => {
  const u = await currentPerson();
  if (!u?.role || !u.onboardedAt) return null;
  return { userId: u.id, name: u.name, role: u.role, orgId: u.orgId ?? null, isAdmin: !!u.isAdmin };
});
export async function requireViewer() {
  return (await currentViewer()) ?? redirect((await currentPerson()) ? "/welcome" : "/login");
}
export async function requirePrudent() {
  const v = await requireViewer();
  if (v.role !== "prudent") redirect("/");
  return v;
}
