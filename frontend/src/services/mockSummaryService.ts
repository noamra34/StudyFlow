import type { ProcessingFailure, ProcessingResult } from "../types/summary";
import type { SummaryService } from "./summaryService";

type Entry = {
  title: string;
  summaryId: number;
  courseId: number;
  digest: string;
  accepted: number;
};

// Each Dashboard login owns a separate in-memory store, including guest logins.
export function createMockSummaryService({
  now = Date.now,
  delay = 650,
  outcome = 8,
  temporaryFailures = 0,
}: {
  now?: () => number;
  delay?: number;
  outcome?: number | ProcessingFailure["code"];
  temporaryFailures?: number;
} = {}): SummaryService {
  const courses = new Map<string, number>();
  const listeners = new Map<number, Set<() => void>>();
  const entries = new Map<number, Entry>();

  function result({ summaryId, courseId, accepted }: Entry): ProcessingResult {
    const elapsed = now() - accepted;
    const base = { summaryId, courseId, shareApproved: false, questionsGenerated: 0 };
    if (elapsed < 4000)
      return { ...base, status: elapsed < 1200 ? "pending" : "processing", failure: null };
    if (typeof outcome === "string")
      return { ...base, status: "failed", failure: { code: outcome, message: "עיבוד ההדגמה נכשל" } };
    return { ...base, status: "ready", questionsGenerated: outcome, failure: null };
  }

  return {
    courseId(key) {
      const existing = courses.get(key);
      if (existing !== undefined) return existing;
      const id = courses.size + 1;
      courses.set(key, id);
      return id;
    },
    subscribe(courseId, refresh) {
      const group = listeners.get(courseId) ?? new Set<() => void>();
      listeners.set(courseId, group);
      group.add(refresh);
      return () => { group.delete(refresh); };
    },
    list(courseId) {
      return [...entries.values()]
        .filter(entry => entry.courseId === courseId)
        .map(entry => ({ ...result(entry), title: entry.title }));
    },
    async uploadSummary(courseId, { file, title, rightsConfirmed }) {
      if (rightsConfirmed !== true) throw { status: 422 };
      const bytes = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      const digest = new Uint8Array(bytes).join(".");
      if (delay) await new Promise(resolve => setTimeout(resolve, delay));
      // Check and insert synchronously, even for concurrent submissions.
      const existing = [...entries.values()].find(
        entry => entry.courseId === courseId && entry.digest === digest,
      );
      if (existing) return { ...result(existing), reusedExisting: true };
      const summaryId = entries.size + 1;
      const entry = { summaryId, courseId, title, digest, accepted: now() };
      entries.set(summaryId, entry);
      listeners.get(courseId)?.forEach(refresh => refresh());
      return { ...result(entry), reusedExisting: false };
    },
    async getSummaryProcessing(id) {
      const entry = entries.get(id);
      if (!entry) throw { status: 404 };
      if (temporaryFailures > 0) {
        temporaryFailures--;
        throw { status: 503 };
      }
      return result(entry);
    },
  };
}
