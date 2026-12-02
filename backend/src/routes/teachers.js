const express = require('express');
const bcrypt = require('bcryptjs');
const { query } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { withScope, forbidden } = require('../services/access');
const { currentAcademicYear } = require('../services/calendar');

const router = express.Router();

// GET /api/teachers — teachers with department, homeroom classes, cross-class assignments, hours, leaves
router.get('/', authenticate, withScope, async (req, res) => {
  try {
    const year = currentAcademicYear();
    const { track_id, role_filter } = req.query;

    const [teachersRes, subjectsRes, classesRes, assignmentsRes, hoursRes, leavesRes] = await Promise.all([
      query(
        `SELECT t.*, u.role AS user_role, u.username,
                tr.code AS dept_code, tr.name_kh AS dept_kh, tr.name_en AS dept_en,
                (tr.head_teacher_id = t.id) AS is_dept_head
         FROM teachers t
         LEFT JOIN users u ON u.id = t.user_id
         LEFT JOIN tracks tr ON tr.id = t.track_id
         WHERE t.status = 'active'
           ${track_id ? 'AND t.track_id = $1' : ''}
         ORDER BY is_dept_head DESC, t.teacher_code ASC`,
        track_id ? [Number(track_id)] : []
      ),
      query('SELECT * FROM subjects ORDER BY sort_order ASC, id ASC'),
      query(
        `SELECT c.id, c.name, c.grade_level, c.section, c.homeroom_teacher_id, c.shift, c.room,
                tr.code AS dept_code, tr.name_kh AS dept_kh, tr.name_en AS dept_en
         FROM classes c
         LEFT JOIN tracks tr ON tr.id = c.track_id
         ORDER BY c.grade_level, c.name`
      ),
      query(
        `SELECT ta.id, ta.teacher_id, ta.class_id, ta.subject_id,
                c.name AS class_name, c.grade_level,
                s.code AS subject_code, s.name_kh AS subject_kh, s.name_en AS subject_en, s.weekly_hours
         FROM teaching_assignments ta
         JOIN classes c ON c.id = ta.class_id
         JOIN subjects s ON s.id = ta.subject_id
         WHERE ta.academic_year = $1
         ORDER BY c.grade_level, c.name, s.sort_order`,
        [year]
      ),
      query(
        `SELECT teacher_id, COUNT(*)::int AS weekly_periods
         FROM timetable WHERE academic_year = $1 GROUP BY teacher_id`,
        [year]
      ),
      query(
        `SELECT tl.*, t.name_kh AS teacher_kh, t.name_en AS teacher_en, t.teacher_code, t.track_id
         FROM teacher_leaves tl
         JOIN teachers t ON t.id = tl.teacher_id
         ORDER BY tl.created_at DESC`
      ),
    ]);

    const subjectMap = new Map(subjectsRes.rows.map((s) => [s.id, s]));
    const hoursMap = new Map(hoursRes.rows.map((h) => [h.teacher_id, h.weekly_periods]));
    const assignByTeacher = new Map();
    assignmentsRes.rows.forEach((a) => {
      if (!assignByTeacher.has(a.teacher_id)) assignByTeacher.set(a.teacher_id, []);
      assignByTeacher.get(a.teacher_id).push(a);
    });

    let teachers = teachersRes.rows.map((t) => {
      const subIds = Array.isArray(t.subject_ids) ? t.subject_ids : [];
      const homeroomClasses = classesRes.rows.filter((c) => c.homeroom_teacher_id === t.id);
      const assignments = assignByTeacher.get(t.id) || [];
      const homeroomIds = new Set(homeroomClasses.map((c) => c.id));
      const crossClassCount = new Set(assignments.map((a) => a.class_id).filter((cid) => !homeroomIds.has(cid))).size;

      return {
        ...t,
        subjects: subIds.map((id) => subjectMap.get(id)).filter(Boolean),
        homeroom_classes: homeroomClasses,
        assignments,
        is_homeroom: homeroomClasses.length > 0,
        is_subject_teacher: assignments.length > 0,
        cross_class_count: crossClassCount,
        assigned_hours: hoursMap.get(t.id) || assignments.reduce((acc, a) => acc + Number(a.weekly_hours || 0), 0),
      };
    });

    // Department Heads manage their own department; Subject/Homeroom Teachers see only themselves
    if (req.user.role === 'department_head') {
      teachers = teachers.filter((t) => t.track_id === req.scope.trackId);
    } else if (req.user.role === 'teacher') {
      teachers = teachers.filter((t) => t.id === req.scope.teacherId);
    }

    if (role_filter === 'homeroom') {
      teachers = teachers.filter((t) => t.is_homeroom);
    } else if (role_filter === 'dept_head') {
      teachers = teachers.filter((t) => t.is_dept_head);
    } else if (role_filter === 'cross_class') {
      teachers = teachers.filter((t) => t.cross_class_count > 0);
    }

    // Department heads see their department's leaves by default
    const leaves = req.user.role === 'department_head' && req.scope.trackId
      ? leavesRes.rows.filter((l) => l.track_id === req.scope.trackId)
      : req.user.role === 'teacher'
      ? leavesRes.rows.filter((l) => l.teacher_id === req.scope.teacherId)
      : leavesRes.rows;

    res.json({
      academic_year: year,
      teachers,
      classes: classesRes.rows,
      subjects: subjectsRes.rows,
      leaves,
    });
  } catch (err) {
    console.error('[Teachers] list error:', err);
    res.status(500).json({ error: 'Failed to load teachers' });
  }
});

// POST /api/teachers — add teacher (Admin or Department Head for their department)
router.post('/', authenticate, authorize('admin', 'department_head'), withScope, async (req, res) => {
  try {
    const {
      teacher_code, name_kh, name_en, gender = 'F', phone, track_id,
      specialization_kh, specialization_en, subject_ids = [], max_hours_per_week = 20,
      role = 'teacher',
    } = req.body;
    if (!teacher_code || !name_kh || !name_en) {
      return res.status(400).json({ error: 'Code, Khmer name, and English name are required' });
    }

    const effectiveTrackId = req.user.role === 'department_head'
      ? req.scope.trackId
      : (track_id ? Number(track_id) : null);

    const userRole = req.user.role === 'admin' && role === 'department_head' ? 'department_head' : 'teacher';
    const pwHash = await bcrypt.hash('password123', 10);
    const uRes = await query(
      `INSERT INTO users (username, phone, password_hash, role, full_name_kh, full_name_en)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [teacher_code.toLowerCase(), phone || null, pwHash, userRole, name_kh, name_en]
    );

    const tRes = await query(
      `INSERT INTO teachers (
         user_id, teacher_code, name_kh, name_en, gender, phone, track_id,
         specialization_kh, specialization_en, subject_ids, max_hours_per_week
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11) RETURNING *`,
      [
        uRes.rows[0].id, teacher_code, name_kh, name_en, gender, phone || '', effectiveTrackId,
        specialization_kh || '', specialization_en || '', JSON.stringify(subject_ids), Number(max_hours_per_week),
      ]
    );

    res.status(201).json({ teacher: tRes.rows[0] });
  } catch (err) {
    console.error('[Teachers] create error:', err);
    res.status(400).json({ error: err.message || 'Failed to add teacher' });
  }
});

// POST /api/teachers/assignments — assign (or reassign) a subject teacher to a class (supports cross-class teaching)
router.post('/assignments', authenticate, authorize('admin', 'department_head'), withScope, async (req, res) => {
  try {
    const { teacher_id, class_id, subject_id } = req.body;
    if (!teacher_id || !class_id || !subject_id) {
      return res.status(400).json({ error: 'teacher_id, class_id, and subject_id are required' });
    }

    const cid = Number(class_id);
    if (req.user.role === 'department_head' && !req.scope.dept.has(cid)) {
      return forbidden(res);
    }

    const year = currentAcademicYear();
    const r = await query(
      `INSERT INTO teaching_assignments (teacher_id, class_id, subject_id, academic_year)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (class_id, subject_id, academic_year)
       DO UPDATE SET teacher_id = EXCLUDED.teacher_id
       RETURNING *`,
      [Number(teacher_id), cid, Number(subject_id), year]
    );

    // Keep teacher's subject_ids array in sync
    const tRes = await query('SELECT subject_ids FROM teachers WHERE id = $1', [Number(teacher_id)]);
    if (tRes.rows.length) {
      const ids = Array.isArray(tRes.rows[0].subject_ids) ? tRes.rows[0].subject_ids : [];
      if (!ids.includes(Number(subject_id))) {
        ids.push(Number(subject_id));
        await query('UPDATE teachers SET subject_ids = $1::jsonb WHERE id = $2', [JSON.stringify(ids), Number(teacher_id)]);
      }
    }

    res.status(201).json({ assignment: r.rows[0] });
  } catch (err) {
    console.error('[Teachers] assign error:', err);
    res.status(500).json({ error: 'Failed to save teaching assignment' });
  }
});

// DELETE /api/teachers/assignments/:id
router.delete('/assignments/:id', authenticate, authorize('admin', 'department_head'), withScope, async (req, res) => {
  try {
    const row = (await query('SELECT * FROM teaching_assignments WHERE id = $1', [Number(req.params.id)])).rows[0];
    if (!row) return res.status(404).json({ error: 'Assignment not found' });
    if (req.user.role === 'department_head' && !req.scope.dept.has(row.class_id)) {
      return forbidden(res);
    }
    await query('DELETE FROM teaching_assignments WHERE id = $1', [row.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to remove assignment' });
  }
});

// PATCH /api/teachers/homeroom — assign or change a class's homeroom teacher
router.patch('/homeroom', authenticate, authorize('admin', 'department_head'), withScope, async (req, res) => {
  try {
    const { class_id, teacher_id } = req.body;
    if (!class_id) return res.status(400).json({ error: 'class_id is required' });
    const cid = Number(class_id);
    if (req.user.role === 'department_head' && !req.scope.dept.has(cid)) {
      return forbidden(res);
    }
    const r = await query(
      'UPDATE classes SET homeroom_teacher_id = $1 WHERE id = $2 RETURNING *',
      [teacher_id ? Number(teacher_id) : null, cid]
    );
    res.json({ class: r.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update homeroom teacher' });
  }
});

// POST /api/teachers/leaves — request leave
router.post('/leaves', authenticate, authorize('admin', 'department_head', 'teacher'), async (req, res) => {
  try {
    let { teacher_id, start_date, end_date, reason } = req.body;
    if (!teacher_id && (req.user.role === 'teacher' || req.user.role === 'department_head')) {
      const tRes = await query('SELECT id FROM teachers WHERE user_id = $1', [req.user.id]);
      teacher_id = tRes.rows[0]?.id;
    }
    if (!teacher_id || !start_date || !end_date || !reason) {
      return res.status(400).json({ error: 'teacher_id, dates, and reason are required' });
    }

    const result = await query(
      `INSERT INTO teacher_leaves (teacher_id, start_date, end_date, reason)
       VALUES ($1,$2,$3,$4) RETURNING *`,
      [Number(teacher_id), start_date, end_date, reason]
    );
    res.status(201).json({ leave: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to submit leave request' });
  }
});

// PATCH /api/teachers/leaves/:id — approve or reject leave (Admin or Department Head)
router.patch('/leaves/:id', authenticate, authorize('admin', 'department_head'), async (req, res) => {
  try {
    const { status } = req.body;
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Status must be approved or rejected' });
    }
    const result = await query(
      'UPDATE teacher_leaves SET status = $1, reviewed_by = $2 WHERE id = $3 RETURNING *',
      [status, req.user.id, Number(req.params.id)]
    );
    res.json({ leave: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update leave request' });
  }
});

module.exports = router;
