# StudyFlow

שלד לספרינט 1. גרסת העבודה היא Node.js 24.18.0 עם npm. הפקודות מופעלות משורש המאגר ב־PowerShell.

## התקנה

```powershell
npm ci --prefix backend
npm ci --prefix frontend
Copy-Item backend/.env.example backend/.env
```

העתיקו את קובץ הסביבה פעם אחת בלבד. הגדירו בו DATABASE_URL עבור תפקיד שרת פרטי עם הרשאות מתאימות ל־RLS. אין לשמור סודות ב־Git או בצד הלקוח.

## PostgreSQL

להקמת הסכמה במסד פיתוח ריק בלבד, הגדירו את משתני החיבור של psql עבור תפקיד מיגרציה מורשה ונפרד מתפקיד השרת. ודאו שמסד היעד נכון לפני ההרצה.

```powershell
psql -c "SELECT current_database(), current_user"
psql -v ON_ERROR_STOP=1 -f database/migrations/StudyFlow_Sprint1_Schema.sql
```

קובץ database/seed.ts שמור למימוש בהמשך. הקטלוג לדוגמה אינו קטלוג רשמי של HIT.

## הרצה בשני מסופים

```powershell
npm --prefix backend run dev
```

```powershell
npm --prefix frontend run dev
```

פתחו את [דף הבית](http://localhost:5173). בקשות /api מועברות לפורט 3000. [בדיקת החיבור](http://localhost:5173/api/health) מחזירה 200 אחרי SELECT 1 מוצלח או 503 עם DB_UNAVAILABLE כשהחיבור חסר או נכשל.

לבנייה הריצו `npm --prefix backend run build` ו־`npm --prefix frontend run build`.

## עבודה במקביל

חוזי ה־API ודוגמאות התשובות נמצאים ב־shared. רק נתיב הבריאות פעיל. תיקיית integrations/huggingface שמורה לבדיקת ההיתכנות והמיפוי. ראו [חוזה הספרינט](docs/StudyFlow_Sprint1_Technical_Contract.md) לחלוקת המשימות.
