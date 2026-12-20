import catalogRows from "./HIT-Courses.json";
import pendingRows from "./HIT-CS-2027-pending.json";
// רשומות הקטלוג + קורסי שנים ב׳–ג׳ במדעי המחשב (תשפ״ז) שמספרם טרם פורסם בידיעון
const rows: any[] = [...catalogRows, ...pendingRows];
const unique = (xs: string[]) =>
  [...new Set(xs.filter(Boolean))].sort((a, b) => a.localeCompare(b, "he"));
const programs = unique(rows.map((x) => x.program));
// תוכניות תואר שאפשר להירשם אליהן (בלי מאגרים משותפים או רשומות לבדיקה)
const degreePrograms = programs.filter(
  (x) => !/משותף|לבדיקה|רב־תחומיים/.test(x),
);
const isMaster = (p: string) => p.endsWith(" · שני");
const baseName = (p: string) => p.replace(/ · שני$/, "");
const yearsIn = (p: string) =>
  Math.max(
    0,
    ...rows
      .filter((x) => x.program === p && x.year)
      .map((x) => "אבגדהוזח".indexOf(x.year) + 1),
  );
const defaultLength = (p: string) =>
  isMaster(p) ? 2 : yearsIn(p) || (/^(הנדסת|עיצוב)/.test(p) ? 4 : 3);
import { createRoot } from "react-dom/client";
import { useState as state } from "react";
import {
  GraduationCap,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowLeft,
  BookOpen,
  Code,
  Network,
  Calculator,
  PlayCircle,
  FileText,
  Sparkles,
  LogOut,
  Plus,
  Search,
  CheckCircle,
} from "lucide-react";
import { HIT } from "./data";
import { courseKey as key, migrateCustomCourses } from "./utils/courseIdentity";
import { Practice } from "./components/Practice";
import { createMockPracticeService } from "./services/mockPracticeService";
import { SummaryUpload } from "./components/SummaryUpload";
import { createSummaryService } from "./services/summaryService";
import "@fontsource/heebo/hebrew-400.css";
import "@fontsource/heebo/hebrew-700.css";
import "./style.css";
const logo = (
  <strong dir="ltr">
    <GraduationCap size={38} />
    Study<span>Flow</span>
  </strong>
);
const initial = [HIT, "מדעי המחשב", "ראשון", 3, "א"];
function Choice({ title, list, value, set }) {
  const [open, O] = state(false);
  return (
    <label className="pick">
      {title}
      <input
        required
        value={value}
        placeholder="הקלדה או בחירה מהרשימה"
        onFocus={(e) => {
          e.target.select();
          O(true);
        }}
        onBlur={() => O(false)}
        onChange={(e) => set(e.target.value)}
      />
      {open && (
        <section>
          {list
            .filter((x) => x.toLowerCase().includes(value.trim().toLowerCase()))
            .sort((a, b) => a.localeCompare(b, "he"))
            .map((x) => (
              <button
                type="button"
                key={x}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  set(x);
                  O(false);
                }}
              >
                {x}
              </button>
            ))}
          {value && <small>אפשר גם להזין שם חופשי</small>}
        </section>
      )}
    </label>
  );
}
const years = "אבגדהוזח";
function App() {
  const [profile, P] = state<any>(null),
    [reg, R] = state(false),
    [eye, E] = state(false),
    [field, F] = state(""),
    [level, L] = state("ראשון"),
    [length, N] = state(3),
    [current, Cur] = state("א");
  const options = degreePrograms
    .filter((x) => isMaster(x) === (level === "שני"))
    .map(baseName);
  function duration(f, l) {
    const p = f + (l === "שני" ? " · שני" : "");
    const n = programs.includes(p) ? defaultLength(p) : l === "שני" ? 2 : 3;
    N(n);
    if (years.indexOf(current) >= n) Cur("א");
  }
  function enter(p) {
    P(p);
  }
  if (!profile)
    return (
      <main>
        <aside>
          <img
            src={new URL("./art.svg", import.meta.url).href}
            alt="ספרים וכובע בוגרים"
          />
          <h1>ללמוד בקצב שלך.</h1>
          <p>סיכומים, תרגול ומבחנים לכל קורס במקום אחד</p>
        </aside>
        <article>
          <form
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              if (d.has("remember")) localStorage.email = d.get("email");
              else localStorage.removeItem("email");
              enter(
                reg ? [HIT, field.trim(), level, length, current] : initial,
              );
            }}
          >
            {logo}
            <h1>{reg ? "יצירת חשבון" : "ברוכים הבאים"}</h1>
            <p>
              {reg
                ? "נתאים את מרחב הלמידה למסלול שלך"
                : "התחברו כדי להמשיך ללמוד"}
            </p>
            <nav>
              {["התחברות", "הרשמה"].map((x, i) => (
                <button
                  type="button"
                  key={x}
                  className={+reg === i ? "active" : ""}
                  onClick={() => R(!!i)}
                >
                  {x}
                </button>
              ))}
            </nav>
            <label>
              כתובת מייל
              <div>
                <Mail />
                <input
                  name="email"
                  type="email"
                  required
                  defaultValue={localStorage.email}
                  placeholder="name@example.com"
                />
              </div>
            </label>
            <label>
              סיסמה
              <div>
                <Lock />
                <input
                  type={eye ? "text" : "password"}
                  required
                  placeholder="הקלידו סיסמה לדוגמה"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  aria-label="הצגת סיסמה"
                  onClick={() => E(!eye)}
                >
                  {eye ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </label>
            {reg && (
              <>
                <label className="pick">
                  מוסד לימודים
                  <select value={HIT} onChange={() => {}}>
                    <option value={HIT}>{HIT}</option>
                  </select>
                </label>
                <Choice
                  title="תוכנית לימודים ב־HIT"
                  value={field}
                  list={options}
                  set={(f) => {
                    F(f);
                    duration(f, level);
                  }}
                />
                <footer>
                  <label>
                    תואר
                    <select
                      value={level}
                      onChange={(e) => {
                        L(e.target.value);
                        duration(field, e.target.value);
                      }}
                    >
                      {["ראשון", "שני"].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    משך בשנים
                    <select
                      value={length}
                      onChange={(e) => {
                        N(+e.target.value);
                        if (years.indexOf(current) >= +e.target.value) Cur("א");
                      }}
                    >
                      {Array.from(years.slice(0, 5), (_, i) => (
                        <option key={i}>{i + 1}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    שנה נוכחית
                    <select value={current} onChange={(e) => Cur(e.target.value)}>
                      {Array.from(years.slice(0, length), (x) => (
                        <option key={x} value={x}>
                          {x}׳
                        </option>
                      ))}
                    </select>
                  </label>
                </footer>
              </>
            )}
            <label className="check">
              <input
                type="checkbox"
                name="remember"
                defaultChecked={!!localStorage.email}
              />
              זכרו את המייל שלי במכשיר הזה
            </label>
            <button className="primary">
              {reg ? "יצירת חשבון" : "התחברות"} <ArrowLeft />
            </button>
            <small>מצב הדגמה · השתמשו בפרטים לדוגמה בלבד</small>
            <button
              type="button"
              className="guest"
              onClick={() => enter(initial)}
            >
              כניסה כאורח <ArrowLeft />
            </button>
          </form>
        </article>
      </main>
    );
  return <Dashboard profile={profile} exit={() => P(null)} />;
}
function Dashboard({ profile, exit }) {
  const [summaries] = state(createSummaryService);
  const hit = true; // HIT הוא המוסד היחיד כרגע
  const myYear = profile[4] || "א";
  const preferred = profile[1] + (profile[2] === "שני" ? " · שני" : "");
  const [program, P] = state(
      hit && programs.includes(preferred) ? preferred : "",
    ),
    [all, All] = state(false),
    [year, Y] = state(myYear),
    [edition, E] = state(""),
    [track, T] = state(""),
    [sem, S] = state(""),
    [search, Q] = state(""),
    [course, C] = state<any>(null),
    [limit, L] = state(18),
    [fav, F] = state(false);
  const [saved, update] = state<any>(() =>
    migrateCustomCourses(
      JSON.parse(
        localStorage.getItem("learning-v2") ||
          '{"done":{},"stars":[],"custom":[]}',
      ),
    ),
  );
  function save(p) {
    const v = { ...saved, ...p };
    update(v);
    localStorage.setItem("learning-v2", JSON.stringify(v));
  }
  const star = (x) => saved.stars.includes(key(x));
  const group = program || (!all ? preferred : "");
  const base =
    all || hit ? rows.filter((x) => !group || x.program === group) : [];
  const editions = unique(base.map((x) => x.edition)).reverse();
  const ed = edition || (!all ? editions[0] : "");
  const subset = base.filter((x) => !ed || x.edition === ed);
  const tracks = unique(
    subset
      .filter((x) => x.year && /מסלול|התמחות|שנים ג/.test(x.section))
      .map((x) => x.section),
  );
  const own = saved.custom.filter(
    (x) => x.school === profile[0] && x.program === group && x.edition === ed,
  );
  const list = [...subset, ...own].filter(
    (x) => !track || x.section === track || !x.source,
  );
  const count = Math.max(
    ...subset.map((x) => years.indexOf(x.year) + 1),
    ...(program === preferred && !all
      ? [profile[3]]
      : [
          program.includes("שני")
            ? 2
            : program.startsWith("הנדסת") || program.startsWith("עיצוב")
              ? 4
              : 3,
        ]),
  );
  const filtered = list.filter(
    (x) =>
      (!year || year === (x.year || "?")) &&
      (!sem || sem === x.semester) &&
      (!fav || star(x)) &&
      [x.title, x.code, x.program]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const cards = [...new Map(filtered.map((x) => [key(x), x])).values()];
  function reset(p, a) {
    P(p);
    All(a);
    E("");
    Y(a ? "" : p === preferred ? myYear : "א");
    Q("");
    S("");
    T("");
    F(false);
    L(18);
    C(null);
  }
  function open(x) {
    save({ last: x });
    C(x);
    window.scrollTo(0, 0);
  }
  function select(label, val, options, change, empty) {
    return (
      <label>
        {label}
        <select
          value={val}
          onChange={(e) => {
            change(e.target.value);
            L(18);
          }}
        >
          {empty && <option value="">{empty}</option>}
          {options.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <>
      <header>
        {logo}
        <div className="links">
          <button
            className={!all ? "chosen" : ""}
            onClick={() =>
              reset(hit && programs.includes(preferred) ? preferred : "", false)
            }
          >
            הקורסים שלי
          </button>
          <button
            className={all ? "chosen" : ""}
            onClick={() => reset("", true)}
          >
            קטלוג HIT
          </button>
        </div>
        <button onClick={exit}>
          <LogOut />
          יציאה
        </button>
      </header>
      <div className="wrap">
        {course ? (
          <>
            <div className="meta">
              {course.program} · {course.code || "מספר טרם פורסם"}{" "}
              {course.edition}{" "}
              {course.source && (
                <a target="_blank" href={course.source}>
                  לידיעון המקורי ↗
                </a>
              )}
            </div>
            <Room
              summaries={summaries}
              courseId={summaries.courseId(key(course))}
              key={key(course)}
              courseCode={String(course.code ?? "")}
              title={course.title}
              back={() => C(null)}
              done={saved.done[key(course)] || []}
              save={(v) => save({ done: { ...saved.done, [key(course)]: v } })}
            />
          </>
        ) : (
          <>
            <div className="hero">
              <div>
                <b>{all ? "מכון טכנולוגי חולון" : profile[0]}</b>
                <h1>{all ? "קטלוג הקורסים" : "הקורסים שלי"}</h1>
                <p>
                  {all
                    ? new Set(catalogRows.map((x) => x.code)).size +
                      " קודים שונים מתוך ידיעוני HIT"
                    : group +
                      "  ·  " +
                      (ed || "תוכנית אישית") +
                      (group === preferred ? "  ·  אני בשנה " + myYear + "׳" : "")}
                </p>
                {!all && saved.last && (
                  <button onClick={() => open(saved.last)}>
                    להמשיך ללמוד · {saved.last.title}
                    <ArrowLeft />
                  </button>
                )}
              </div>
              <img src={new URL("./art.svg", import.meta.url).href} alt="" />
            </div>
            <div className="filters">
              {(hit || all) &&
                select(
                  "תוכנית לימודים",
                  group,
                  unique([...programs, group]),
                  (x) => reset(x, all),
                  all ? "כל התוכניות" : null,
                )}
              {editions.length > 0 &&
                select(
                  "ידיעון",
                  ed,
                  editions,
                  (v) => {
                    E(v);
                    T("");
                    Y("");
                  },
                  all ? "כל השנתונים" : null,
                )}
              {tracks.length > 0 &&
                group &&
                select("מסלול או מדור", track, tracks, T, "כל המסלולים")}
              {select("סמסטר", sem, ["א", "ב", "קיץ"], S, "כל הסמסטרים")}
            </div>
            <footer className="years">
              {[
                "",
                ...years.slice(0, count),
                ...(list.some((x) => !x.year) ? ["?"] : []),
              ].map((x) => (
                <button
                  key={x}
                  className={year === x ? "primary" : ""}
                  onClick={() => {
                    Y(x);
                    L(18);
                  }}
                >
                  {!x
                    ? "כל השנים"
                    : x === "?"
                      ? "ללא שיוך לשנה"
                      : "שנה " + x + "׳"}
                </button>
              ))}
            </footer>
            <footer>
              <div className="search">
                <Search />
                <input
                  placeholder="חיפוש קורס לפי שם או קוד"
                  value={search}
                  onChange={(e) => {
                    Q(e.target.value);
                    L(18);
                  }}
                />
              </div>
              <button
                className={fav ? "primary" : ""}
                aria-pressed={fav}
                onClick={() => F(!fav)}
              >
                ★ מועדפים
              </button>
              {!all && (
                <button
                  onClick={() => {
                    const title = prompt("שם הקורס הפרטי")?.trim();
                    if (title) {
                      save({
                        custom: [
                          ...saved.custom,
                          {
                            title,
                            program: group,
                            edition: ed,
                            year: year || "א",
                            semester: sem,
                            school: profile[0],
                            customId: crypto.randomUUID(),
                            code: "אישי",
                          },
                        ],
                      });
                      Q("");
                      F(false);
                      L(9999);
                    }
                  }}
                >
                  <Plus />
                  הוספת קורס
                </button>
              )}
            </footer>
            {cards.some((x) => x.note) && (
              <p className="note">
                בידיעון תשפ״ז של מדעי המחשב מופיעים לשנים ב׳–ג׳ שמות הקורסים
                בלבד. מספרי הקורסים יפורסמו בהמשך. אם התחלת ללמוד לפני תשפ״ז,
                ייתכן שהתוכנית שלך לפי ידיעון קודם (אפשר לבחור תשפ״ו למעלה).
                כדאי לוודא מול המזכירות.
              </p>
            )}
            <p>
              {cards.length} תוצאות · השיוכים מבוססים על חילוץ אוטומטי. מומלץ
              לבדוק בידיעון.
            </p>
            <div className="grid">
              {cards.slice(0, limit).map((x, i) => {
                const Icon = [Code, Calculator, Network, BookOpen][i % 4];
                return (
                  <div key={key(x)} className="tile">
                    <button className="card" onClick={() => open(x)}>
                      <Icon />
                      <small>{x.code || "מספר קורס טרם פורסם"}</small>
                      <h2>{x.title}</h2>
                      <p>
                        {x.program} {x.edition} {x.year && " · שנה " + x.year}{" "}
                        {x.semester && " · סמסטר " + x.semester}
                      </p>
                      <Meter done={saved.done[key(x)] || []} />
                    </button>
                    <button
                      className="star"
                      aria-label={"מועדפים " + x.title}
                      aria-pressed={star(x)}
                      onClick={() =>
                        save({
                          stars: star(x)
                            ? saved.stars.filter((k) => k !== key(x))
                            : [...saved.stars, key(x)],
                        })
                      }
                    >
                      {star(x) ? "★" : "☆"}
                    </button>
                  </div>
                );
              })}
            </div>
            {!cards.length && (
              <p>
                לא נמצאו קורסים בבחירה הזו. אפשר לבחור את כל השנים או לחפש
                בקטלוג HIT.
              </p>
            )}
            {cards.length > limit && (
              <button className="primary more" onClick={() => L(limit + 24)}>
                הצגת קורסים נוספים
              </button>
            )}
          </>
        )}
      </div>
    </>
  );
}
const tabs = [
  "סיכומים",
  "מבחנים משנים קודמות",
  "תרגול AI",
  "סרטונים",
  "שאלות לבוט",
];
function Meter({ done }) {
  return (
    <div className="meter">
      התקדמות · {done.length * 25}%<progress value={done.length} max="4" />
    </div>
  );
}
function Room({ courseCode, title, back, done, save, summaries, courseId }) {
  const [practice] = state(() => createMockPracticeService(courseId, courseCode));
  const [t, T] = state(0),
    [query, A] = state(""),
    [mode, M] = state(false),
    [answer, B] = state(""),
    [index, I] = state(0),
    [custom, U] = state<any[]>([]);
  const sample = /^(61101|61104|60172|60033)$/.test(courseCode);
  const docs = [
    ...(sample
      ? [
          [
            "סיכום 1 · מבני נתונים",
            "מחסנית פועלת בשיטת LIFO, כך שהאיבר האחרון שנכנס יוצא ראשון. תור פועל בשיטת FIFO, כך שהאיבר הראשון שנכנס יוצא ראשון. מערך מאפשר גישה ישירה לאיבר באמצעות אינדקס.",
          ],
          [
            "סיכום 2 · חיפוש",
            "חיפוש בינארי דורש מערך ממוין ומצמצם את טווח החיפוש בחצי בכל שלב. חיפוש סדרתי בודק את האיברים בזה אחר זה.",
          ],
          [
            "מבחן לדוגמה · מועד א׳ · שאלה 1",
            "כיצד תיראה מחסנית אחרי הכנסת 3 ואז 5 והוצאת איבר אחד?",
            1,
          ],
          [
            "מבחן לדוגמה · מועד ב׳ · שאלה 2",
            "מדוע חיפוש בינארי דורש מערך ממוין?",
            1,
          ],
        ]
      : []),
    ...custom,
  ];
  const lines = docs.flatMap(([src, txt, type]) =>
    txt
      .split(/[.\n]+/)
      .map((s) => ({ src, s: s.trim(), type }))
      .filter((x) => x.s),
  );
  const pool = lines.filter((x) => !x.type && x.s.split(" ").length > 2);
  const item = pool[index % pool.length],
    word = item?.s.split(" ")[0];
  const opts = Array.from(
    new Set<string>([
      word,
      ...pool.map((x) => x.s.split(" ")[0]),
      "תמיד",
      "לעולם",
    ]),
  ).slice(0, 3);
  opts.unshift(...opts.splice(index % 3));
  const hits = lines.filter((x) =>
    query
      .split(/\s+/)
      .some((w) => w.length > 1 && x.s.includes(w.replace(/[?.,]/g, ""))),
  );
  return (
    <>
      <button onClick={back}>→ כל הקורסים</button>
      <h1>{title}</h1>
      <Meter done={done} />
      <footer className="years">
        {tabs.map((x, i) => {
          let Icon = [BookOpen, FileText, Sparkles, PlayCircle, Search][i];
          return (
            <button
              key={x}
              className={t === i ? "primary" : ""}
              onClick={() => T(i)}
            >
              <Icon />
              {x}
            </button>
          );
        })}
      </footer>
      <article className="panel">
        <h2>{tabs[t]}</h2>
        <SummaryUpload key={courseId} service={summaries} courseId={courseId} active={t === 0} />
        {t < 2 && (
          <>
            <p>חומרי הדגמה · קובצי טקסט זמינים עד יציאה מהקורס</p>
            {docs
              .filter((x) => +!!x[2] === t)
              .map(([src, txt], i) => (
                <details key={src + i}>
                  <summary>{src}</summary>
                  <p>{txt}</p>
                </details>
              ))}
            <label>
              הוספת {t ? "מבחן" : "סיכום"} מקומי (TXT)
              <input
                type="file"
                accept=".txt"
                onChange={async (e) => {
                  const f = e.target.files[0];
                  if (f) {
                    const txt = await f.text();
                    U([...custom, [f.name, txt, t]]);
                    I(0);
                    B("");
                  }
                }}
              />
            </label>
          </>
        )}
        {t === 3 && sample && (
          <a target="_blank" href="https://www.youtube.com/watch?v=0euvEdPwQnQ">
            <PlayCircle /> Harvard CS50 · מבני נתונים (אנגלית) ↗
          </a>
        )}
        {t === 3 &&
          ["הרצאה", "תרגול"].map((x) => (
            <a
              key={x}
              target="_blank"
              href={
                "https://www.youtube.com/results?search_query=" +
                encodeURIComponent(title + " " + x)
              }
            >
              <PlayCircle /> חיפוש ביוטיוב · {x} בנושא {title} ↗
            </a>
          ))}
        {t === 4 && (
          <>
            <p>הדמיית בוט · איתור ציטוטים לפי מילים מתוך הסיכומים והמבחנים</p>
            <input
              placeholder="איפה מופיעה מחסנית?"
              value={query}
              onChange={(e) => A(e.target.value)}
            />
            {query &&
              (hits.length ? (
                hits.map(({ src, s }, i) => (
                  <blockquote key={i}>
                    <b>{src}</b>
                    <br />
                    {s}
                  </blockquote>
                ))
              ) : (
                <p>לא נמצא אזכור. נסו מילת מפתח מהחומר.</p>
              ))}
          </>
        )}
        {t === 2 && (
          <>
            <Practice key={courseId} courseId={courseId} service={practice} />
            <details>
              <summary>תרגול מקומי · שאלות השלמה מהסיכומים</summary>
              {item ? (
                <>
                  <nav>
                    {["אמריקאיות", "פתוחות"].map((x, i) => (
                      <button
                        className={+mode === i ? "active" : ""}
                        key={x}
                        onClick={() => {
                          M(!!i);
                          B("");
                        }}
                      >
                        {x}
                      </button>
                    ))}
                  </nav>
                  <b>
                    {mode
                      ? "הסבירו במילים שלכם את המשפט והשלימו את המושג החסר"
                      : "מה המושג החסר?"}
                  </b>
                  <h3>____ {item.s.slice(word.length)}</h3>
                  {mode ? (
                    <>
                      <textarea key={index} placeholder="התשובה שלי" />
                      <button onClick={() => B(word)}>הצגת פתרון להשוואה</button>
                    </>
                  ) : (
                    opts.map((x) => (
                      <button className="option" key={x} onClick={() => B(x)}>
                        {x}
                      </button>
                    ))
                  )}
                  {answer && (
                    <blockquote>
                      {mode
                        ? "מקור להשוואה"
                        : answer === word
                          ? "נכון!"
                          : "התשובה היא " + word}{" "}
                      · {item.src}
                      <p>{item.s}</p>
                      <button
                        onClick={() => {
                          I(index + 1);
                          B("");
                        }}
                      >
                        לשאלה הבאה ←
                      </button>
                    </blockquote>
                  )}
                </>
              ) : (
                <p>הוסיפו סיכום עם משפטים מלאים בכרטיסיית הסיכומים.</p>
              )}
            </details>
          </>
        )}
        {t !== 4 && (
          <button
            className="primary"
            onClick={() =>
              save(
                done.includes(t) ? done.filter((x) => x !== t) : [...done, t],
              )
            }
          >
            <CheckCircle />
            {done.includes(t) ? "הושלם · ביטול הסימון" : "סימון השלב כהושלם"}
          </button>
        )}
      </article>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
