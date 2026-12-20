import test from "node:test";
import assert from "node:assert/strict";
import { radioTarget } from "../src/utils/practiceNavigation.ts";
import { mockQuestionId, createMockPracticeService } from "../src/services/mockPracticeService.ts";
import { sessionQuestions } from "../src/services/practiceService.ts";

test("catalog questions use unique IDs, four options and no answer fields", async () => {
  const ids = new Set();
  await Promise.all(["60033", "61104", "61101", "60030", "60172"].map(async (code, i) => {
    const id = i + 1;
    const rows = await createMockPracticeService(id, code).getCourseQuestions(id);
    assert.ok(rows.length >= 2);
    assert.deepEqual(sessionQuestions(id, rows), rows);
    for (const q of rows) {
      assert.deepEqual(Object.keys(q).sort(), ["courseId","difficulty","id","options","question","topic","type"]);
      assert.equal(q.courseId, id);
      assert.equal(q.type, "multiple_choice");
      assert.ok(q.topic && q.question && ["easy","medium","hard"].includes(q.difficulty));
      assert.equal(q.options.length, 4);
      assert.equal(new Set(q.options).size, 4);
      assert.ok(!ids.has(q.id));
      ids.add(q.id);
    }
  }));
});

test("session filters duplicate IDs, repeated prompts and foreign questions", () => {
  const first = { courseId: 1, id: 1, options: ["א","ב","ג","ד"], question: "שאלה אחת" };
  assert.deepEqual(sessionQuestions(1, [
    first, { ...first, question: "אחרת" }, { ...first, id: 2, question: " שאלה  אחת " },
    { ...first, courseId: 2, id: 3, question: "שאלה אחרת" },
  ]), [first]);
});

test("empty course and cross-course isolation", async () => {
  const service = createMockPracticeService(2, "61104");
  const foreign = createMockPracticeService(1, "60033");
  const [q] = await foreign.getCourseQuestions(1);
  await Promise.all([
    assert.rejects(service.getCourseQuestions(1), {status: 404}),
    assert.rejects(service.checkQuestionAnswer(q.id, {selectedOptionIndex: 0}), {status: 404}),
    createMockPracticeService(3, "unknown").getCourseQuestions(3).then(rows => assert.deepEqual(rows, [])),
  ]);
});

test("stateless checking returns one correct option and feedback for every question", async () => {
  const service = createMockPracticeService(1, "60033");
  const rows = await service.getCourseQuestions(1);
  await Promise.all(rows.map(async q => {
    const results = await Promise.all(q.options.map((_, selectedOptionIndex) =>
      service.checkQuestionAnswer(q.id, {selectedOptionIndex})));
    assert.equal(results.filter(r => r.isCorrect).length, 1);
    results.forEach((r, i) => {
      assert.equal(r.questionId, q.id);
      assert.equal(r.correctOptionIndex, results.findIndex(x => x.isCorrect));
      assert.equal(r.isCorrect, i === r.correctOptionIndex);
      assert.ok(r.explanation);
    });
  }));
  await Promise.all([-1, 1.5, 4].map(selectedOptionIndex =>
    assert.rejects(service.checkQuestionAnswer(rows[0].id, {selectedOptionIndex}), {status: 400})));
});

test("mock IDs remain stable and unique past 100 questions per course", () => {
  const ids = new Set();
  for (const course of [1, 2]) {
    for (let i = 0; i < 250; i++) {
      const id = mockQuestionId(course, "60033", i);
      assert.equal(mockQuestionId(course, "60033", i), id);
      assert.ok(id > 0 && !ids.has(id));
      ids.add(id);
    }
  }
});

test("same prompt with distinct options survives, reordered equivalents do not", () => {
  const first = { courseId: 1, id: 1, question: "איזה ביטוי נכון?", options: ["A","B","C","D"] };
  const reordered = { ...first, id: 2, question: " איזה  ביטוי נכון?", options: [" D ", "C", "A", "B"] };
  const distinct = { ...first, id: 3, options: ["D","C","A","b"] };
  assert.deepEqual(sessionQuestions(1, [first, reordered, distinct]), [first, distinct]);
  assert.deepEqual(first.options, ["A","B","C","D"]);
});

test("radio keyboard navigation wraps and leaves Tab and activation keys to the browser", () => {
  for (const key of ["ArrowUp", "ArrowLeft"]) assert.equal(radioTarget(key, 0, 4), 3);
  for (const key of ["ArrowDown", "ArrowRight"]) assert.equal(radioTarget(key, 3, 4), 0);
  assert.equal(radioTarget("Home", 2, 4), 0);
  assert.equal(radioTarget("End", 1, 4), 3);
  for (const key of ["Tab", " ", "Enter"]) assert.equal(radioTarget(key, 1, 4), undefined);
});
