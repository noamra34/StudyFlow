import type { ProcessingResult, UploadResult } from "../types/summary";
import type { SummaryService } from "./summaryService";

type Row = ProcessingResult & { title: string };

export function applyUpload(rows: Row[], response: UploadResult, title: string): Row[] {
  const { reusedExisting, ...result } = response;
  const existing = rows.find(row => row.summaryId === result.summaryId);
  if (!existing) return [...rows, { ...result, title }];
  const updated = { ...result, title: reusedExisting ? existing.title : title };
  return rows.map(row => row === existing ? updated : row);
}

export function pollSummary(
  service: Pick<SummaryService, "getSummaryProcessing">,
  initial: ProcessingResult,
  update: (result: ProcessingResult) => void,
  warn: (message: string) => void,
) {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  let errors = 0;
  const complete = (status: ProcessingResult["status"]) => status === "ready" || status === "failed";

  async function poll() {
    try {
      const next = await service.getSummaryProcessing(initial.summaryId);
      if (stopped) return;
      update(next);
      warn("");
      errors = 0;
      if (complete(next.status)) return;
    } catch (error) {
      if (stopped) return;
      if ([400, 401, 403, 404].includes(error?.status)) {
        warn("אין גישה למצב הסיכום.");
        return;
      }
      errors++;
      warn(errors < 3 ? "עדכון המצב התעכב. מנסה שוב..." : "עדכון המצב נעצר.");
      if (errors >= 3) return;
    }
    timer = setTimeout(poll, 1000 * 2 ** errors);
  }

  if (!complete(initial.status)) void poll();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
