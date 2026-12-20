import test from "node:test";
import assert from "node:assert/strict";
import { courseKey, migrateCustomCourses } from "../src/utils/courseIdentity.ts";
import { createMockSummaryService } from "../src/services/mockSummaryService.ts";

const first = { code: "אישי", program: "CS", edition: "2026", title: "פרויקט", year: "א" };
const second = { ...first, year: "ב" };
const oldKey = JSON.stringify(["CS","2026","אישי","פרויקט"]);
const legacy = { custom: [first, second], done: { [oldKey]: [1, 2] }, stars: [oldKey], last: second };

test("migration preserves progress, favorites, last course and catalog keys across reloads", () => {
  const saved = migrateCustomCourses(legacy);
  const keys = saved.custom.map(courseKey);
  assert.notEqual(keys[0], keys[1]);
  assert.equal(courseKey(saved.last), keys[1]);
  assert.deepEqual(saved.stars, keys);
  assert.deepEqual(saved.done[keys[1]], [1, 2]);
  saved.done[keys[0]].push(3);
  assert.deepEqual(saved.done[keys[1]], [1, 2]);
  assert.deepEqual(migrateCustomCourses(JSON.parse(JSON.stringify(saved))), saved);
  assert.deepEqual(migrateCustomCourses(legacy).custom.map(courseKey), keys);
  assert.equal(courseKey({ ...first, code: "123" }), JSON.stringify(["CS","2026","123","פרויקט"]));
});

test("even identical custom courses isolate summaries and duplicate checks", async () => {
  const saved = migrateCustomCourses({ ...legacy, custom: [first, first, { ...first, customId: "added" }] });
  const service = createMockSummaryService({ delay: 0 });
  const ids = saved.custom.map(course => service.courseId(courseKey(course)));
  assert.equal(new Set(ids).size, 3);
  for (const id of ids) {
    assert.deepEqual(service.list(id), []);
    const response = await service.uploadSummary(id, {
      file: new File(["%PDF-1.7"], "demo.pdf"), title: "א", rightsConfirmed: true,
    });
    assert.equal(response.reusedExisting, false);
  }
});
