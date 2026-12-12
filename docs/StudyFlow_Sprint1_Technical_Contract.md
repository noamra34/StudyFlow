# StudyFlow | מפרט טכני משותף לספרינט 1
גרסה 3.0 • 12.12.2026 • ארבעה חברי צוות • עד חמישה ימים

## 1. החלטות עבודה ותכולה

יעד ההדגמה: אורח בוחר תואר, שנה וקורס ממסד נתונים אמיתי; במסך הקורס שלוש כרטיסיות; סיכום אחד לפחות הועלה באופן מבוקר, משויך לקורס וניתן לפתיחה. במקביל נבדק החיבור ל-Hugging Face. מבחנים לדוגמה ומבחני AI מוצגים ככרטיסיות שטרם מומשו.

| רכיב | החלטת עבודה מוצעת |
|---|---|
| Frontend | React + Vite + TypeScript |
| Backend | Node.js + Express + TypeScript |
| Database | PostgreSQL + pg; ללא ORM |
| Hosting | Supabase אפשרי בכפוף למגבלות; PostgreSQL מקומי כחלופה |
| Storage | קובצי PDF מקומיים בשרת ההדגמה; HF באמצעות קישור מאושר |
| Tools | npm, GitHub, GitHub Projects, VS Code |
| Ports | Frontend 5173; Backend 3000; proxy /api |

TypeScript ודחיית Authentication הן הנחיות המרצה. יתר ההחלטות הן ברירות מחדל מוצעות לצוות. בוחרים גרסת Node.js LTS אחידה ב-Kickoff, שומרים lockfile בכל חבילה ומתקינים באמצעות npm ci לאחר יצירתו. אין צורך ב-Docker, AI, MCP או שירות AI בתשלום. תקציב מודל AI: 0 ש״ח.

מבנה הפרויקט (שלד מוסכם):
```
studyflow/
  frontend/                 # React, src/pages, src/api
  backend/                  # Express, src/routes, src/db, scripts
  database/                 # migrations, seed.ts
  integrations/huggingface/ # POC + mapping.json
  shared/                   # API contracts + mock JSON
  docs/                     # specification + technical contract
  README.md
  .gitignore
```
הצוות עובד מול DB מקומי או DB פיתוח מבודד; בהדגמה משתמשים ב-DB ובתיקיית העלאות של שרת אחד. אין לערבב DB משותף עם העלאות מקומיות על מחשבים שונים. אין לשמור secrets, .env, node_modules או uploads ב-Git. מקור: המצגת הסופית, שקופיות 3–8, 12–16; מדריך הספרינט המעודכן והערות המרצה.

---

# 2. Database Schema

שמות טבלאות ושדות ב-SQL: snake_case. מזהים מספריים חיוביים מסוג integer, נוצרים אוטומטית. ה-API משתמש ב-camelCase. קובץ StudyFlow_Sprint1_Schema.sql הוא טיוטת migration ראשונית נלווית (לא הורצה בפועל).

| טבלה | שדות וסוגי נתונים |
|---|---|
| degree | id integer PK; name text NOT NULL UNIQUE |
| study_year | id integer PK; degree_id integer FK NOT NULL; year_number smallint NOT NULL (>0) |
| course | id integer PK; name text NOT NULL; course_code text NULL UNIQUE |
| course_assignment | id integer PK; study_year_id integer FK NOT NULL; course_id integer FK NOT NULL |
| study_material | id integer PK; course_id integer FK NOT NULL; title text NOT NULL; material_type text; source_type text; source_url text NULL; storage_path text NULL; share_approved boolean DEFAULT false; created_at timestamptz DEFAULT now() |

קשרים ואילוצים:
- degree 1:N study_year; study_year N:M course דרך course_assignment; course 1:N study_material.
- UNIQUE (degree_id, year_number); UNIQUE (study_year_id, course_id). קוד קורס ייחודי כאשר קיים. קורסים בעלי שם זהה אך סילבוס שונה אינם אותו קורס.
- material_type: summary או sample_exam. source_type: huggingface או admin_upload. שני השדות חובה.
- huggingface: source_url חובה, storage_path ריק. admin_upload: storage_path חובה, source_url ריק. שם אחסון פנימי נוצר בשרת; אינו מוחזר ללקוח.
- רק share_approved=true יופיע באתר. שדה זה הוא הרחבת מימוש לצורך הגנת זכויות, לא פיצ'ר חדש. אין מחיקה אוטומטית של נתונים קשורים בספרינט.
- שימוש ב-SQL פרמטרי. ב-Supabase לא לחשוף טבלאות ללקוח; RLS ללא מדיניות ציבורית, והגדרת הרשאת DB מתאימה לתפקיד שרת פרטי בלבד.

## Seed

מפתח DB יכין seed.ts הניתן להרצה חוזרת ללא כפילות: שני תארים לדוגמה (3 ו-4 שנים), רשומת שנה לכל שנה, לפחות קורס אחד לכל שנה, וקורס משותף אחד אם הוא זהה בתוכן. להשתמש בקודי דוגמה יציבים וב-ON CONFLICT או upsert; לא לקבע מזהים אוטומטיים בקוד. קטלוג דוגמה אינו קטלוג רשמי של HIT; לציין זאת ב-README ובממשק. אין צורך בקטלוג מלא השבוע.

אין להקים עדיין User, Question, AnswerOption או ExamAttempt. ה-ERD המלא נשאר במצגת להמשך.

---

# 3. API Contracts | קריאה

בסיס: /api; JSON ב-UTF-8. כל נתיבי הרשימות ציבוריים לקריאה בלבד ומחזירים מערך (גם [] אם אין תוצאות). אין מעטפת data. כל מזהה בנתיב הוא מספר שלם חיובי בטווח integer של PostgreSQL. yearId הוא מזהה רשומה, לא מספר השנה. מזהי הדוגמה אינם IDs קבועים ב-DB.

| Method + Endpoint | קלט | פלט הצלחה |
|---|---|---|
| GET /api/health | ללא | 200 Health |
| GET /api/degrees | ללא | 200 Degree[] |
| GET /api/degrees/:degreeId/years | degreeId | 200 StudyYear[] |
| GET /api/years/:yearId/courses | yearId | 200 Course[] |
| GET /api/courses/:courseId/summaries | courseId | 200 Summary[] |
| GET /api/materials/:materialId/file | materialId | 200 PDF או 302 לקישור מורשה |

דוגמאות לתשובות (נתוני דמה):
```json
GET /api/health
{"status":"ok"}
GET /api/degrees
[{"id":1,"name":"מדעי המחשב"}]
GET /api/degrees/1/years
[{"id":11,"degreeId":1,"yearNumber":1}]
GET /api/years/11/courses
[{"id":101,"name":"אלגוריתמים","courseCode":"DEMO-101"}]
GET /api/courses/101/summaries
[{"id":501,"courseId":101,"title":"סיכום לדוגמה","openUrl":"/api/materials/501/file"}]
```
מיון: תארים וקורסים לפי name ואז id; שנים לפי yearNumber; סיכומים לפי title ואז id. Backend מחזיר רק סיכומים מאושרים מסוג summary. נתיב הקובץ בודק הרשאה לשיתוף בכל בקשה, מחזיר PDF מקומי עם Content-Type: application/pdf או 302 לכתובת HTTPS המאושרת של Hugging Face. אין להחזיר storage_path, פרטי DB או secrets.

חוזי TypeScript משותפים (shared/api-types.ts):
```ts
export type Health = { status: 'ok' };
export type Degree = { id: number; name: string };
export type StudyYear = { id: number; degreeId: number; yearNumber: number };
export type Course = { id: number; name: string; courseCode: string | null };
export type Summary = { id: number; courseId: number; title: string; openUrl: string };
export type ApiError = { error: { code: string; message: string } };
```

---

# 4. שגיאות, העלאה והגדרות סביבה

## חוזה שגיאות אחיד

| HTTP | code | מתי |
|---|---|---|
| 400 | INVALID_ID | מזהה חסר בפורמט הנדרש או מחוץ לטווח (בנתיב שהותאם) |
| 404 | NOT_FOUND | תואר, שנה, קורס או קובץ אינם קיימים; גם חומר לא מאושר |
| 500 | INTERNAL_ERROR | תקלה בלתי צפויה, ללא פרטי מערכת |
| 503 | DB_UNAVAILABLE | DB לא זמין (כולל health) |

```json
{"error":{"code":"NOT_FOUND","message":"Course not found"}}
```
אם רשומת האב קיימת אך אין ילדים, מחזירים 200 עם []. health בודק חיבור DB באמצעות SELECT 1. Frontend מציג הודעת טעינה, מצב ריק והודעת שגיאה בעברית; איפוס שנה וקורס בעת שינוי תואר, ואיפוס קורס בעת שינוי שנה. להשתמש ב-proxy של Vite ל-/api; אין סיסמאות או חיבור ל-DB מהפרונט.

## העלאת סיכום מבוקרת (ללא Auth)

החלטת מימוש לספרינט: סקריפט CLI מקומי ב-TypeScript, במקום POST ציבורי. BE אחראי עליו. הפקודה היא חוזה לפיתוח (עדיין אינה קיימת):
```
cd backend
npm run upload:summary -- --course-id 101 --file ./demo.pdf --title "Demo summary" --confirm-sharing
```
קלט: מזהה קורס קיים, כותרת לא ריקה, PDF בלבד (בדיקת סיומת וחתימת PDF), עד 10 MiB, ואישור מפורש לזכות שיתוף. מייצרים שם UUID.pdf, שומרים תחת UPLOAD_DIR, יוצרים רשומה מסוג summary/admin_upload עם share_approved=true. אם DB נכשל, מוחקים קובץ שנשמר; שגיאה עם exit code שאינו אפס. הצלחה: JSON עם Summary כפי שמוגדר בחוזה. אין נתיב POST ציבורי או סריקת תיקיות פתוחה. אין להעלות מסמכים רגישים או ללא אישור.

## הגדרות סביבה (דוגמה בלבד)
```
# backend/.env.example
PORT=3000
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DB
UPLOAD_DIR=./uploads
# frontend: Vite proxy /api -> http://localhost:3000
```
מפתחות אמיתיים ב-.env מקומי בלבד. חיבור מרוחק לפי הגדרות TLS של הספק. README יכלול הוראות התקנה, migration, seed והרצה בפועל. אין צורך בחשבון משתמש או במודל AI.

---

# 5. Hugging Face | חוזה אינטגרציה

מאגר הבדיקה: https://huggingface.co/datasets/CS26/Computer-Science

הגישה לרשימת תיקיות השורש כבר אומתה בצילום המסך של הצוות. עדיין נדרש לאמת תיקיות פנימיות, הורדת קבצים, מיפוי לקורסים וזכויות שימוש. בספרינט נבחר ייבוא metadata וקישורים מאושרים בלבד; אין צורך להעתיק את כל המאגר. בחירת שיטת האינטגרציה הקבועה נותרת פתוחה.

תוצר HF: POC ב-TypeScript, עבור קורס אחד, וקובץ mapping.json בתיקיית integrations/huggingface. דוגמה למבנה, לא לקישור אמיתי:
```json
[
  {
    "courseCode": "DEMO-101",
    "title": "Summary demo",
    "materialType": "summary",
    "sourceType": "huggingface",
    "sourceUrl": "https://huggingface.co/datasets/OWNER/REPO/resolve/REVISION/PATH.pdf",
    "shareApproved": false
  }
]
```
HF מספק את רשימת הקבצים ואת המיפוי באמצעות courseCode מוסכם. DB/BE מייבאים רשומות רק לאחר בדיקת התאמה והרשאה. לא משתמשים בשם הקורס בלבד כמזהה. להשתמש בנתיב קובץ מקודד תקין וב-revision קבוע כשאפשר. השרת מגביל URLs למקור HTTPS מאושר של Hugging Face ולא מבצע fetch לכתובת שרירותית שסופקה על ידי משתמש. אין לפרסם חומר לא מאושר אפילו אם אפשר לפתוח אותו בדפדפן.

אם לא הושגה הרשאה במועד: מדגימים PDF מקורי של הצוות שהועלה דרך CLI; מציגים את ה-POC בנפרד ולא טוענים שהחיבור המלא הושלם. MVP עתידי יכלול סיכומים ומבחנים לדוגמה; אין חובה לממש את רשימת המבחנים השבוע.

---

# 6. חלוקת אחריות, אינטגרציה והגשה

| בעל תפקיד | משימות ותוצר לסוף יום 3 |
|---|---|
| FE (5–7 שעות) | FE-01 שלד וכניסה כאורח; FE-02 תואר/שנה/קורס עם mock; FE-03 שלוש כרטיסיות; FE-04 סיכומים ופתיחת קובץ, מצבי שגיאה וטעינה |
| BE (5–7 שעות) | BE-01 שרת ו-health; BE-02 שלושת APIs לקטלוג; BE-03 DB, רשימת סיכומים וקובץ; BE-04 CLI העלאה ותיעוד |
| DB (4–6 שעות) | DB-01 migration; DB-02 אילוצים וקשרים; DB-03 seed חוזר; DB-04 קטלוג דוגמה, חיבור והוראות |
| HF (4–6 שעות) | HF-01 תיקיות; HF-02 פתיחת PDF; HF-03 זכויות; HF-04 mapping.json ו-POC |

FE מתחיל עם mocks לפי החוזה. BE מתחיל עם ממשק נתונים זמני ומחליף ל-pg. DB מכין migration ו-seed; HF עובד בתיקייה נפרדת. משנים חוזה רק לאחר עדכון shared והודעה למפתחים המושפעים. לכל משימה Issue ו-Branch, PR ובדיקת עמית; לא דוחפים ישירות ל-main. אחראי אינטגרציה אחד נבחר מהארבעה.

## סדר עבודה ולוחות זמנים

יום 1: החלטות, repo, שלד וחוזים. ימים 2–3: עבודה עצמאית. יום 4: DB → BE → FE → HF/סיכומים. יום 5: תיקונים והדגמה. אם יש פחות מחמישה ימים, שומרים זמן אינטגרציה לפני ההגשה ומצמצמים את חיבור HF למדגם אחד. אין לדחות אינטגרציה ליום ההגשה.

## בדיקות קבלה (Definition of Done)

- תואר בן 3 שנים מציג 3 אפשרויות ותואר בן 4 מציג 4; שינוי בחירה מאפס תלות; קורס מוצג רק אם משויך לשנה.
- קורס משותף משויך לשתי שנים/תארים ללא כפילות בקורס ובחומרים; שנה ריקה מחזירה []. בדיקת מזהה לא תקין, רשומת אב לא קיימת ו-DB לא זמין.
- העלאת PDF מורשה מצליחה; סוג לא תקין/קורס לא קיים נדחים. סיכום מאושר מופיע ונפתח, סיכום לא מאושר אינו נגיש.
- FE מציג שלוש כרטיסיות, מסמן מה שלא מומש; HF POC מתועד; חבר נוסף מצליח להריץ מה-README.

## מה סוגרים בפגישה (20–30 דקות)

1. מי לוקח כל תחום ומי אחראי אינטגרציה. 2. זמינות ומועד מסירה/בדיקה. 3. פתיחת repo והרשאות, סביבת DB וגרסת Node אחידה. 4. אישור מהיר של ברירות המחדל והחוזים או הסתייגות ממוקדת. אין דיון מחדש ב-AI או ב-MCP.

המסמך הוא מפרט עבודה מוצע, לא קוד שנבדק. ה-SQL מצורף כטיוטת migration וטרם הורץ; צוות DB/BE יבדוק הרשאות, חיבור, migration ו-seed בסביבה שבחר. משכי העבודה הם אומדנים, ותאריך ההגשה המדויק טרם נקבע.
