// Temporary Sprint 2 types. File represents the binary multipart field.
export type SummaryUpload = {
  title: string;
  file: File;
  rightsConfirmed: true;
};
export type ProcessingFailure = {
  code: "NO_EXTRACTABLE_TEXT" | "EXTRACTION_FAILED" | "AI_GENERATION_FAILED" | "PROCESSING_FAILED";
  message: string;
};
export type ProcessingResult = {
  summaryId: number;
  courseId: number;
  shareApproved: boolean;
  questionsGenerated: number;
} & (
  | { status: "pending" | "processing" | "ready"; failure: null }
  | { status: "failed"; failure: ProcessingFailure }
);
export type UploadResult = ProcessingResult & { reusedExisting: boolean };
