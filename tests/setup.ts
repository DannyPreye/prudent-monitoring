import { vi } from "vitest";
/** The sample data is dated, so tests run on a fixed day. Only Date is replaced; timers stay real. */
vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-23T12:00:00Z") });
