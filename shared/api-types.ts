export type Health = { status: 'ok' };
export type Degree = { id: number; name: string };
export type StudyYear = { id: number; degreeId: number; yearNumber: number };
export type Course = { id: number; name: string; courseCode: string | null };
export type Summary = { id: number; courseId: number; title: string; openUrl: string };
export type ApiError = { error: { code: string; message: string } };
