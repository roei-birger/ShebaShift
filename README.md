# ShebaShift

מערכת Web מלאה לשיבוץ משמרות עבור יחידת יחצ"ב במרכז הרפואי שיבא.

המערכת בנויה בגישה דינאמית בלבד: אין חיבור ל-DB, אין שמירת דאטה קבועה, וכל הקלט מתקבל בכל ריצה מחדש מתוך קובץ CSV של Google Forms.

## מבנה הפרויקט

- `backend/` — API מבוסס FastAPI, נרמול CSV של Google Forms, ומנוע שיבוץ עם Google OR-Tools.
- `frontend/` — אפליקציית React + TypeScript עם RTL, מצב כהה/בהיר ולוח שיבוץ אינטראקטיבי.
- `docs/` — מסמכי אפיון, ארכיטקטורה ומפת דרכים.
- `render.yaml` — קונפיגורציית פריסה ל-Render.

## Stack

- Backend: FastAPI, Pydantic, OR-Tools
- Frontend: React, Vite, MUI, dnd-kit
- Deployment: Render

## פורמט קלט נתמך

ה-API מותאם לקובץ CSV שמיוצא מגיליון Google Forms בפורמט המצורף, עם עמודות דוגמת:

- `שם`
- `שם משפחה`
- `מספר אישי`
- `טלפון`
- `מס' ת.ז`
- עמודות ימים בסגנון `יום ראשון - 8.3.2026`
- `אילוצים מיוחדים השבוע`

פענוח הערכים:

- `בוקר` → `morning`
- `צהריים` / `ערב` → `evening`
- `לילה` → `night`
- `חופש` → חסימת כל המשמרות באותו יום
- טקסט עם `דתי` / `שומר שבת` בעמודת האילוצים → סימון עובד דתי

## הרצה מקומית

### Backend

1. ליצור סביבת Python ולהפעיל אותה.
2. להתקין תלויות מתוך `backend/requirements.txt`.
3. להגדיר משתני סביבה לפי `backend/.env.example`.
4. להריץ `uvicorn app.main:app --reload` מתוך תיקיית `backend`.

### Frontend

1. להתקין תלויות עם `npm install` מתוך `frontend`.
2. להריץ `npm run dev`.

## מסמכים

- [PRD](docs/prd.md)
- [Architecture](docs/architecture.md)
- [Roadmap](docs/roadmap.md)
- [User Manual](docs/user-manual.md)
- [Tutorial](docs/tutorial.md)
