import type { ProcessingResult, SummaryUpload, UploadResult } from "../types/summary";
import { createMockSummaryService } from "./mockSummaryService";

export interface SummaryService {
  courseId(key: string): number;
  subscribe(courseId: number, refresh: () => void): () => void;
  list(courseId: number): (ProcessingResult & { title: string })[];
  uploadSummary(courseId: number, input: SummaryUpload): Promise<UploadResult>;
  getSummaryProcessing(summaryId: number): Promise<ProcessingResult>;
}

export const createSummaryService = () => createMockSummaryService();
