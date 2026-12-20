import test from "node:test";
import assert from "node:assert/strict";
import { validateSummary } from "../src/utils/summaryValidation.ts";
import { createMockSummaryService } from "../src/services/mockSummaryService.ts";

const pdf = (name = "a.pdf", data = "%PDF-1.7", type = "application/pdf") =>
  new File([data], name, { type });
const input = { title: "מבני נתונים", file: pdf(), rightsConfirmed: true };
const mock = options => createMockSummaryService({ delay: 0, ...options });

test("trimmed title boundaries and mandatory permission", async () => {
  for (const title of [" ", "א".repeat(201)])
    assert.ok(await validateSummary(title, pdf(), true));
  assert.equal(await validateSummary(" " + "א".repeat(200), pdf(), true), null);
  assert.ok(await validateSummary("א", pdf(), false));
  await assert.rejects(mock().uploadSummary(1, { ...input, rightsConfirmed: false }), { status: 422 });
});

test("missing, empty, disguised and unsupported files", async () => {
  for (const file of [null, pdf("a.txt"), pdf("a.pdf", ""), pdf("a.pdf", "text"),
    pdf("a.pdf", "%PDF-", "text/plain")])
    assert.ok(await validateSummary("א", file, true));
  assert.equal(await validateSummary("א", pdf("A.PDF", "%PDF-1.7", ""), true), null);
});

test("10 MiB inclusive", async () => {
  const file = size => new File(["%PDF-", new Uint8Array(size - 5)], "a.pdf");
  const limit = 10 * 1024 * 1024;
  assert.equal(await validateSummary("א", file(limit), true), null);
  assert.ok(await validateSummary("א", file(limit + 1), true));
});

test("concurrent duplicate submissions create one record and notify once", async () => {
  const s = mock();
  let updates = 0;
  const stop = s.subscribe(1, () => updates++);
  const results = await Promise.all([s.uploadSummary(1, input), s.uploadSummary(1, input)]);
  assert.equal(results.filter(r => r.reusedExisting).length, 1);
  assert.equal(updates, 1);
  stop();
  const reused = await s.uploadSummary(1, { ...input, title: "אחר", file: pdf("b.pdf") });
  assert.equal(reused.summaryId, results[0].summaryId);
  assert.equal(reused.reusedExisting, true);
  assert.equal(s.list(1)[0].title, input.title);
  await s.uploadSummary(1, { ...input, file: pdf("a.pdf", "%PDF-1.6") });
  assert.equal(s.list(1).length, 2);
  assert.equal(updates, 1);
});

test("separate courses and login sessions", async () => {
  const a = mock(), b = mock();
  const id = a.courseId("course A");
  const first = await a.uploadSummary(id, input);
  assert.equal(first.shareApproved, false);
  assert.deepEqual(b.list(id), []);
  await assert.rejects(b.getSummaryProcessing(first.summaryId), { status: 404 });
  assert.equal((await b.uploadSummary(id, input)).reusedExisting, false);
  assert.equal((await a.uploadSummary(a.courseId("course B"), input)).reusedExisting, false);
  assert.equal(a.list(a.courseId("course A")).length, 1);
});

test("temporary status failure does not lose processing progress", async () => {
  let time = 0;
  const s = mock({ now: () => time, temporaryFailures: 1 });
  const r = await s.uploadSummary(1, input);
  assert.equal(r.status, "pending");
  await assert.rejects(s.getSummaryProcessing(r.summaryId), { status: 503 });
  time = 2000;
  assert.equal((await s.getSummaryProcessing(r.summaryId)).status, "processing");
  time = 5000;
  const ready = await s.getSummaryProcessing(r.summaryId);
  assert.equal(ready.status, "ready");
  assert.equal(ready.questionsGenerated, 8);
  assert.equal(ready.shareApproved, false);
});

test("zero questions and failed extraction are distinct outcomes", async () => {
  for (const outcome of [0, "NO_EXTRACTABLE_TEXT"]) {
    let time = 0;
    const s = mock({ now: () => time, outcome });
    const r = await s.uploadSummary(1, input);
    time = 5000;
    const done = await s.getSummaryProcessing(r.summaryId);
    assert.equal(done.questionsGenerated, 0);
    assert.equal(done.status, outcome === 0 ? "ready" : "failed");
    assert.equal(done.failure?.code ?? 0, outcome);
  }
});

test("first invalid field follows form order, including asynchronous signature checks", async () => {
  assert.equal((await validateSummary("", null, false)).field, "title");
  assert.equal((await validateSummary("title", null, false)).field, "file");
  assert.equal((await validateSummary("title", pdf("x.pdf", "fake"), false)).field, "file");
  assert.equal((await validateSummary("title", pdf(), false)).field, "rightsConfirmed");
});
