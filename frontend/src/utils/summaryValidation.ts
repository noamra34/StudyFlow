import type { ProcessingFailure } from "../types/summary";

export const failureMessages: Record<ProcessingFailure["code"], string> = {
  NO_EXTRACTABLE_TEXT: "לא נמצא טקסט שניתן לחלץ. יש להעלות PDF מוקלד.",
  EXTRACTION_FAILED: "חילוץ הטקסט מהקובץ נכשל.",
  AI_GENERATION_FAILED: "יצירת השאלות נכשלה.",
  PROCESSING_FAILED: "עיבוד הסיכום נכשל.",
};

export function uploadError(status?: number) {
  const messages: Record<number, string> = {
    400: "פרטי הבקשה אינם תקינים.",
    401: "יש להתחבר כדי להעלות סיכום.",
    403: "אין הרשאה להעלאת סיכום.",
    404: "הקורס לא נמצא או אינו זמין.",
    413: "גודל הקובץ חורג מהמגבלה של 10 MiB.",
    415: "ניתן להעלות קובצי PDF בלבד.",
    422: "יש לבדוק את תקינות הקובץ ואת אישור הזכויות.",
    503: "השירות אינו זמין כרגע. נסו שוב בהמשך.",
  };
  return messages[status] ?? "העלאת הסיכום נכשלה. נסו שוב.";
}

export type FieldError = {
  field: "title" | "file" | "rightsConfirmed";
  message: string;
};

export async function validateSummary(title: string, file: File | null, consent: boolean): Promise<FieldError | null> {
  if (!title.trim()) return { field: "title", message: "יש להזין כותרת לסיכום." };
  if ([...title.trim()].length > 200) return { field: "title", message: "הכותרת יכולה להכיל עד 200 תווים." };
  if (!file) return { field: "file", message: "יש לבחור קובץ PDF." };
  if (!/\.pdf$/i.test(file.name) || (file.type && file.type !== "application/pdf"))
    return { field: "file", message: uploadError(415) };
  if (!file.size) return { field: "file", message: "הקובץ שנבחר ריק." };
  if (file.size > 10 * 1024 * 1024) return { field: "file", message: uploadError(413) };
  if (await file.slice(0, 5).text() !== "%PDF-") return { field: "file", message: "חתימת קובץ ה־PDF אינה תקינה." };
  if (!consent) return { field: "rightsConfirmed", message: "יש לאשר הרשאה לשמירה ולעיבוד התוכן." };
  return null;
}
