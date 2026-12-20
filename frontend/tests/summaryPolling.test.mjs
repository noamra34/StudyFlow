import test from "node:test";
import assert from "node:assert/strict";
import { applyUpload, pollSummary } from "../src/services/summaryPolling.ts";

const pending = { summaryId: 5, courseId: 1, status: "pending", questionsGenerated: 0, shareApproved: false, failure: null };
const ready = { ...pending, status: "ready", questionsGenerated: 8 };
const flush = () => new Promise(resolve => setImmediate(resolve));

test("reused upload refreshes an existing row, keeps its title and stops terminal polling", async () => {
  const original = applyUpload([], { ...pending, reusedExisting: false }, "original");
  const rows = applyUpload(original, { ...ready, reusedExisting: true }, "renamed");
  assert.deepEqual(rows, [{ ...ready, title: "original" }]);
  let calls = 0;
  const stop = pollSummary({ getSummaryProcessing: async () => { calls++; return ready; } }, rows[0], assert.fail, assert.fail);
  await flush();
  stop();
  assert.equal(calls, 0);
});

test("backoff stops after three failures and a resubmission starts just one timer", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  const results = [], warnings = [];
  const service = { async getSummaryProcessing() {
    if (++calls <= 3) throw { status: 503 };
    return calls === 4 ? { ...pending, status: "processing" } : ready;
  }};
  const start = row => pollSummary(service, row, result => results.push(result), warning => warnings.push(warning));
  const stop = start(pending);
  await flush();
  for (const delay of [2000, 4000, 30000]) {
    t.mock.timers.tick(delay);
    await flush();
  }
  assert.equal(calls, 3);
  assert.match(warnings.at(-1), /נעצר/);
  stop();
  const [updated] = applyUpload([{ ...pending, title: "A" }], { ...pending, reusedExisting: true }, "B");
  const resume = start(updated);
  await flush();
  t.mock.timers.tick(1000);
  await flush();
  t.mock.timers.tick(30000);
  await flush();
  assert.equal(calls, 5);
  assert.equal(warnings.at(-1), "");
  assert.deepEqual(results.map(r => r.status), ["processing", "ready"]);
  resume();
});

test("cleanup cancels scheduled work and ignores late responses", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  const service = { async getSummaryProcessing() { calls++; return pending; } };
  const stop = pollSummary(service, pending, () => {}, () => {});
  await flush();
  stop();
  const late = [];
  const cancel = pollSummary(service, pending, result => late.push(result), message => late.push(message));
  cancel();
  await flush();
  t.mock.timers.tick(10000);
  await flush();
  assert.equal(calls, 2);
  assert.deepEqual(late, []);
});
