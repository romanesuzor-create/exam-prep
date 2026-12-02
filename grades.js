/* Grades from the school's "My grades" page (S1 2026-2027), entered 2 Dec 2026 (graded items use the course averages shown by the school, e.g. 69.3 not 69).
   Rules: each unit (Business, Data, Humanities, Mathematics) needs an average of at least 50%,
   and each course needs at least 35%. Unit average = ECTS-weighted average of its courses.
   Grades typed in the app's Grades page override the values below (saved on the device).
   unknown: true = the assessment breakdown was not in the screenshots; one 100% final is assumed. */
window.GRADES = {
  passUnit: 50,
  passCourse: 35,
  units: [
    {id: 'business', name: 'Business', courses: [
      {id: 'micro', name: 'Microeconomics', ects: 2, app: 'micro', items: [
        {id: 'micro_a1', name: 'Assessment 1 · MCQ', date: '2026-11-30', w: 25, g: 38.1},
        {id: 'micro_a2', name: 'Assessment 2 · Oral exam', date: '2026-12-18', w: 25},
        {id: 'micro_f', name: 'Final · Written exam', date: '2027-01-14', w: 50}]},
      {id: 'finance', name: 'Financial Accounting & Statements', ects: 2, app: 'finance', items: [
        {id: 'fin_a1', name: 'Assessment 1 · MCQ', date: '2026-11-23', w: 25, g: 79.7},
        {id: 'fin_a2', name: 'Assessment 2 · Oral exam', date: '2026-12-04', w: 25},
        {id: 'fin_f', name: 'Final · Written exam', date: '2027-01-12', w: 50}]},
      {id: 'ops', name: 'Designing Operations from Scratch', ects: 2, app: 'ops', items: [
        {id: 'ops_a1', name: 'Assessment 1 · MCQ', date: '2026-11-16', w: 25, g: 40},
        {id: 'ops_a2', name: 'Assessment 2 · Oral exam', date: '2026-11-27', w: 25},
        {id: 'ops_f', name: 'Final · Written exam', date: '2027-01-14', w: 50}]},
      {id: 'bdd', name: 'BDD I', ects: 4, app: null, items: [
        {id: 'bdd_3', name: 'BDD 3 · Mairie de Paris', date: '2026-10-02', w: 25, g: 93},
        {id: 'bdd_2', name: 'BDD 2 · Société Générale', date: '2026-10-30', w: 25, g: 90},
        {id: 'bdd_1', name: 'BDD 1', date: '2026-12-18', w: 25},
        {id: 'bdd_4', name: 'BDD 4', date: null, w: 25}]},
      {id: 'marketing', name: 'Marketing Fundamentals', ects: 2, app: 'marketing', items: [
        {id: 'mkt_a1', name: 'Assessment 1 · MCQ', date: '2026-10-19', w: 25, g: 50.7},
        {id: 'mkt_a2', name: 'Assessment 2 · Oral exam', date: '2026-12-07', w: 25},
        {id: 'mkt_f', name: 'Final · Written exam', date: '2027-01-13', w: 50}]},
    ]},
    {id: 'data', name: 'Data', courses: [
      {id: 'python', name: 'Programming in Python', ects: 3, app: 'python', items: [
        {id: 'py_a1', name: 'Assessment 1 · MCQ', date: '2026-11-16', w: 20, g: 69.3},
        {id: 'py_a2', name: 'Assessment 2 · Written exam', date: '2026-11-30', w: 30},
        {id: 'py_f', name: 'Final · Written exam', date: '2027-01-13', w: 50}]},
      {id: 'sheets', name: 'Introduction to Data with Spreadsheet', ects: 1, app: null, items: [
        {id: 'sh_a1', name: 'Assessment 1 · MCQ', date: '2026-09-28', w: 20, g: 50},
        {id: 'sh_f', name: 'Final · Written exam', date: '2026-10-19', w: 80, g: 42}]},
      {id: 'pandas', name: 'Pandas I', ects: 2, app: 'pandas', items: [
        {id: 'pd_a1', name: 'Assessment 1 · Written exam', date: '2026-12-14', w: 40},
        {id: 'pd_f', name: 'Final · Written exam', date: '2027-01-13', w: 60}]},
    ]},
    {id: 'humanities', name: 'Humanities', courses: [
      {id: 'career', name: 'Career Workshop I', ects: 1, app: 'career', items: [
        {id: 'car_f', name: 'Assessment(s) — details not entered yet', date: null, w: 100, unknown: true}]},
      {id: 'lang', name: 'Foreign Languages I', ects: 1, app: null, items: [
        {id: 'lang_f', name: 'Assessment(s) — details not entered yet', date: null, w: 100, unknown: true}]},
      {id: 'geopolitics', name: 'Geopolitics I', ects: 1, app: 'geopolitics', items: [
        {id: 'geo_f', name: 'Individual oral (7 min)', date: null, w: 100}]},
      {id: 'philosophy', name: 'Philosophy I — The Examined Life', ects: 1, app: 'philosophy', items: [
        {id: 'phi_f', name: 'Assessment(s) — details not entered yet', date: '2027-01-11', w: 100, unknown: true}]},
    ]},
    {id: 'maths', name: 'Mathematics', courses: [
      {id: 'linalg', name: 'Linear Algebra I', ects: 3, app: 'linalg', items: [
        {id: 'la_a1', name: 'Assessment 1 · Written exam', date: '2026-11-16', w: 15, g: 41},
        {id: 'la_a2', name: 'Assessment 2 · Written exam', date: '2026-11-30', w: 35},
        {id: 'la_f', name: 'Final · Written exam', date: '2027-01-12', w: 50}]},
      {id: 'foundations', name: 'Foundations', ects: 3, app: 'foundations', items: [
        {id: 'fd_bts', name: 'Back To School assessment · MCQ', date: '2026-09-09', w: 10, g: 100},
        {id: 'fd_a1', name: 'Assessment 1 · Written exam', date: '2026-09-28', w: 15, g: 41},
        {id: 'fd_a2', name: 'Assessment 2 · Written exam', date: '2026-10-19', w: 25, g: 48},
        {id: 'fd_f', name: 'Final · Written exam', date: '2027-01-11', w: 50}]},
      {id: 'descstats', name: 'Descriptive Statistics & Data Reasoning', ects: 2, app: 'descstats', items: [
        {id: 'ds_f', name: 'Assessment(s) — details not entered yet', date: '2027-01-11', w: 100, unknown: true}]},
    ]},
  ],
};
