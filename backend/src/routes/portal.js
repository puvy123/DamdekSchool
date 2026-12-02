const express = require('express');
const { query } = require('../db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// GET /api/portal/children — list children for logged-in parent (or demo parent's children for admin preview)
router.get('/children', authenticate, async (req, res) => {
  try {
    let parentId = null;
    if (req.user.role === 'parent') {
      const pRes = await query('SELECT id FROM parents WHERE user_id = $1', [req.user.id]);
      parentId = pRes.rows[0]?.id;
    } else {
      const pRes = await query('SELECT id FROM parents ORDER BY id ASC LIMIT 1');
      parentId = pRes.rows[0]?.id;
    }

    if (!parentId) return res.json({ children: [] });

    const cRes = await query(
      `SELECT s.*, c.name AS class_name, c.shift, c.room,
              t.name_kh AS track_kh, t.name_en AS track_en,
              tc.name_kh AS homeroom_kh, tc.name_en AS homeroom_en, tc.user_id AS homeroom_user_id
       FROM parent_students ps
       JOIN students s ON s.id = ps.student_id
       LEFT JOIN classes c ON c.id = s.class_id
       LEFT JOIN tracks t ON t.id = s.track_id
       LEFT JOIN teachers tc ON tc.id = c.homeroom_teacher_id
       WHERE ps.parent_id = $1
       ORDER BY s.grade_level DESC, s.student_code ASC`,
      [parentId]
    );
    res.json({ children: cRes.rows });
  } catch (err) {
    console.error('[Portal] children error:', err);
    res.status(500).json({ error: 'Failed to load children' });
  }
});

// GET /api/portal/child/:studentId — complete child overview (grades, attendance, exams, timetable, fees, announcements)
router.get('/child/:studentId', authenticate, async (req, res) => {
  try {
    const studentId = Number(req.params.studentId);
    if (req.user.role === 'parent') {
      const link = await query(
        `SELECT 1 FROM parent_students ps JOIN parents p ON p.id = ps.parent_id
         WHERE p.user_id = $1 AND ps.student_id = $2`,
        [req.user.id, studentId]
      );
      if (!link.rows.length) {
        return res.status(403).json({ error: 'This is not your child', error_kh: 'សិស្សនេះមិនមែនជាកូនរបស់អ្នកទេ' });
      }
    }
    const stRes = await query(
      `SELECT s.*, c.name AS class_name, c.shift, c.room,
              t.name_kh AS track_kh, t.name_en AS track_en,
              tc.name_kh AS homeroom_kh, tc.name_en AS homeroom_en, tc.user_id AS homeroom_user_id
       FROM students s
       LEFT JOIN classes c ON c.id = s.class_id
       LEFT JOIN tracks t ON t.id = s.track_id
       LEFT JOIN teachers tc ON tc.id = c.homeroom_teacher_id
       WHERE s.id = $1`,
      [studentId]
    );
    if (!stRes.rows.length) return res.status(404).json({ error: 'Student not found' });
    const student = stRes.rows[0];

    const [scores, attendance, examAttempts, timetable, fees, announcements] = await Promise.all([
      query(
        `SELECT sc.*, sub.name_kh AS subject_kh, sub.name_en AS subject_en, sub.code
         FROM scores sc JOIN subjects sub ON sub.id = sc.subject_id
         WHERE sc.student_id = $1 AND sc.period_type = 'semester1'
         ORDER BY sub.id ASC`,
        [studentId]
      ),
      query(
        `SELECT * FROM attendance WHERE student_id = $1 ORDER BY attendance_date DESC LIMIT 14`,
        [studentId]
      ),
      query(
        `SELECT att.*, e.title_kh, e.title_en, sub.name_kh AS subject_kh, sub.name_en AS subject_en
         FROM exam_attempts att
         JOIN exams e ON e.id = att.exam_id
         JOIN subjects sub ON sub.id = e.subject_id
         WHERE att.student_id = $1 AND att.status IN ('submitted','graded')
         ORDER BY att.submitted_at DESC LIMIT 10`,
        [studentId]
      ),
      query(
        `SELECT tt.*, sub.name_kh AS subject_kh, sub.name_en AS subject_en,
                tc.name_kh AS teacher_kh, tc.name_en AS teacher_en
         FROM timetable tt
         JOIN subjects sub ON sub.id = tt.subject_id
         JOIN teachers tc ON tc.id = tt.teacher_id
         WHERE tt.class_id = $1
         ORDER BY tt.day_of_week ASC, tt.period_number ASC`,
        [student.class_id]
      ),
      query('SELECT * FROM fees WHERE student_id = $1 ORDER BY due_date ASC', [studentId]),
      query('SELECT * FROM announcements ORDER BY created_at DESC LIMIT 5'),
    ]);

    const attSummary = attendance.rows.reduce(
      (acc, r) => {
        acc[r.status] = (acc[r.status] || 0) + 1;
        return acc;
      },
      { present: 0, absent: 0, late: 0, permission: 0 }
    );

    const avgPct = scores.rows.length
      ? Number(
          (
            scores.rows.reduce((sum, s) => sum + (Number(s.score) / Number(s.max_score || 100)) * 100, 0) /
            scores.rows.length
          ).toFixed(1)
        )
      : 0;

    res.json({
      student,
      avg_pct: avgPct,
      scores: scores.rows,
      attendance: attendance.rows,
      attendance_summary: attSummary,
      exam_attempts: examAttempts.rows,
      timetable: timetable.rows,
      fees: fees.rows,
      announcements: announcements.rows,
    });
  } catch (err) {
    console.error('[Portal] child overview error:', err);
    res.status(500).json({ error: 'Failed to load child overview' });
  }
});

// ============================================================================
// MESSAGES (Parent <-> Teacher / Admin)
// ============================================================================

// GET /api/portal/contacts — list teachers/parents/admins to message
router.get('/contacts', authenticate, async (req, res) => {
  try {
    const roleFilter = req.user.role === 'parent'
      ? "role IN ('teacher','department_head','academic_director','admin')"
      : "role IN ('parent','teacher','department_head','academic_director','admin')";
    const result = await query(
      `SELECT id, username, role, full_name_kh, full_name_en, phone
       FROM users WHERE ${roleFilter} AND id <> $1
       ORDER BY role ASC, full_name_en ASC`,
      [req.user.id]
    );
    res.json({ contacts: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load contacts' });
  }
});

// GET /api/portal/messages
router.get('/messages', authenticate, async (req, res) => {
  try {
    const result = await query(
      `SELECT m.*,
              su.full_name_kh AS sender_kh, su.full_name_en AS sender_en, su.role AS sender_role,
              ru.full_name_kh AS recipient_kh, ru.full_name_en AS recipient_en, ru.role AS recipient_role,
              st.name_kh AS student_kh, st.name_en AS student_en
       FROM messages m
       JOIN users su ON su.id = m.sender_id
       JOIN users ru ON ru.id = m.recipient_id
       LEFT JOIN students st ON st.id = m.student_id
       WHERE m.sender_id = $1 OR m.recipient_id = $1
       ORDER BY m.created_at DESC
       LIMIT 50`,
      [req.user.id]
    );
    res.json({ messages: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load messages' });
  }
});

// POST /api/portal/messages
router.post('/messages', authenticate, async (req, res) => {
  try {
    const { recipient_id, student_id = null, subject = '', body } = req.body;
    if (!recipient_id || !body) {
      return res.status(400).json({ error: 'recipient_id and message body are required' });
    }
    const result = await query(
      `INSERT INTO messages (sender_id, recipient_id, student_id, subject, body)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [req.user.id, Number(recipient_id), student_id ? Number(student_id) : null, subject, body]
    );
    res.status(201).json({ message: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to send message' });
  }
});

module.exports = router;
