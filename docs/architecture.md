# Architecture — ShebaShift

## High Level

המערכת בנויה כמונורפו לוגי עם שני שירותים:

- Frontend: React + Vite + TypeScript
- Backend: FastAPI + OR-Tools

## Backend Layers

1. API Layer — קבלת בקשות, ולידציה, החזרת JSON
2. Service Layer — ייבוא CSV של Google Forms, ניתוח אילוצים, הרצת אופטימיזציה, ייצוא ארטיפקטים
3. Optimization Layer — מודל CP-SAT של OR-Tools

## Core Entities

- Employee
- WeeklyPositionRequirement
- Assignment
- OnCallAssignment
- DayOff
- RuleViolation

## Scheduling Flow

1. העלאת CSV
2. Normalization של עובדים והעדפות מתוך Google Forms
3. הזנת תקנים שבועיים דינאמית מה-UI
4. יצירת מודל אילוצים שבועי
5. פתרון עם OR-Tools
6. יצירת output בזיכרון בלבד
7. הצגה ועריכה ידנית ב-UI
8. ייצוא סופי כארטיפקט

## Frontend Areas

- Setup page
- Weekly board
- On-call view
- Days off view
- Metrics dashboard

## Deployment

- Frontend כ-static site על Render
- Backend כ-web service על Render

## Persistence Policy

- אין מסד נתונים
- אין שמירת היסטוריה בין ריצות
- כל שיבוץ נוצר מחדש מקלט הקובץ השבועי והגדרות המסך
- רק קבצי output/export נוצרים לפי דרישה

## Suggested Next Iterations

1. חיבור מלא בין UI ל-API של Google Forms CSV
2. מימוש solver מלא עם משקלים מתכווננים
3. הוספת PDF export בעברית
4. שיפור parser לאילוצים טקסטואליים
