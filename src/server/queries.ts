import "server-only";
import { cache } from "react";
import { getDb } from "@/db";
import { requireViewer } from "./auth";
import { listTransactions } from "./read";

export * from "./read";
/** The menu and the page both need this list, so one visit reads it once. */
export const myTransactions = cache(async () => listTransactions(getDb(), await requireViewer()));
