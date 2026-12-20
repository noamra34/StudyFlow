type Course = {
  program: string;
  edition: string;
  code: string;
  title: string;
  year?: string;
  semester?: string;
  customId?: string;
};

export function courseKey(course: Course) {
  return course.customId
    ? JSON.stringify(["custom", course.customId])
    : JSON.stringify([course.program, course.edition, course.code, course.title]);
}

type Saved = {
  custom: Course[];
  done: Record<string, number[]>;
  stars: string[];
  last?: Course;
};

export function migrateCustomCourses(saved: Saved): Saved {
  if (saved.custom.every(course => course.customId)) return saved;
  const done = { ...saved.done };
  const stars = new Set(saved.stars);
  let last = saved.last;
  const custom = saved.custom.map((course, index) => {
    if (course.customId) return course;
    // Legacy order is stable until the next normal save persists these IDs.
    const migrated = { ...course, customId: "legacy-" + index };
    const oldKey = courseKey(course);
    const key = courseKey(migrated);
    // Previously indistinguishable courses inherit the same starting progress.
    if (saved.done[oldKey]) done[key] = [...saved.done[oldKey]];
    if (saved.stars.includes(oldKey)) stars.add(key);
    delete done[oldKey];
    stars.delete(oldKey);
    if (last && courseKey(last) === oldKey &&
        last.year === course.year && last.semester === course.semester) last = migrated;
    return migrated;
  });
  return { ...saved, custom, done, stars: [...stars], last };
}
