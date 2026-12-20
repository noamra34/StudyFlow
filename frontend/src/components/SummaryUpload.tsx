import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { SummaryService } from "../services/summaryService";
import type { ProcessingResult } from "../types/summary";
import { applyUpload, pollSummary } from "../services/summaryPolling";
import { type FieldError, failureMessages, uploadError, validateSummary } from "../utils/summaryValidation";

const labels = {
  pending: "ממתין לעיבוד",
  processing: "בתהליך עיבוד",
  ready: "מוכן",
  failed: "עיבוד הסיכום נכשל",
};

function SummaryRow({ service, initial, active }: {
  service: SummaryService;
  initial: ProcessingResult & { title: string };
  active: boolean;
}) {
  const [result, setResult] = useState<ProcessingResult>(initial);
  const [warning, setWarning] = useState("");
  const [retry, setRetry] = useState(0);
  const { status, questionsGenerated, failure } = result;
  const finished = status === "ready" || status === "failed";

  useEffect(() => {
    setResult(initial);
    setWarning("");
  }, [initial]);

  useEffect(() => {
    if (!active || finished) return;
    return pollSummary(service, initial, setResult, setWarning);
  }, [service, initial, active, retry, finished]);

  return (
    <li>
      <b dir="auto">{initial.title}</b>
      <div aria-live="polite">
        {labels[status]} · {questionsGenerated} שאלות (הדגמה)
        {failure && <div>{failureMessages[failure.code]}</div>}
        {warning && <div>{warning}
          <button type="button" onClick={() => setRetry(n => n + 1)}>בדיקה חוזרת</button>
        </div>}
      </div>
    </li>
  );
}

export function SummaryUpload({ service, courseId, active }: {
  service: SummaryService;
  courseId: number;
  active: boolean;
}) {
  const [rows, setRows] = useState(() => service.list(courseId));
  useEffect(() => {
    const refresh = () => setRows(service.list(courseId));
    const unsubscribe = service.subscribe(courseId, refresh);
    refresh();
    return unsubscribe;
  }, [service, courseId]);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const errorId = useId();
  const [error, setError] = useState<{ field?: FieldError["field"]; message: string } | null>(null);

  useEffect(() => {
    if (!busy && active && error?.field) {
      const control = formRef.current?.elements.namedItem(error.field);
      if (control instanceof HTMLInputElement) control.focus();
    }
  }, [busy, active, error]);

  function fieldProps(name: FieldError["field"]) {
    const invalid = error?.field === name;
    return {
      name,
      "aria-invalid": invalid,
      "aria-describedby": invalid ? errorId : undefined,
      onChange: () => { if (invalid) setError(null); },
    };
  }

  const [notice, setNotice] = useState("");
  const locked = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const title = String(data.get("title") ?? "").trim();
    const file = data.get("file");
    const consent = data.has("rightsConfirmed");
    locked.current = true;
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      const pdf = file instanceof File && file.name ? file : null;
      const invalid = await validateSummary(title, pdf, consent);
      if (invalid || !pdf) {
        setError(invalid);
        return;
      }
      const response = await service.uploadSummary(courseId, {
        title, file: pdf, rightsConfirmed: true,
      });
      setRows(previous => applyUpload(previous, response, title));
      setNotice(response.reusedExisting
        ? "הסיכום כבר הועלה לקורס. הרשומה הקיימת נשמרה."
        : "הסיכום נוסף לרשימת ההדגמה.");
      form.reset();
    } catch (error) {
      setError({ message: uploadError(error?.status) });
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <div hidden={!active} className="summary-upload">
      <form ref={formRef} onSubmit={submit} noValidate aria-busy={busy}>
        <h3>העלאת סיכום</h3>
        <p>הדגמה מקומית בלבד. ההעלאה, העיבוד ומספר השאלות מדומים. הנתונים נמחקים ברענון או ביציאה מהמערכת.</p>
        <label>כותרת הסיכום
          <input {...fieldProps("title")} required disabled={busy} placeholder="עד 200 תווים" />
        </label>
        <label>קובץ PDF מוקלד בלבד, עד 10 MiB
          <input {...fieldProps("file")} type="file" required disabled={busy} accept=".pdf,application/pdf" />
        </label>
        <label className="check">
          <input {...fieldProps("rightsConfirmed")} type="checkbox" required disabled={busy} />
          יש לי הרשאה לשמור ולעבד את התוכן. אישור זה אינו מתיר שיתוף ציבורי.
        </label>
        {error && <p id={errorId} role="alert">{error.message}</p>}
        <button className="primary" disabled={busy}>
          {busy ? "מעלה את הסיכום..." : "העלאת סיכום"}
        </button>
        <div role="status">{notice}</div>
      </form>
      {rows.length > 0 && <>
        <h3>הסיכומים שהעליתי · הדגמה</h3>
        <ul>{rows.map(row => (
          <SummaryRow key={row.summaryId} initial={row} service={service} active={active} />
        ))}</ul>
      </>}
    </div>
  );
}
