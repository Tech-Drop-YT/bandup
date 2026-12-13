import { create } from "zustand";
import type { SpeakingReport, WritingReport } from "@/lib/backend";
import type { ObjectiveResult } from "@/lib/tests";

export type MockSection = { module: "listening" | "reading" | "writing" | "speaking"; band: number; attemptId: string | null; note?: string };

export type Report =
  | { kind: "objective"; module: "listening" | "reading"; title: string; testId: string; result: ObjectiveResult; timeSpent: number; saved: boolean; createdAt: string }
  | { kind: "writing"; title: string; testId: string; prompt: string; essay: string; data: WritingReport; saved: boolean; createdAt: string }
  | { kind: "speaking"; title: string; testId: string; data: SpeakingReport; saved: boolean; createdAt: string }
  | { kind: "mock"; title: string; overall: number; sections: MockSection[]; saved: boolean; createdAt: string };

type ReportState = {
  reports: Record<string, Report>;
  put: (id: string, report: Report) => void;
};

/** Reports finished on this phone, so the report screen opens instantly (and works offline). */
export const useReportStore = create<ReportState>((set) => ({
  reports: {},
  put: (id, report) => set((s) => ({ reports: { ...s.reports, [id]: report } })),
}));

export function localId(prefix: string): string {
  return `local-${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
