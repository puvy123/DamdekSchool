const express = require('express');
const { query } = require('../db');
const { authenticate } = require('../middleware/auth');
const { withScope } = require('../services/access');
const { currentAcademicYear, calendarFor, monthIndexOf } = require('../services/calendar');

const router = express.Router();

// GET /api/dashboard/meta — shared lookup lists (30 classes, 14 subjects, 3 departments, teachers, calendar, user scope)
router.get('/meta', authenticate, withScope, async (req, res) => {
  try {
    const year = currentAcademicYear();
    const [classes, subjects, tracks, teachers] = await Promise.all([
      query(`SELECT c.*, t.code AS track_code, t.name_kh AS track_name_kh, t.name_en AS track_name_en,
                    tc.name_kh AS homeroom_kh, tc.name_en AS homeroom_en,
                    (SELECT COUNT(*)::int FROM students s WHERE s.class_id = c.id AND s.status = 'active') AS student_count
             FROM classes c
             LEFT JOIN tracks t ON t.id = c.track_id
             LEFT JOIN teachers tc ON tc.id = c.homeroom_teacher_id
             ORDER BY c.grade_level ASC, c.name ASC`),
      query('SELECT * FROM subjects ORDER BY sort_order ASC, id ASC'),
      query(`SELECT tr.*, tc.name_kh AS head_kh, tc.name_en AS head_en, tc.teacher_code AS head_code,
                    (SELECT COUNT(*)::int FROM classes c WHERE c.track_id = tr.id) AS class_count,
                    (SELECT COUNT(*)::int FROM students s WHERE s.track_id = tr.id AND s.status = 'active') AS student_count,
                    (SELECT COUNT(*)::int FROM teachers t WHERE t.track_id = tr.id AND t.status = 'active') AS teacher_count
             FROM tracks tr
             LEFT JOIN teachers tc ON tc.id = tr.head_teacher_id
             ORDER BY tr.id ASC`),
      query(`SELECT t.*, tr.code AS dept_code, tr.name_kh AS dept_kh, tr.name_en AS dept_en
             FROM teachers t
             LEFT JOIN tracks tr ON tr.id = t.track_id
             WHERE t.status = 'active'
             ORDER BY t.teacher_code ASC`),
    ]);

    const sc = req.scope;
    res.json({
      academic_year: year,
      current_month_index: monthIndexOf() || 1,
      calendar: calendarFor(year),
      grades: [7, 8, 9, 10, 11, 12],
      sections: ['A', 'B', 'C', 'D', 'E'],
      classes: classes.rows,
      subjects: subjects.rows,
      tracks: tracks.rows,
      teachers: teachers.rows,
      scope: {
        role: sc.role,
        all: sc.all,
        read_only: sc.readOnly,
        teacher_id: sc.teacherId,
        track_id: sc.trackId,
        home_class_ids: [...sc.home],
        teach_class_ids: [...sc.teach],
        dept_class_ids: [...sc.dept],
        assigned_pairs: [...sc.assigned],
      },
    });
  } catch (err) {
    console.error('[Dashboard] meta error:', err);
    res.status(500).json({ error: 'Failed to load metadata' });
  }
});

// GET /api/dashboard/summary — role-aware dashboard for all 6 roles
router.get('/summary', authenticate, withScope, async (req, res) => {
  try {
    const role = req.user.role;
    const year = currentAcademicYear();
    const today = new Date().toISOString().slice(0, 10);
    const todayDow = ((new Date().getDay() + 6) % 7) + 1; // 1=Mon .. 7=Sun
    const effectiveDow = todayDow > 6 ? 1 : todayDow;
    const deptClassIds = role === 'department_head' ? [...req.scope.dept] : null;

    const [
      studentCountRes,
      teacherCountRes,
      classCountRes,
      todayAttRes,
      upcomingExamsRes,
      feesSummaryRes,
      announcementsRes,
    ] = await Promise.all([
      deptClassIds
        ? query("SELECT COUNT(*)::int AS total FROM students WHERE status = 'active' AND class_id = ANY($1::int[])", [deptClassIds])
        : query("SELECT COUNT(*)::int AS total FROM students WHERE status = 'active'"),
      role === 'department_head' && req.scope.trackId
        ? query("SELECT COUNT(*)::int AS total FROM teachers WHERE status = 'active' AND track_id = $1", [req.scope.trackId])
        : query("SELECT COUNT(*)::int AS total FROM teachers WHERE status = 'active'"),
      deptClassIds
        ? query('SELECT COUNT(*)::int AS total FROM classes WHERE id = ANY($1::int[])', [deptClassIds])
        : query('SELECT COUNT(*)::int AS total FROM classes'),
      deptClassIds
        ? query(
            `SELECT status, COUNT(*)::int AS cnt FROM attendance
             WHERE attendance_date = (SELECT COALESCE(MAX(attendance_date), CURRENT_DATE) FROM attendance)
               AND class_id = ANY($1::int[])
             GROUP BY status`,
            [deptClassIds]
          )
        : query(
            `SELECT status, COUNT(*)::int AS cnt FROM attendance
             WHERE attendance_date = (SELECT COALESCE(MAX(attendance_date), CURRENT_DATE) FROM attendance)
             GROUP BY status`
          ),
      query(
        `SELECT e.*, s.name_kh AS subject_kh, s.name_en AS subject_en, c.name AS class_name
         FROM exams e
         JOIN subjects s ON s.id = e.subject_id
         LEFT JOIN classes c ON c.id = e.class_id
         WHERE e.status = 'published'
         ORDER BY e.start_time ASC NULLS LAST
         LIMIT 5`
      ),
      query(
        `SELECT
           COALESCE(SUM(amount), 0)::numeric AS total_billed,
           COALESCE(SUM(paid_amount), 0)::numeric AS total_collected,
           COUNT(*) FILTER (WHERE status = 'paid')::int AS paid_count,
           COUNT(*) FILTER (WHERE status IN ('pending','partial','overdue'))::int AS unpaid_count
         FROM fees`
      ),
      query('SELECT * FROM announcements ORDER BY created_at DESC LIMIT 6'),
    ]);

    const attMap = { present: 0, absent: 0, late: 0, permission: 0 };
    todayAttRes.rows.forEach((r) => { attMap[r.status] = r.cnt; });
    const attTotal = attMap.present + attMap.absent + attMap.late + attMap.permission;
    const attendanceRate = attTotal > 0 ? Math.round(((attMap.present + attMap.late) / attTotal) * 100) : 100;

    const trendRes = await query(
      `SELECT attendance_date::text AS date,
              COUNT(*) FILTER (WHERE status = 'present')::int AS present,
              COUNT(*) FILTER (WHERE status = 'absent')::int AS absent,
              COUNT(*) FILTER (WHERE status = 'late')::int AS late,
              COUNT(*) FILTER (WHERE status = 'permission')::int AS permission,
              COUNT(*)::int AS total
       FROM attendance
       ${deptClassIds ? 'WHERE class_id = ANY($1::int[])' : ''}
       GROUP BY attendance_date
       ORDER BY attendance_date ASC
       LIMIT 10`,
      deptClassIds ? [deptClassIds] : []
    );

    const [avgByGradeRes, avgBySubjectRes, avgByTrackRes, performersRes] = await Promise.all([
      query(
        `SELECT ('Grade ' || c.grade_level) AS label, c.grade_level,
                ROUND(AVG((sc.score / NULLIF(sc.max_score,0)) * 100), 1)::float AS avg_pct
         FROM scores sc
         JOIN classes c ON c.id = sc.class_id
         WHERE sc.academic_year = $1 AND sc.period_type = 'monthly' AND sc.month_number = 1
           ${deptClassIds ? 'AND sc.class_id = ANY($2::int[])' : ''}
         GROUP BY c.grade_level
         ORDER BY c.grade_level`,
        deptClassIds ? [year, deptClassIds] : [year]
      ),
      query(
        `SELECT sub.code, sub.name_kh, sub.name_en,
                ROUND(AVG((sc.score / NULLIF(sc.max_score,0)) * 100), 1)::float AS avg_pct
         FROM scores sc
         JOIN subjects sub ON sub.id = sc.subject_id
         WHERE sc.academic_year = $1 AND sc.period_type = 'monthly' AND sc.month_number = 1
           ${deptClassIds ? 'AND sc.class_id = ANY($2::int[])' : ''}
         GROUP BY sub.id, sub.code, sub.name_kh, sub.name_en
         ORDER BY avg_pct DESC`,
        deptClassIds ? [year, deptClassIds] : [year]
      ),
      query(
        `SELECT t.code, t.name_kh, t.name_en,
                ROUND(AVG((sc.score / NULLIF(sc.max_score,0)) * 100), 1)::float AS avg_pct
         FROM scores sc
         JOIN classes c ON c.id = sc.class_id
         JOIN tracks t ON t.id = c.track_id
         WHERE sc.academic_year = $1 AND sc.period_type = 'monthly' AND sc.month_number = 1
         GROUP BY t.id, t.code, t.name_kh, t.name_en
         ORDER BY t.id`,
        [year]
      ),
      query(
        `SELECT st.id, st.student_code, st.name_kh, st.name_en, c.name AS class_name,
                ROUND(AVG((sc.score / NULLIF(sc.max_score,0)) * 100), 1)::float AS avg_pct
         FROM scores sc
         JOIN students st ON st.id = sc.student_id
         LEFT JOIN classes c ON c.id = st.class_id
         WHERE sc.academic_year = $1 AND sc.period_type = 'monthly' AND sc.month_number = 1
           ${deptClassIds ? 'AND sc.class_id = ANY($2::int[])' : ''}
         GROUP BY st.id, st.student_code, st.name_kh, st.name_en, c.name
         ORDER BY avg_pct DESC`,
        deptClassIds ? [year, deptClassIds] : [year]
      ),
    ]);

    const allPerformers = performersRes.rows;
    const topPerformers = allPerformers.slice(0, 5);
    const lowPerformers = [...allPerformers].reverse().slice(0, 5);

    // Teacher & Department Head specific section (supports Homeroom + Subject Teacher multiple roles)
    let teacherData = null;
    if (['teacher', 'department_head', 'admin', 'academic_director'].includes(role)) {
      const tId = req.scope.teacherId;
      const [todayClassesRes, pendingEssaysRes, assignmentsRes, homeroomRes] = await Promise.all([
        query(
          `SELECT tt.*, c.name AS class_name, sub.name_kh AS subject_kh, sub.name_en AS subject_en,
                  tc.name_kh AS teacher_kh, tc.name_en AS teacher_en
           FROM timetable tt
           JOIN classes c ON c.id = tt.class_id
           JOIN subjects sub ON sub.id = tt.subject_id
           JOIN teachers tc ON tc.id = tt.teacher_id
           WHERE tt.day_of_week = $1 ${tId ? 'AND (tt.teacher_id = $2 OR tt.substitute_teacher_id = $2)' : ''}
           ORDER BY tt.start_time ASC
           LIMIT 12`,
          tId ? [effectiveDow, tId] : [effectiveDow]
        ),
        query(
          `SELECT ea.id AS answer_id, att.id AS attempt_id, e.title_kh, e.title_en,
                  st.name_kh AS student_kh, st.name_en AS student_en, st.student_code
           FROM exam_answers ea
           JOIN questions q ON q.id = ea.question_id
           JOIN exam_attempts att ON att.id = ea.attempt_id
           JOIN exams e ON e.id = att.exam_id
           JOIN students st ON st.id = att.student_id
           WHERE q.question_type = 'essay' AND ea.manual_points IS NULL AND att.status IN ('submitted', 'graded')
           ORDER BY att.submitted_at DESC`
        ),
        tId
          ? query(
              `SELECT ta.id, ta.class_id, ta.subject_id, c.name AS class_name, c.grade_level,
                      s.name_kh AS subject_kh, s.name_en AS subject_en, s.weekly_hours
               FROM teaching_assignments ta
               JOIN classes c ON c.id = ta.class_id
               JOIN subjects s ON s.id = ta.subject_id
               WHERE ta.teacher_id = $1 AND ta.academic_year = $2
               ORDER BY c.grade_level, c.name, s.sort_order`,
              [tId, year]
            )
          : Promise.resolve({ rows: [] }),
        tId
          ? query(
              `SELECT c.id, c.name, c.grade_level, c.shift, c.room,
                      tr.name_kh AS dept_kh, tr.name_en AS dept_en,
                      (SELECT COUNT(*)::int FROM students s WHERE s.class_id = c.id AND s.status = 'active') AS student_count
               FROM classes c
               LEFT JOIN tracks tr ON tr.id = c.track_id
               WHERE c.homeroom_teacher_id = $1`,
              [tId]
            )
          : Promise.resolve({ rows: [] }),
      ]);

      teacherData = {
        today_classes: todayClassesRes.rows,
        pending_essays: pendingEssaysRes.rows,
        assignments: assignmentsRes.rows,
        homeroom_classes: homeroomRes.rows,
      };
    }

    let studentData = null;
    if (role === 'student') {
      const stRes = await query('SELECT * FROM students WHERE user_id = $1', [req.user.id]);
      const st = stRes.rows[0];
      if (st) {
        const [latestScores, todaySchedule, myAttempts, myAtt] = await Promise.all([
          query(
            `SELECT sc.*, sub.name_kh AS subject_kh, sub.name_en AS subject_en
             FROM scores sc
             JOIN subjects sub ON sub.id = sc.subject_id
             WHERE sc.student_id = $1 AND sc.academic_year = $2 AND sc.period_type = 'monthly' AND sc.month_number = 1
             ORDER BY sub.sort_order ASC`,
            [st.id, year]
          ),
          query(
            `SELECT tt.*, sub.name_kh AS subject_kh, sub.name_en AS subject_en,
                    tc.name_kh AS teacher_kh, tc.name_en AS teacher_en
             FROM timetable tt
             JOIN subjects sub ON sub.id = tt.subject_id
             JOIN teachers tc ON tc.id = tt.teacher_id
             WHERE tt.class_id = $1 AND tt.day_of_week = $2
             ORDER BY tt.start_time ASC`,
            [st.class_id, effectiveDow]
          ),
          query(
            `SELECT att.*, e.title_kh, e.title_en, sub.name_kh AS subject_kh, sub.name_en AS subject_en
             FROM exam_attempts att
             JOIN exams e ON e.id = att.exam_id
             JOIN subjects sub ON sub.id = e.subject_id
             WHERE att.student_id = $1
             ORDER BY att.started_at DESC LIMIT 5`,
            [st.id]
          ),
          query(
            `SELECT
               COUNT(*) FILTER (WHERE status = 'present')::int AS present,
               COUNT(*) FILTER (WHERE status = 'absent')::int AS absent,
               COUNT(*) FILTER (WHERE status = 'late')::int AS late,
               COUNT(*) FILTER (WHERE status = 'permission')::int AS permission
             FROM attendance WHERE student_id = $1`,
            [st.id]
          ),
        ]);
        studentData = {
          student: st,
          latest_scores: latestScores.rows,
          today_timetable: todaySchedule.rows,
          recent_attempts: myAttempts.rows,
          attendance_summary: myAtt.rows[0] || { present: 0, absent: 0, late: 0, permission: 0 },
        };
      }
    }

    const notifLogsRes = await query('SELECT * FROM notification_logs ORDER BY created_at DESC LIMIT 10');

    res.json({
      date: today,
      academic_year: year,
      calendar: calendarFor(year),
      stats: {
        total_students: studentCountRes.rows[0].total,
        total_teachers: teacherCountRes.rows[0].total,
        total_classes: classCountRes.rows[0].total,
        total_subjects: 14,
        present_today: attMap.present,
        absent_today: attMap.absent,
        late_today: attMap.late,
        permission_today: attMap.permission,
        attendance_rate: attendanceRate,
        upcoming_exams_count: upcomingExamsRes.rows.length,
        fees_collected: Number(feesSummaryRes.rows[0].total_collected || 0),
        fees_billed: Number(feesSummaryRes.rows[0].total_billed || 0),
        fees_paid_count: feesSummaryRes.rows[0].paid_count,
        fees_unpaid_count: feesSummaryRes.rows[0].unpaid_count,
      },
      charts: {
        attendance_trend: trendRes.rows,
        avg_by_class: avgByGradeRes.rows,
        avg_by_subject: avgBySubjectRes.rows,
        avg_by_track: avgByTrackRes.rows,
      },
      top_performers: topPerformers,
      low_performers: lowPerformers,
      upcoming_exams: upcomingExamsRes.rows,
      announcements: announcementsRes.rows,
      teacher: teacherData,
      student: studentData,
      recent_notifications: notifLogsRes.rows,
    });
  } catch (err) {
    console.error('[Dashboard] summary error:', err);
    res.status(500).json({ error: 'Failed to load dashboard' });
  }
});

module.exports = router;
