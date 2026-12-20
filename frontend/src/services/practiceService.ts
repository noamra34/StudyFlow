// Temporary Sprint 2 DTOs until the shared contract lands on this branch.
export type Question = {
  id: number;
  courseId: number;
  type: "multiple_choice";
  topic: string;
  question: string;
  options: [string, string, string, string];
  difficulty: "easy" | "medium" | "hard";
};
export type AnswerRequest = { selectedOptionIndex: number };
export type AnswerResult = {
  questionId: number;
  isCorrect: boolean;
  correctOptionIndex: number;
  explanation: string;
};
export interface PracticeService {
  getCourseQuestions(courseId: number): Promise<Question[]>;
  checkQuestionAnswer(id: number, request: AnswerRequest): Promise<AnswerResult>;
}

export function sessionQuestions(courseId: number, questions: Question[]) {
  const ids = new Set<number>();
  const normalize = (text: string) => text.trim().replace(/\s+/g, " ").normalize("NFC");
  const prompts = new Set<string>();
  return questions.filter(q => {
    const prompt = JSON.stringify([normalize(q.question), q.options.map(normalize).sort()]);
    if (q.courseId !== courseId || ids.has(q.id) || prompts.has(prompt)) return false;
    ids.add(q.id);
    prompts.add(prompt);
    return true;
  });
}
