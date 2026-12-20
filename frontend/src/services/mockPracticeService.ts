import type { PracticeService, Question } from "./practiceService";

type Example = [
  topic: string, difficulty: Question["difficulty"], prompt: string,
  options: Question["options"], correct: 0 | 1 | 2 | 3, explanation: string,
];

const structures: Example[] = [
  ["מחסנית", "easy", "דנה הכניסה למחסנית את 2, אחריו את 5 ולבסוף את 9. איזה מספר ייצא ראשון?",
    ["2", "5", "9", "אין מספיק מידע"], 2, "במחסנית האיבר שנכנס אחרון יוצא ראשון. לכן 9 נמצא בראש המחסנית."],
  ["תור", "medium", "בתור נמצאים א׳, ב׳ וג׳ לפי סדר הגעתם. א׳ יוצא וד׳ מצטרף. מי הבא בתור?",
    ["א׳", "ב׳", "ג׳", "ד׳"], 1, "בתור רגיל משרתים לפי סדר ההגעה. ב׳ הגיע לפני ג׳ וד׳."],
  ["עץ בינארי", "hard", "מה מספר הצמתים המרבי בעץ בינארי בעל ארבע רמות, כולל רמת השורש?",
    ["8", "12", "16", "15"], 3, "בכל רמה מספר הצמתים המרבי מוכפל. סכום הגדלים הוא 1 + 2 + 4 + 8 = 15."],
];
const basics: Example[] = [
  ["משתנים", "easy", "ערכו של משתנה הוא 3. מכפילים אותו ב־2 ואז מוסיפים 1. מה ערכו כעת?",
    ["6", "7", "8", "9"], 1, "הכפלה ב־2 נותנת 6, והוספת 1 נותנת 7."],
  ["לולאות", "medium", "מונה מתחיל ב־0 וגדל ב־2 כל עוד הוא קטן מ־5. כמה פעמים יגדל?",
    ["3", "2", "5", "6"], 0, "העדכון מתבצע כשהמונה הוא 0, 2 ו־4. כשהוא מגיע ל־6 הלולאה נעצרת."],
];
const algorithms: Example[] = [
  ["חיפוש בינארי", "easy", "מהו תנאי מקדים לחיפוש בינארי רגיל במערך?",
    ["אורך זוגי", "ערכים חיוביים", "סדר מיון ידוע", "ללא כפילויות"], 2, "סדר המיון מאפשר לפסול בכל צעד את החצי שבו הערך המבוקש אינו יכול להימצא."],
  ["סיבוכיות", "medium", "אלגוריתם עובר פעם אחת על כל איבר ומבצע פעולה בזמן קבוע. מה סדר הגידול בזמן הריצה?",
    ["קבוע", "לוגריתמי", "ריבועי", "ליניארי"], 3, "מספר הפעולות גדל ביחס ישר למספר האיברים."],
];
const catalog: Record<string, Example[]> = {
  "60033": structures, "61104": structures, "61101": basics, "60030": basics, "60172": algorithms,
};

const wait = () => new Promise(resolve => setTimeout(resolve, 250));

// Stable across room reopens. Allocate only for mock questions actually used.
const questionIds = new Map<string, number>();

export function mockQuestionId(courseId: number, code: string, index: number) {
  const key = JSON.stringify([courseId, code, index]);
  const existing = questionIds.get(key);
  if (existing !== undefined) return existing;
  const id = questionIds.size + 1;
  questionIds.set(key, id);
  return id;
}

export function createMockPracticeService(courseId: number, code: string): PracticeService {
  const examples = catalog[code] ?? [];
  const bank = examples.map(([topic, difficulty, question, options, correct, explanation], index) => ({
    publicQuestion: {
      id: mockQuestionId(courseId, code, index), courseId, type: "multiple_choice" as const,
      topic, difficulty, question, options,
    },
    correct, explanation,
  }));
  return {
    async getCourseQuestions(id) {
      await wait();
      if (id !== courseId) throw { status: 404 };
      return bank.map(row => structuredClone(row.publicQuestion));
    },
    async checkQuestionAnswer(id, { selectedOptionIndex }) {
      await wait();
      const row = bank.find(entry => entry.publicQuestion.id === id);
      if (!row) throw { status: 404 };
      if (!Number.isInteger(selectedOptionIndex) || selectedOptionIndex < 0 || selectedOptionIndex > 3)
        throw { status: 400 };
      return {
        questionId: id, isCorrect: selectedOptionIndex === row.correct,
        correctOptionIndex: row.correct, explanation: row.explanation,
      };
    },
  };
}
