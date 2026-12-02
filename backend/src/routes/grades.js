const express = require('express');
const { query, withTransaction } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { withScope, forbidden, WRITERS, buildScope } = require('../services/access');
const { currentAcademicYear, calendarFor } = require('../services/calendar');
const { loadAcademicData, classTable, mention, round2 } = require('../services/academics');

const router = express.Router();

// GET /api/grades/sheet?class_id=&period_type=monthly&month_number=1&subject_id=
// Supports all 10 months (1=November..10=August), semester1 exam, semester2 exam, bacii_prep.
// Homeroom Teachers & Dept Heads & Admin & Academic Director view all subjects of the class;
// Subject Teachers see/edit their assigned subjects (and homeroom classes in full).
router.get('/sheet', authenticate, withScope, async (req, res) => {
  try {
    const classId = Number(req.query.class_id);
    const periodType = req.query.period_type || 'monthly';
    const monthNumber = Number(req.query.month_number || (periodType === 'monthly' ? 1 : periodType === 'bacii_prep' ? 1 : 0));
    const subjectId = req.query.subject_id ? Number(req.query.subject_id) : null;
    const year = req.query.academic_year || currentAcademicYear();

    if (!classId) return res.status(400).json({ error: 'class_id is required' });

    const sc = req.scope;
    if (req.user.role !== 'student' && req.user.role !== 'parent' && !sc.anyAccess(classId)) {
      return forbidden(res);
    }

    const clsRes = await query(
      `SELECT c.*, tr.code AS dept_code, tr.name_kh AS dept_kh, tr.name_en AS dept_en,
              tc.name_kh AS homeroom_kh, tc.name_en AS homeroom_en
       FROM classes c
       JOIN tracks tr ON tr.id = c.track_id
       LEFT JOIN teachers tc ON tc.id = c.homeroom_teacher_id
       WHERE c.id = $1`,
      [classId]
    );
    if (!clsRes.rows.length) return res.status(404).json({ error: 'Class not found' });
    const cls = clsRes.rows[0];

    const [studentsRes, allSubjectsRes, scoresRes, assignRes] = await Promise.all([
      query(
        `SELECT id, student_code, name_kh, name_en, gender, grade_level
         FROM students WHERE class_id = $1 AND status = 'active'
         ORDER BY student_code ASC`,
        [classId]
      ),
      query('SELECT * FROM subjects ORDER BY sort_order ASC, id ASC'),
      query(
        `SELECT * FROM scores
         WHERE class_id = $1 AND academic_year = $2 AND period_type = $3 AND month_number = $4`,
        [classId, year, periodType, monthNumber]
      ),
      query(
        `SELECT ta.subject_id, t.id AS teacher_id, t.name_kh, t.name_en
         FROM teaching_assignments ta JOIN teachers t ON t.id = ta.teacher_id
         WHERE ta.class_id = $1 AND ta.academic_year = $2`,
        [classId, year]
      ),
    ]);

    const teacherBySub = new Map(assignRes.rows.map((a) => [a.subject_id, a]));

    // Offered subjects for this class's department (Grades 7-9 General, 10-12 Science, 10-12 Social)
    let subjects = allSubjectsRes.rows.filter((s) => (s.offered_departments || []).includes(cls.dept_code));
    if (subjectId) {
      subjects = subjects.filter((s) => s.id === subjectId);
    }
    // Subject teachers who are NOT homeroom/dept-head/admin only view their assigned subjects for cross-classes
    if (['teacher', 'department_head'].includes(req.user.role) && !sc.fullAccess(classId)) {
      subjects = subjects.filter((s) => sc.canViewSubject(classId, s.id));
    }

    const editableSubjectIds = subjects
      .filter((s) => sc.canEditScore(classId, s.id))
      .map((s) => s.id);

    const scoreLookup = new Map();
    scoresRes.rows.forEach((row) => scoreLookup.set(`${row.student_id}-${row.subject_id}`, row));

    const rows = studentsRes.rows.map((st) => {
      let total = 0;
      let count = 0;
      const subjectScores = {};

      subjects.forEach((sub) => {
        const row = scoreLookup.get(`${st.id}-${sub.id}`);
        const val = row ? Number(row.score) : null;
        subjectScores[sub.id] = val;
        if (val !== null) {
          total += val;
          count += 1;
        }
      });

      const avgPct = count > 0 ? round2(total / count) : 0;
      return {
        ...st,
        subject_scores: subjectScores,
        total_score: round2(total),
        subject_count: count,
        average_pct: avgPct,
        average_moeys: round2(avgPct / 2),
        mention: mention(avgPct) || { grade: '-', kh: '-', en: '-' },
      };
    });

    // Competition ranking
    const ranked = [...rows].sort((a, b) => b.average_pct - a.average_pct);
    ranked.forEach((r, idx) => {
      r.rank = idx > 0 && r.average_pct === ranked[idx - 1].average_pct ? ranked[idx - 1].rank : idx + 1;
    });

    res.json({
      academic_year: year,
      class_info: cls,
      class_id: classId,
      period_type: periodType,
      month_number: monthNumber,
      is_homeroom_view: sc.home.has(classId),
      read_only: sc.readOnly || editableSubjectIds.length === 0,
      editable_subject_ids: editableSubjectIds,
      subjects: subjects.map((s) => ({
        ...s,
        teacher_kh: teacherBySub.get(s.id)?.name_kh || '',
        teacher_en: teacherBySub.get(s.id)?.name_en || '',
        can_edit: editableSubjectIds.includes(s.id),
      })),
      rows,
    });
  } catch (err) {
    console.error('[Grades] sheet error:', err);
    res.status(500).json({ error: 'Failed to load grades sheet' });
  }
});

// POST /api/grades/save — bulk upsert scores (enforces Subject Teacher / Admin permissions)
router.post('/save', authenticate, authorize(...WRITERS), withScope, async (req, res) => {
  try {
    const {
      class_id,
      academic_year = currentAcademicYear(),
      period_type = 'monthly',
      month_number = 1,
      entries = [],
    } = req.body;
    if (!class_id || !Array.isArray(entries)) {
      return res.status(400).json({ error: 'class_id and entries are required' });
    }

    const cid = Number(class_id);
    const sc = req.scope;

    // Verify every edited subject is allowed for this user
    for (const e of entries) {
      if (e.score === '' || e.score === null || e.score === undefined) continue;
      if (!sc.canEditScore(cid, Number(e.subject_id))) {
        return forbidden(res);
      }
    }

    const subjectsRes = await query('SELECT id, max_score FROM subjects');
    const maxMap = new Map(subjectsRes.rows.map((s) => [s.id, Number(s.max_score || 100)]));

    let saved = 0;
    await withTransaction(async (tx) => {
      for (const e of entries) {
        if (e.score === '' || e.score === null || e.score === undefined) continue;
        const maxScore = maxMap.get(Number(e.subject_id)) || 100;
        const clamped = Math.min(maxScore, Math.max(0, Number(e.score)));
        await tx.query(
          `INSERT INTO scores (student_id, subject_id, class_id, academic_year, period_type, month_number, score, max_score, entered_by, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NOW())
           ON CONFLICT (student_id, subject_id, academic_year, period_type, month_number)
           DO UPDATE SET score = EXCLUDED.score, entered_by = EXCLUDED.entered_by, updated_at = NOW()`,
          [Number(e.student_id), Number(e.subject_id), cid, academic_year, period_type, Number(month_number), clamped, maxScore, req.user.id]
        );
        saved++;
      }
    });

    res.json({ ok: true, saved });
  } catch (err) {
    console.error('[Grades] save error:', err);
    res.status(500).json({ error: 'Failed to save scores' });
  }
});

// GET /api/grades/report-card/:studentId — complete Individual Academic Report Card (10 months + Sem 1 & Sem 2 + Yearly + Rank)
router.get('/report-card/:studentId', authenticate, async (req, res) => {
  try {
    const studentId = Number(req.params.studentId);
    const year = req.query.academic_year || currentAcademicYear();
    const stRes = await query(
      `SELECT s.*, c.name AS class_name, c.academic_year, c.shift, c.section,
              t.code AS dept_code, t.name_kh AS track_name_kh, t.name_en AS track_name_en,
              tc.name_kh AS homeroom_kh, tc.name_en AS homeroom_en
       FROM students s
       LEFT JOIN classes c ON c.id = s.class_id
       LEFT JOIN tracks t ON t.id = s.track_id
       LEFT JOIN teachers tc ON tc.id = c.homeroom_teacher_id
       WHERE s.id = $1`,
      [studentId]
    );
    if (!stRes.rows.length) return res.status(404).json({ error: 'Student not found' });
    const student = stRes.rows[0];

    // Students see only their own report; parents only their children's; staff by class scope
    if (req.user.role === 'student' && student.user_id !== req.user.id) return forbidden(res);
    if (req.user.role === 'parent') {
      const link = await query(
        `SELECT 1 FROM parent_students ps JOIN parents p ON p.id = ps.parent_id WHERE p.user_id = $1 AND ps.student_id = $2`,
        [req.user.id, studentId]
      );
      if (!link.rows.length) return forbidden(res);
    }
    if (!['student', 'parent'].includes(req.user.role)) {
      const sc = await buildScope(req.user);
      if (!sc.fullAccess(student.class_id)) return forbidden(res);
    }
    const [data, attRes] = await Promise.all([
      loadAcademicData(year, [student.class_id]),
      query(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'present')::int AS present,
           COUNT(*) FILTER (WHERE status = 'absent')::int AS absent,
           COUNT(*) FILTER (WHERE status = 'late')::int AS late,
           COUNT(*) FILTER (WHERE status = 'permission')::int AS permission
         FROM attendance WHERE student_id = $1`,
        [studentId]
      ),
    ]);

    const cls = data.classMap.get(student.class_id);
    const per = data.recs.get(studentId) || new Map();

    const subjects = (cls?.subjects || []).map((sub) => {
      const rec = per.get(sub.id) || { monthly: {}, exam1: null, exam2: null };
      const months = {};
      const m1Vals = [];
      const m2Vals = [];
      for (let m = 1; m <= 10; m++) {
        const v = rec.monthly[m] !== undefined ? round2(rec.monthly[m]) : null;
        months[m] = v;
        if (v !== null) (m <= 5 ? m1Vals : m2Vals).push(v);
      }
      const sem1MonthlyAvg = m1Vals.length ? round2(m1Vals.reduce((a, b) => a + b, 0) / m1Vals.length) : null;
      const sem2MonthlyAvg = m2Vals.length ? round2(m2Vals.reduce((a, b) => a + b, 0) / m2Vals.length) : null;
      const exam1 = rec.exam1 !== null ? round2(rec.exam1) : null;
      const exam2 = rec.exam2 !== null ? round2(rec.exam2) : null;
      const sem1Avg = exam1 !== null ? (sem1MonthlyAvg !== null ? round2((sem1MonthlyAvg + exam1) / 2) : exam1) : sem1MonthlyAvg;
      const sem2Avg = exam2 !== null ? (sem2MonthlyAvg !== null ? round2((sem2MonthlyAvg + exam2) / 2) : exam2) : sem2MonthlyAvg;
      const yearlyAvg = sem1Avg !== null && sem2Avg !== null ? round2((sem1Avg + sem2Avg) / 2) : sem1Avg;

      return {
        subject_id: sub.id,
        code: sub.code,
        name_kh: sub.name_kh,
        name_en: sub.name_en,
        max_score: Number(sub.max_score || 100),
        months,
        month1: months[1],
        month2: months[2],
        monthly_avg: sem1MonthlyAvg,
        exam1,
        semester1: sem1Avg,
        exam2,
        semester2: sem2Avg,
        yearly_avg: yearlyAvg,
      };
    });

    const novTable = classTable(data, student.class_id, 'month-1');
    const sem1Table = classTable(data, student.class_id, 'sem-1');
    const sem2Table = classTable(data, student.class_id, 'sem-2');
    const yearTable = classTable(data, student.class_id, 'year');

    const pickRow = (tbl) => tbl?.rows.find((r) => r.student_id === studentId) || null;
    const primaryRow = pickRow(yearTable)?.average !== null
      ? pickRow(yearTable)
      : pickRow(sem1Table)?.average !== null
      ? pickRow(sem1Table)
      : pickRow(novTable);

    const overallPct = primaryRow?.average ?? 0;
    res.json({
      academic_year: year,
      calendar: calendarFor(year),
      student,
      subjects,
      periods: {
        november: pickRow(novTable),
        semester1: pickRow(sem1Table),
        semester2: pickRow(sem2Table),
        yearly: pickRow(yearTable),
      },
      summary: {
        total_score: primaryRow?.total ?? 0,
        total_max: subjects.length * 100,
        average_pct: overallPct,
        average_moeys: round2(overallPct / 2),
        rank: primaryRow?.rank ?? 1,
        class_size: cls?.students.length || 5,
        mention: mention(overallPct) || { grade: '-', kh: '-', en: '-' },
      },
      attendance: attRes.rows[0] || { present: 0, absent: 0, late: 0, permission: 0 },
    });
  } catch (err) {
    console.error('[Grades] report-card error:', err);
    res.status(500).json({ error: 'Failed to generate report card' });
  }
});

// GET /api/grades/bacii-prep — Grade 12 national exam preparation tracking (Classes 12A-12E)
router.get('/bacii-prep', authenticate, async (req, res) => {
  try {
    const year = req.query.academic_year || currentAcademicYear();
    const result = await query(
      `SELECT st.id, st.student_code, st.name_kh, st.name_en, c.name AS class_name,
              t.code AS dept_code, t.name_kh AS track_kh, t.name_en AS track_en,
              COALESCE(SUM(sc.score), 0)::float AS total_score,
              COALESCE(SUM(sc.max_score), 1000)::float AS total_max,
              ROUND(COALESCE(AVG((sc.score / NULLIF(sc.max_score, 0)) * 100), 0), 1)::float AS readiness_pct
       FROM students st
       LEFT JOIN classes c ON c.id = st.class_id
       LEFT JOIN tracks t ON t.id = st.track_id
       LEFT JOIN scores sc ON sc.student_id = st.id AND sc.period_type = 'bacii_prep' AND sc.academic_year = $1
       WHERE st.grade_level = 12 AND st.status = 'active'
       GROUP BY st.id, st.student_code, st.name_kh, st.name_en, c.name, t.code, t.name_kh, t.name_en
       ORDER BY readiness_pct DESC`,
      [year]
    );

    const students = result.rows.map((r, idx) => ({
      ...r,
      rank: idx + 1,
      predicted_grade: mention(r.readiness_pct) || { grade: 'F', kh: 'ខ្សោយ', en: 'Needs Improvement' },
      on_track: r.readiness_pct >= 50,
    }));

    const passingCount = students.filter((s) => s.on_track).length;
    res.json({
      academic_year: year,
      total_grade12: students.length,
      predicted_pass_count: passingCount,
      predicted_pass_rate: students.length ? Math.round((passingCount / students.length) * 100) : 0,
      students,
    });
  } catch (err) {
    console.error('[Grades] bacii-prep error:', err);
    res.status(500).json({ error: 'Failed to load Grade 12 BacII prep data' });
  }
});

module.exports = router;
