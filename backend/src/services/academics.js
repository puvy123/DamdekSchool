const { query } = require('../db');
const { parsePeriod } = require('./calendar');

const PASS_MARK = 50;

function mention(avg) {
  if (avg === null || avg === undefined) return null;
  if (avg >= 90) return { grade: 'A', kh: 'ល្អប្រសើរ', en: 'Excellent' };
  if (avg >= 80) return { grade: 'B', kh: 'ល្អណាស់', en: 'Very Good' };
  if (avg >= 70) return { grade: 'C', kh: 'ល្អ', en: 'Good' };
  if (avg >= 60) return { grade: 'D', kh: 'ល្អបង្គួរ', en: 'Fairly Good' };
  if (avg >= 50) return { grade: 'E', kh: 'មធ្យម', en: 'Average' };
  return { grade: 'F', kh: 'ខ្សោយ', en: 'Needs Improvement' };
}

const round2 = (n) => Math.round(n * 100) / 100;
const mean = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);

/** Competition ranking (ties share a rank). Rows without an average are not ranked. */
function rankRows(rows, key = 'average', rankKey = 'rank') {
  const ranked = rows.filter((r) => r[key] !== null && r[key] !== undefined)
    .sort((a, b) => b[key] - a[key]);
  ranked.forEach((r, i) => {
    r[rankKey] = i > 0 && r[key] === ranked[i - 1][key] ? ranked[i - 1][rankKey] : i + 1;
  });
  rows.forEach((r) => { if (r[rankKey] === undefined) r[rankKey] = null; });
  return rows;
}

/**
 * Loads everything needed to compute academic results for a set of classes.
 * Monthly scores = monthly assessment; semester1/semester2 rows = semester exam scores.
 */
async function loadAcademicData(year, classIds = null) {
  const classRows = (await query(
    `SELECT c.*, t.code AS dept_code, t.name_kh AS dept_kh, t.name_en AS dept_en,
            tc.name_kh AS homeroom_kh, tc.name_en AS homeroom_en
     FROM classes c
     JOIN tracks t ON t.id = c.track_id
     LEFT JOIN teachers tc ON tc.id = c.homeroom_teacher_id
     ORDER BY c.grade_level, c.name`
  )).rows;
  const classes = classIds ? classRows.filter((c) => classIds.includes(c.id)) : classRows;
  const ids = classes.map((c) => c.id);

  const subjects = (await query('SELECT * FROM subjects ORDER BY sort_order, id')).rows;
  const students = ids.length
    ? (await query(
        `SELECT id, student_code, name_kh, name_en, gender, class_id, grade_level
         FROM students WHERE status = 'active' AND class_id = ANY($1::int[])
         ORDER BY student_code`,
        [ids]
      )).rows
    : [];
  const sids = students.map((s) => s.id);
  const scoreRows = sids.length
    ? (await query(
        `SELECT student_id, subject_id, period_type, month_number, score
         FROM scores
         WHERE academic_year = $1 AND student_id = ANY($2::int[])
           AND period_type IN ('monthly','semester1','semester2')`,
        [year, sids]
      )).rows
    : [];
  const assignments = ids.length
    ? (await query(
        `SELECT ta.class_id, ta.subject_id, ta.teacher_id, t.name_kh, t.name_en, t.teacher_code
         FROM teaching_assignments ta JOIN teachers t ON t.id = ta.teacher_id
         WHERE ta.class_id = ANY($1::int[]) AND ta.academic_year = $2`,
        [ids, year]
      )).rows
    : [];

  const classMap = new Map();
  classes.forEach((c) => {
    classMap.set(c.id, {
      ...c,
      subjects: subjects.filter((s) => (s.offered_departments || []).includes(c.dept_code)),
      students: [],
    });
  });
  students.forEach((s) => classMap.get(s.class_id)?.students.push(s));

  // recs: studentId -> subjectId -> {monthly:{n:score}, exam1, exam2}
  const recs = new Map();
  scoreRows.forEach((r) => {
    if (!recs.has(r.student_id)) recs.set(r.student_id, new Map());
    const m = recs.get(r.student_id);
    if (!m.has(r.subject_id)) m.set(r.subject_id, { monthly: {}, exam1: null, exam2: null });
    const rec = m.get(r.subject_id);
    const val = Number(r.score);
    if (r.period_type === 'monthly') rec.monthly[r.month_number] = val;
    else if (r.period_type === 'semester1') rec.exam1 = val;
    else if (r.period_type === 'semester2') rec.exam2 = val;
  });

  const teacherByClassSubject = new Map();
  assignments.forEach((a) => teacherByClassSubject.set(`${a.class_id}-${a.subject_id}`, a));

  return { year, classes: [...classMap.values()], classMap, subjects, recs, teacherByClassSubject };
}

function monthsAvg(rec, from, to) {
  const vals = [];
  for (let m = from; m <= to; m++) if (rec.monthly[m] !== undefined) vals.push(rec.monthly[m]);
  return mean(vals);
}

/** Score of one subject for one period (month-N | exam-N | sem-N | year). */
function subjectValue(rec, period) {
  if (!rec) return null;
  switch (period.type) {
    case 'month':
      return rec.monthly[period.n] !== undefined ? rec.monthly[period.n] : null;
    case 'exam':
      return period.n === 1 ? rec.exam1 : rec.exam2;
    case 'sem': {
      const exam = period.n === 1 ? rec.exam1 : rec.exam2;
      if (exam === null) return null;
      const m = period.n === 1 ? monthsAvg(rec, 1, 5) : monthsAvg(rec, 6, 10);
      return m === null ? exam : (m + exam) / 2;
    }
    case 'year': {
      const s1 = subjectValue(rec, { type: 'sem', n: 1 });
      const s2 = subjectValue(rec, { type: 'sem', n: 2 });
      return s1 !== null && s2 !== null ? (s1 + s2) / 2 : null;
    }
    default:
      return null;
  }
}

function studentSummary(data, cls, studentId, period, subjectFilter = null) {
  const per = data.recs.get(studentId);
  const scores = {};
  let total = 0;
  let count = 0;
  let expected = 0;
  cls.subjects.forEach((sub) => {
    if (subjectFilter && !subjectFilter(sub.id)) return;
    expected++;
    const v = subjectValue(per ? per.get(sub.id) : null, period);
    scores[sub.id] = v === null ? null : round2(v);
    if (v !== null) { total += v; count++; }
  });
  const average = count ? round2(total / count) : null;
  return {
    scores, total: round2(total), count, expected, missing: expected - count,
    average, mention: mention(average),
  };
}

/** Per-class result table: every student's scores, total, average, rank, mention. */
function classTable(data, classId, periodKey, subjectFilter = null) {
  const period = typeof periodKey === 'string' ? parsePeriod(periodKey) : periodKey;
  const cls = data.classMap.get(classId);
  if (!cls) return null;
  const subjects = subjectFilter ? cls.subjects.filter((s) => subjectFilter(s.id)) : cls.subjects;
  const rows = cls.students.map((st) => ({
    student_id: st.id,
    student_code: st.student_code,
    name_kh: st.name_kh,
    name_en: st.name_en,
    gender: st.gender,
    class_id: cls.id,
    class_name: cls.name,
    ...studentSummary(data, cls, st.id, period, subjectFilter),
  }));
  rankRows(rows);
  const scored = rows.filter((r) => r.average !== null);
  const stats = {
    class_id: cls.id,
    class_name: cls.name,
    grade_level: cls.grade_level,
    dept_code: cls.dept_code,
    dept_kh: cls.dept_kh,
    dept_en: cls.dept_en,
    homeroom_kh: cls.homeroom_kh,
    homeroom_en: cls.homeroom_en,
    students: rows.length,
    scored: scored.length,
    average: scored.length ? round2(mean(scored.map((r) => r.average))) : null,
    pass_count: scored.filter((r) => r.average >= PASS_MARK).length,
    pass_rate: scored.length ? round2((scored.filter((r) => r.average >= PASS_MARK).length / scored.length) * 100) : null,
    top: scored.length ? [...scored].sort((a, b) => b.average - a.average)[0] : null,
    lowest: scored.length ? [...scored].sort((a, b) => a.average - b.average)[0] : null,
  };
  return { cls, period, subjects, rows, stats };
}

/** Subject performance for many classes: per subject (school-wide) and per class x subject. */
function subjectStats(data, classIds, periodKey, canView = () => true) {
  const period = parsePeriod(periodKey);
  const bySubject = new Map();
  const byClassSubject = [];

  classIds.forEach((cid) => {
    const cls = data.classMap.get(cid);
    if (!cls) return;
    cls.subjects.forEach((sub) => {
      if (!canView(cid, sub.id)) return;
      const vals = [];
      cls.students.forEach((st) => {
        const v = subjectValue(data.recs.get(st.id)?.get(sub.id), period);
        if (v !== null) vals.push(v);
      });
      const teacher = data.teacherByClassSubject.get(`${cid}-${sub.id}`);
      const stat = makeStat(vals);
      byClassSubject.push({
        class_id: cid, class_name: cls.name, subject_id: sub.id,
        subject_kh: sub.name_kh, subject_en: sub.name_en,
        teacher_kh: teacher?.name_kh || '-', teacher_en: teacher?.name_en || '-',
        students: cls.students.length, ...stat,
      });
      if (!bySubject.has(sub.id)) bySubject.set(sub.id, { sub, vals: [] });
      bySubject.get(sub.id).vals.push(...vals);
    });
  });

  const subjectRows = [...bySubject.values()].map(({ sub, vals }) => ({
    subject_id: sub.id, subject_kh: sub.name_kh, subject_en: sub.name_en, ...makeStat(vals),
  }));
  return { bySubject: subjectRows, byClassSubject };
}

function makeStat(vals) {
  if (!vals.length) return { scored: 0, average: null, highest: null, lowest: null, pass_rate: null };
  return {
    scored: vals.length,
    average: round2(mean(vals)),
    highest: round2(Math.max(...vals)),
    lowest: round2(Math.min(...vals)),
    pass_rate: round2((vals.filter((v) => v >= PASS_MARK).length / vals.length) * 100),
  };
}

module.exports = {
  PASS_MARK, mention, round2, mean, rankRows, loadAcademicData, subjectValue,
  studentSummary, classTable, subjectStats, makeStat,
};
