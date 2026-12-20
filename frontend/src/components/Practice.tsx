import { useEffect, useId, useRef, useState } from "react";
import { radioTarget } from "../utils/practiceNavigation";
import { sessionQuestions, type AnswerResult, type PracticeService, type Question } from "../services/practiceService";

const levels = { easy: "קלה", medium: "בינונית", hard: "קשה" };

export function Practice({ courseId, service }: { courseId: number; service: PracticeService }) {
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const feedbackBox = useRef<HTMLQuoteElement>(null);
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [index, setIndex] = useState(0);
  const [selected, select] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<AnswerResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [score, setScore] = useState(0);

  useEffect(() => {
    let active = true;
    setLoadFailed(false);
    service.getCourseQuestions(courseId).then(rows => {
      if (active) setQuestions(sessionQuestions(courseId, rows));
    }).catch(() => {
      if (active) setLoadFailed(true);
    });
    return () => { active = false; };
  }, [courseId, service, attempt]);

  useEffect(() => {
    if (feedback) feedbackBox.current?.focus();
    else heading.current?.focus();
  }, [feedback, index]);

  if (loadFailed) return <>
    <p role="alert">לא הצלחנו לטעון את השאלות.</p>
    <button onClick={() => setAttempt(n => n + 1)}>ניסיון נוסף</button>
  </>;
  if (!questions) return <p role="status">טוען שאלות...</p>;
  if (!questions.length) return <p>עדיין אין שאלות הדגמה לקורס הזה.</p>;

  const total = questions.length;
  const current = questions[index];
  if (!current) return <>
    <h3 ref={heading} tabIndex={-1}>סיימת את התרגול עם {score} תשובות נכונות מתוך {total} ({Math.round(score * 100 / total)}%)</h3>
    <p>הציון מתייחס לתרגול הנוכחי בלבד ואינו נשמר.</p>
    <button className="option" onClick={() => { setScore(0); setIndex(0); }}>תרגול חוזר</button>
  </>;

  async function submit() {
    if (selected === null || checking || feedback) return;
    setChecking(true);
    setFailed(false);
    try {
      const result = await service.checkQuestionAnswer(current.id, { selectedOptionIndex: selected });
      if (result.questionId !== current.id) throw new Error();
      setFeedback(result);
    } catch {
      setFailed(true);
    } finally {
      setChecking(false);
    }
  }

  function next() {
    if (feedback?.isCorrect) setScore(n => n + 1);
    setIndex(index + 1);
    select(null);
    setFeedback(null);
  }

  return <>
    <p>שאלות הדגמה · {current.topic} · רמת קושי {levels[current.difficulty]}</p>
    <div className="meter" aria-live="polite">
      שאלה {index + 1} מתוך {total}
      <progress aria-label="שאלות שנענו" value={index + Number(!!feedback)} max={total} />
    </div>
    <h3 id={headingId} ref={heading} tabIndex={-1} dir="auto">{current.question}</h3>
    <div role="radiogroup" aria-labelledby={headingId}>
      {current.options.map((option, i) => (
        <button key={i} className={selected === i ? "option chosen" : "option"}
          role="radio" aria-checked={selected === i} disabled={checking || !!feedback}
          tabIndex={(selected ?? 0) === i ? 0 : -1}
          onClick={() => select(i)}
          onKeyDown={event => {
            const target = radioTarget(event.key, i, current.options.length);
            if (target === undefined) return;
            event.preventDefault();
            select(target);
            event.currentTarget.parentElement?.querySelectorAll("button")[target]?.focus();
          }}>
          <bdi>{option}</bdi>
        </button>
      ))}
    </div>
    {failed && <p role="alert">בדיקת התשובה נכשלה. אפשר לנסות שוב.</p>}
    {feedback ? (
      <blockquote tabIndex={-1} ref={feedbackBox} className={feedback.isCorrect ? undefined : "practice-incorrect"}>
        <b>{feedback.isCorrect ? "נכון!" : "התשובה שבחרת שגויה."}</b>
        <p>התשובה הנכונה היא <bdi>{current.options[feedback.correctOptionIndex]}</bdi></p>
        <p dir="auto">{feedback.explanation}</p>
        <button onClick={next}>{index + 1 === total ? "לסיכום התרגול" : "לשאלה הבאה ←"}</button>
      </blockquote>
    ) : (
      <button className="primary practice-submit" disabled={selected === null || checking} onClick={submit}>
        {checking ? "בודק תשובה..." : failed ? "בדיקה חוזרת" : "שליחת תשובה"}
      </button>
    )}
  </>;
}
