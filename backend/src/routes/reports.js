const express = require('express');
const { query } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { withScope, forbidden, STAFF } = require('../services/access');
const { currentAcademicYear, calendarFor, parsePeriod, periodLabel } = require('../services/calendar');
const {
  PASS_MARK, loadAcademicData, classTable, subjectStats, mention, round2, mean, rankRows,
} = require('../services/academics');

const router = express.Router();

function filterClassIdsByQuery(allClasses, scope, q, full = false) {
  let list = allClasses;
  if (!scope.all) {
    const allowed = new Set((full ? scope.fullClassIds() : scope.anyClassIds()) || []);
    list = list.filter((c) => allowed.has(c.id));
  }
  if (q.class_id) list = list.filter((c) => c.id === Number(q.class_id));
  if (q.grade_level) list = list.filter((c) => c.grade_level === Number(q.grade_level));
  if (q.dept_code) list = list.filter((c) => c.dept_code === String(q.dept_code).toUpperCase());
  return list.map((c) => c.id);
}

// ---------------------------------------------------------------------------
// 1. OVERALL SCHOOL ACADEMIC PERFORMANCE REPORT (Report #10)
// GET /api/reports/overview?period=month-1
// ---------------------------------------------------------------------------
router.get('/overview', authenticate, authorize(...STAFF), withScope, async (req, res) => {
  try {
    const year = req.query.academic_year || currentAcademicYear();
    const periodKey = req.query.period || 'month-1'; // default: November
    const data = await loadAcademicData(year);
    const classIds = filterClassIdsByQuery(data.classes, req.scope, req.query, true);

    const classSummaries = [];
    const allStudentRows = [];

    classIds.forEach((cid) => {
      const tbl = classTable(data, cid, periodKey);
      if (!tbl) return;
      classSummaries.push(tbl.stats);
      tbl.rows.forEach((r) => {
        if (r.average !== null) {
          allStudentRows.push({
            ...r,
            grade_level: tbl.cls.grade_level,
            dept_code: tbl.cls.dept_code,
            dept_kh: tbl.cls.dept_kh,
            dept_en: tbl.cls.dept_en,
          });
        }
      });
    });

    // By Grade (7..12)
    const byGrade = [7, 8, 9, 10, 11, 12].map((g) => {
      const gStudents = allStudentRows.filter((r) => r.grade_level === g);
      const gClasses = classSummaries.filter((c) => c.grade_level === g);
      const avg = gStudents.length ? round2(mean(gStudents.map((s) => s.average))) : null;
      const passCount = gStudents.filter((s) => s.average >= PASS_MARK).length;
      return {
        grade_level: g,
        class_count: gClasses.length,
        students: gStudents.length,
        average: avg,
        pass_count: passCount,
        pass_rate: gStudents.length ? round2((passCount / gStudents.length) * 100) : null,
      };
    }).filter((g) => g.class_count > 0);

    // By Department (GENERAL, SCIENCE, SOCIAL)
    const byDepartment = ['GENERAL', 'SCIENCE', 'SOCIAL'].map((code) => {
      const dStudents = allStudentRows.filter((r) => r.dept_code === code);
      const dClasses = classSummaries.filter((c) => c.dept_code === code);
      const first = dClasses[0];
      const avg = dStudents.length ? round2(mean(dStudents.map((s) => s.average))) : null;
      const passCount = dStudents.filter((s) => s.average >= PASS_MARK).length;
      return {
        dept_code: code,
        dept_kh: first?.dept_kh || code,
        dept_en: first?.dept_en || code,
        class_count: dClasses.length,
        students: dStudents.length,
        average: avg,
        pass_count: passCount,
        pass_rate: dStudents.length ? round2((passCount / dStudents.length) * 100) : null,
      };
    }).filter((d) => d.class_count > 0);

    const schoolAvg = allStudentRows.length ? round2(mean(allStudentRows.map((s) => s.average))) : null;
    const totalPass = allStudentRows.filter((s) => s.average >= PASS_MARK).length;
    const topStudents = [...allStudentRows].sort((a, b) => b.average - a.average).slice(0, 15);
    const rankedClasses = [...classSummaries].sort((a, b) => (b.average || 0) - (a.average || 0));

    res.json({
      academic_year: year,
      period: parsePeriod(periodKey),
      period_label: periodLabel(periodKey, year),
      calendar: calendarFor(year),
      summary: {
        total_classes: classSummaries.length,
        total_students: allStudentRows.length,
        school_average: schoolAvg,
        pass_count: totalPass,
        fail_count: allStudentRows.length - totalPass,
        pass_rate: allStudentRows.length ? round2((totalPass / allStudentRows.length) * 100) : null,
        mention: mention(schoolAvg),
      },
      by_grade: byGrade,
      by_department: byDepartment,
      classes: rankedClasses,
      top_students: topStudents,
    });
  } catch (err) {
    console.error('[Reports] overview error:', err);
    res.status(500).json({ error: 'Failed to generate school performance report' });
  }
});

// ---------------------------------------------------------------------------
// 2. MONTHLY ACADEMIC PERFORMANCE REPORT (Report #2 — highlights November / Month 1)
// GET /api/reports/monthly?month=1&class_id=&grade_level=&dept_code=
// ---------------------------------------------------------------------------
router.get('/monthly', authenticate, authorize(...STAFF), withScope, async (req, res) => {
  try {
    const year = req.query.academic_year || currentAcademicYear();
    const month = Math.min(10, Math.max(1, Number(req.query.month || 1))); // 1 = November
    const periodKey = `month-${month}`;
    const data = await loadAcademicData(year);
    const classIds = filterClassIdsByQuery(data.classes, req.scope, req.query, true);
    const cal = calendarFor(year);
    const monthMeta = cal.months[month - 1];

    const classes = [];
    const students = [];
    classIds.forEach((cid) => {
      const tbl = classTable(data, cid, periodKey);
      if (!tbl) return;
      classes.push(tbl.stats);
      tbl.rows.forEach((r) => students.push({ ...r, grade_level: tbl.cls.grade_level, dept_code: tbl.cls.dept_code }));
    });

    const scored = students.filter((s) => s.average !== null);
    const overallAvg = scored.length ? round2(mean(scored.map((s) => s.average))) : null;
    const passCount = scored.filter((s) => s.average >= PASS_MARK).length;

    res.json({
      academic_year: year,
      month_index: month,
      month: monthMeta,
      is_november_report: month === 1,
      period_label: periodLabel(periodKey, year),
      summary: {
        classes_count: classes.length,
        students_count: students.length,
        scored_count: scored.length,
        average: overallAvg,
        pass_count: passCount,
        pass_rate: scored.length ? round2((passCount / scored.length) * 100) : null,
      },
      classes,
      students: [...students].sort((a, b) => (b.average || 0) - (a.average || 0)),
    });
  } catch (err) {
    console.error('[Reports] monthly error:', err);
    res.status(500).json({ error: 'Failed to generate monthly report' });
  }
});

// ---------------------------------------------------------------------------
// 3 & 4. SEMESTER 1 & SEMESTER 2 EXAMINATION RESULTS (Reports #3 & #4)
// GET /api/reports/semester?semester=1|2&class_id=&grade_level=&dept_code=
// ---------------------------------------------------------------------------
router.get('/semester', authenticate, authorize(...STAFF), withScope, async (req, res) => {
  try {
    const year = req.query.academic_year || currentAcademicYear();
    const sem = Number(req.query.semester) === 2 ? 2 : 1;
    const data = await loadAcademicData(year);
    const classIds = filterClassIdsByQuery(data.classes, req.scope, req.query, true);
    const cal = calendarFor(year);
    const examWindow = cal.exams.find((e) => e.semester === sem);

    const classes = [];
    const students = [];

    classIds.forEach((cid) => {
      const examTbl = classTable(data, cid, `exam-${sem}`);
      const semTbl = classTable(data, cid, `sem-${sem}`);
      if (!examTbl || !semTbl) return;

      const semMap = new Map(semTbl.rows.map((r) => [r.student_id, r]));
      classes.push({
        ...semTbl.stats,
        exam_average: examTbl.stats.average,
        semester_average: semTbl.stats.average,
      });

      examTbl.rows.forEach((er) => {
        const sr = semMap.get(er.student_id);
        students.push({
          student_id: er.student_id,
          student_code: er.student_code,
          name_kh: er.name_kh,
          name_en: er.name_en,
          gender: er.gender,
          class_id: er.class_id,
          class_name: er.class_name,
          grade_level: examTbl.cls.grade_level,
          dept_code: examTbl.cls.dept_code,
          exam_total: er.total,
          exam_average: er.average,
          semester_average: sr?.average ?? er.average,
          class_rank: sr?.rank ?? er.rank,
          mention: sr?.mention ?? er.mention,
          passed: (sr?.average ?? er.average ?? 0) >= PASS_MARK,
        });
      });
    });

    const scored = students.filter((s) => s.semester_average !== null);
    const passCount = scored.filter((s) => s.passed).length;

    res.json({
      academic_year: year,
      semester: sem,
      exam_window: examWindow,
      months_covered: sem === 1 ? cal.months.slice(0, 5) : cal.months.slice(5, 10),
      summary: {
        classes_count: classes.length,
        students_count: students.length,
        exam_average: scored.length ? round2(mean(scored.map((s) => s.exam_average || 0))) : null,
        semester_average: scored.length ? round2(mean(scored.map((s) => s.semester_average || 0))) : null,
        pass_count: passCount,
        pass_rate: scored.length ? round2((passCount / scored.length) * 100) : null,
      },
      classes,
      students: [...students].sort((a, b) => (b.semester_average || 0) - (a.semester_average || 0)),
    });
  } catch (err) {
    console.error('[Reports] semester error:', err);
    res.status(500).json({ error: 'Failed to generate semester exam report' });
  }
});

// ---------------------------------------------------------------------------
// 5. CLASS RANKING REPORT (Report #5)
// GET /api/reports/class-ranking?class_id=&period=month-1
// ---------------------------------------------------------------------------
router.get('/class-ranking', authenticate, authorize(...STAFF), withScope, async (req, res) => {
  try {
    const year = req.query.academic_year || currentAcademicYear();
    const periodKey = req.query.period || 'month-1';
    const data = await loadAcademicData(year);

    let classId = req.query.class_id ? Number(req.query.class_id) : null;
    if (!classId) {
      const allowed = filterClassIdsByQuery(data.classes, req.scope, {}, true);
      classId = allowed[0] || data.classes[0]?.id;
    }
    if (!classId) return res.status(404).json({ error: 'No class available' });
    if (!req.scope.fullAccess(classId)) {
      return forbidden(res);
    }

    const tbl = classTable(data, classId, periodKey);
    const ranked = [...tbl.rows].sort((a, b) => (a.rank || 999) - (b.rank || 999));

    res.json({
      academic_year: year,
      period: tbl.period,
      period_label: periodLabel(periodKey, year),
      class_info: tbl.stats,
      subjects: tbl.subjects,
      rankings: ranked,
    });
  } catch (err) {
    console.error('[Reports] class-ranking error:', err);
    res.status(500).json({ error: 'Failed to generate class ranking report' });
  }
});

// ---------------------------------------------------------------------------
// 6. SUBJECT PERFORMANCE REPORT (Report #6 — all 14 subjects)
// GET /api/reports/subject-performance?period=month-1&grade_level=&dept_code=
// ---------------------------------------------------------------------------
router.get('/subject-performance', authenticate, authorize(...STAFF), withScope, async (req, res) => {
  try {
    const year = req.query.academic_year || currentAcademicYear();
    const periodKey = req.query.period || 'month-1';
    const data = await loadAcademicData(year);
    const classIds = filterClassIdsByQuery(data.classes, req.scope, req.query);

    const stats = subjectStats(data, classIds, periodKey, (cid, sid) => req.scope.canViewSubject(cid, sid));
    stats.bySubject.sort((a, b) => (b.average || 0) - (a.average || 0));

    res.json({
      academic_year: year,
      period: parsePeriod(periodKey),
      period_label: periodLabel(periodKey, year),
      by_subject: stats.bySubject,
      by_class_subject: stats.byClassSubject,
    });
  } catch (err) {
    console.error('[Reports] subject-performance error:', err);
    res.status(500).json({ error: 'Failed to generate subject performance report' });
  }
});

// ---------------------------------------------------------------------------
// 7. STUDENT ATTENDANCE AND ABSENCE REPORT (Report #7)
// GET /api/reports/attendance?class_id=&grade_level=&dept_code=&month=
// ---------------------------------------------------------------------------
router.get('/attendance', authenticate, authorize(...STAFF), withScope, async (req, res) => {
  try {
    const { class_id, grade_level, dept_code, month } = req.query;
    const conditions = ["s.status = 'active'"];
    const params = [];

    if (!req.scope.all) {
      const ids = req.scope.anyClassIds() || [];
      params.push(ids.length ? ids : [-1]);
      conditions.push(`s.class_id = ANY($${params.length}::int[])`);
    }
    if (class_id) { params.push(Number(class_id)); conditions.push(`s.class_id = $${params.length}`); }
    if (grade_level) { params.push(Number(grade_level)); conditions.push(`c.grade_level = $${params.length}`); }
    if (dept_code) { params.push(String(dept_code).toUpperCase()); conditions.push(`tr.code = $${params.length}`); }

    let monthJoin = '';
    if (month) {
      params.push(month);
      monthJoin = `AND TO_CHAR(a.attendance_date, 'YYYY-MM') = $${params.length}`;
    }

    const studentsRes = await query(
      `SELECT s.id AS student_id, s.student_code, s.name_kh, s.name_en, s.gender,
              c.id AS class_id, c.name AS class_name, c.grade_level, tr.code AS dept_code,
              COUNT(*) FILTER (WHERE a.status = 'present')::int AS present,
              COUNT(*) FILTER (WHERE a.status = 'absent')::int AS absent,
              COUNT(*) FILTER (WHERE a.status = 'late')::int AS late,
              COUNT(*) FILTER (WHERE a.status = 'permission')::int AS permission,
              COUNT(a.id)::int AS total_records
       FROM students s
       JOIN classes c ON c.id = s.class_id
       JOIN tracks tr ON tr.id = c.track_id
       LEFT JOIN attendance a ON a.student_id = s.id ${monthJoin}
       WHERE ${conditions.join(' AND ')}
       GROUP BY s.id, s.student_code, s.name_kh, s.name_en, s.gender, c.id, c.name, c.grade_level, tr.code
       ORDER BY absent DESC, late DESC, c.grade_level, c.name, s.student_code`,
      params
    );

    // Aggregate by class
    const byClassMap = new Map();
    const totals = { present: 0, absent: 0, late: 0, permission: 0, total: 0 };

    studentsRes.rows.forEach((r) => {
      totals.present += r.present;
      totals.absent += r.absent;
      totals.late += r.late;
      totals.permission += r.permission;
      totals.total += r.total_records;

      if (!byClassMap.has(r.class_id)) {
        byClassMap.set(r.class_id, {
          class_id: r.class_id, class_name: r.class_name, grade_level: r.grade_level, dept_code: r.dept_code,
          present: 0, absent: 0, late: 0, permission: 0, total: 0,
        });
      }
      const g = byClassMap.get(r.class_id);
      g.present += r.present;
      g.absent += r.absent;
      g.late += r.late;
      g.permission += r.permission;
      g.total += r.total_records;
    });

    const byClass = [...byClassMap.values()].map((g) => ({
      ...g,
      attendance_rate: g.total ? round2(((g.present + g.late) / g.total) * 100) : 100,
    }));

    res.json({
      month: month || 'all',
      summary: {
        ...totals,
        attendance_rate: totals.total ? round2(((totals.present + totals.late) / totals.total) * 100) : 100,
      },
      by_class: byClass,
      students: studentsRes.rows,
    });
  } catch (err) {
    console.error('[Reports] attendance error:', err);
    res.status(500).json({ error: 'Failed to generate attendance report' });
  }
});

// ---------------------------------------------------------------------------
// 8. HOMEROOM TEACHER SUMMARY REPORT (Report #8)
// Complete review of all subject scores + totals + averages + ranks + attendance for a homeroom class
// GET /api/reports/homeroom?class_id=&period=month-1
// ---------------------------------------------------------------------------
router.get('/homeroom', authenticate, authorize(...STAFF), withScope, async (req, res) => {
  try {
    const year = req.query.academic_year || currentAcademicYear();
    const periodKey = req.query.period || 'month-1';
    const data = await loadAcademicData(year);

    let classId = req.query.class_id ? Number(req.query.class_id) : null;
    if (!classId) {
      if (req.scope.home.size > 0) classId = [...req.scope.home][0];
      else {
        const full = req.scope.fullClassIds();
        classId = full ? full[0] : data.classes[0]?.id;
      }
    }
    if (!classId) return res.status(404).json({ error: 'No homeroom class found' });
    if (!req.scope.fullAccess(classId)) return forbidden(res);

    const tbl = classTable(data, classId, periodKey);
    if (!tbl) return res.status(404).json({ error: 'Class not found' });

    const attRes = await query(
      `SELECT student_id,
              COUNT(*) FILTER (WHERE status = 'present')::int AS present,
              COUNT(*) FILTER (WHERE status = 'absent')::int AS absent,
              COUNT(*) FILTER (WHERE status = 'late')::int AS late,
              COUNT(*) FILTER (WHERE status = 'permission')::int AS permission
       FROM attendance WHERE class_id = $1 GROUP BY student_id`,
      [classId]
    );
    const attMap = new Map(attRes.rows.map((a) => [a.student_id, a]));

    // Subject submission progress & assigned teacher per subject
    const subjectProgress = tbl.subjects.map((sub) => {
      const teacher = data.teacherByClassSubject.get(`${classId}-${sub.id}`);
      const entered = tbl.rows.filter((r) => r.scores[sub.id] !== null).length;
      return {
        subject_id: sub.id,
        code: sub.code,
        name_kh: sub.name_kh,
        name_en: sub.name_en,
        teacher_kh: teacher?.name_kh || '-',
        teacher_en: teacher?.name_en || '-',
        entered,
        total: tbl.rows.length,
        complete: entered >= tbl.rows.length,
      };
    });

    const students = tbl.rows
      .map((r) => ({
        ...r,
        attendance: attMap.get(r.student_id) || { present: 0, absent: 0, late: 0, permission: 0 },
      }))
      .sort((a, b) => (a.rank || 999) - (b.rank || 999));

    res.json({
      academic_year: year,
      period: tbl.period,
      period_label: periodLabel(periodKey, year),
      class_info: tbl.stats,
      subject_progress: subjectProgress,
      subjects: tbl.subjects,
      students,
    });
  } catch (err) {
    console.error('[Reports] homeroom error:', err);
    res.status(500).json({ error: 'Failed to generate homeroom summary report' });
  }
});

// ---------------------------------------------------------------------------
// 9. SCIENCE & SOCIAL SCIENCE DEPARTMENT REPORTS (Report #9)
// GET /api/reports/departments?period=month-1
// ---------------------------------------------------------------------------
router.get('/departments', authenticate, authorize('admin', 'academic_director', 'department_head'), withScope, async (req, res) => {
  try {
    const year = req.query.academic_year || currentAcademicYear();
    const periodKey = req.query.period || 'month-1';
    const [data, tracksRes] = await Promise.all([
      loadAcademicData(year),
      query(
        `SELECT tr.*, tc.name_kh AS head_kh, tc.name_en AS head_en,
                (SELECT COUNT(*)::int FROM teachers t WHERE t.track_id = tr.id AND t.status = 'active') AS teacher_count
         FROM tracks tr LEFT JOIN teachers tc ON tc.id = tr.head_teacher_id ORDER BY tr.id`
      ),
    ]);

    const trackRows = req.user.role === 'department_head'
      ? tracksRes.rows.filter((tr) => tr.id === req.scope.trackId)
      : tracksRes.rows;

    const departments = trackRows.map((tr) => {
      const deptClasses = data.classes.filter((c) => c.dept_code === tr.code);
      const cids = deptClasses.map((c) => c.id);
      const classStats = cids.map((cid) => classTable(data, cid, periodKey)?.stats).filter(Boolean);
      const allStudents = [];
      cids.forEach((cid) => {
        const t = classTable(data, cid, periodKey);
        if (t) allStudents.push(...t.rows.filter((r) => r.average !== null));
      });
      rankRows(allStudents, 'average', 'dept_rank');
      const avg = allStudents.length ? round2(mean(allStudents.map((s) => s.average))) : null;
      const passCount = allStudents.filter((s) => s.average >= PASS_MARK).length;
      const subPerf = subjectStats(data, cids, periodKey).bySubject.sort((a, b) => (b.average || 0) - (a.average || 0));

      return {
        dept_code: tr.code,
        name_kh: tr.name_kh,
        name_en: tr.name_en,
        description_kh: tr.description_kh,
        description_en: tr.description_en,
        head_kh: tr.head_kh || '-',
        head_en: tr.head_en || '-',
        teacher_count: tr.teacher_count,
        class_count: classStats.length,
        student_count: allStudents.length,
        average: avg,
        pass_count: passCount,
        pass_rate: allStudents.length ? round2((passCount / allStudents.length) * 100) : null,
        classes: classStats,
        subjects: subPerf,
        top_students: allStudents.slice(0, 5),
      };
    });

    res.json({
      academic_year: year,
      period: parsePeriod(periodKey),
      period_label: periodLabel(periodKey, year),
      departments,
    });
  } catch (err) {
    console.error('[Reports] departments error:', err);
    res.status(500).json({ error: 'Failed to generate department reports' });
  }
});

module.exports = router;
