import assert from 'node:assert/strict';
import {
    generateQuestionsFromSummary,
    answerCourseQuestion
} from '../src/ai/learning-ai.ts';

const summary = `
מתח חשמלי נמדד בוולט.
זרם חשמלי נמדד באמפר.
התנגדות חשמלית נמדדת באוהם.
חוק אום קובע כי המתח שווה למכפלת הזרם בהתנגדות.
`;

const questions = await generateQuestionsFromSummary(summary, 2);

assert(questions.length > 0, 'No valid questions were generated');

console.log('PASS: Question generation');
console.log(JSON.stringify(questions, null, 2));

const answer = await answerCourseQuestion(
    summary,
    'באילו יחידות נמדד זרם חשמלי?'
);

assert(answer.includes('אמפר'), 'Unexpected answer');

console.log('PASS: Course-based answer');
console.log(answer);

const unsupported = await answerCourseQuestion(
    summary,
    'באיזו שנה נולד גאורג אוהם?'
);

assert(
    unsupported === 'Insufficient information in the study material.',
    'AI answered a question outside the course material'
);

console.log('PASS: Out-of-scope question rejected');
