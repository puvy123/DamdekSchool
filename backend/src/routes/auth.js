const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { query } = require('../db');
const { signToken, authenticate } = require('../middleware/auth');
const { currentAcademicYear } = require('../services/calendar');

const router = express.Router();

async function getRoleProfile(user) {
  if (user.role === 'teacher' || user.role === 'department_head') {
    const r = await query(
      `SELECT t.*, tr.code AS dept_code, tr.name_kh AS dept_kh, tr.name_en AS dept_en
       FROM teachers t
       LEFT JOIN tracks tr ON tr.id = t.track_id
       WHERE t.user_id = $1`,
      [user.id]
    );
    const teacher = r.rows[0] || null;
    if (!teacher) return null;

    const [homeRes, assignRes] = await Promise.all([
      query(
        `SELECT c.id, c.name, c.grade_level, c.section, c.shift, c.room,
                tr.code AS dept_code, tr.name_kh AS dept_kh, tr.name_en AS dept_en
         FROM classes c
         LEFT JOIN tracks tr ON tr.id = c.track_id
         WHERE c.homeroom_teacher_id = $1
         ORDER BY c.grade_level, c.name`,
        [teacher.id]
      ),
      query(
        `SELECT ta.id, ta.class_id, ta.subject_id, c.name AS class_name, c.grade_level,
                s.code AS subject_code, s.name_kh AS subject_kh, s.name_en AS subject_en, s.weekly_hours
         FROM teaching_assignments ta
         JOIN classes c ON c.id = ta.class_id
         JOIN subjects s ON s.id = ta.subject_id
         WHERE ta.teacher_id = $1 AND ta.academic_year = $2
         ORDER BY c.grade_level, c.name, s.sort_order`,
        [teacher.id, currentAcademicYear()]
      ),
    ]);

    return {
      ...teacher,
      is_homeroom: homeRes.rows.length > 0,
      is_subject_teacher: assignRes.rows.length > 0,
      is_department_head: user.role === 'department_head',
      homeroom_classes: homeRes.rows,
      assignments: assignRes.rows,
    };
  }
  if (user.role === 'student') {
    const r = await query(
      `SELECT s.*, c.name AS class_name, c.shift, c.section,
              t.code AS track_code, t.name_kh AS track_name_kh, t.name_en AS track_name_en
       FROM students s
       LEFT JOIN classes c ON c.id = s.class_id
       LEFT JOIN tracks t ON t.id = s.track_id
       WHERE s.user_id = $1`,
      [user.id]
    );
    return r.rows[0] || null;
  }
  if (user.role === 'parent') {
    const pRes = await query('SELECT * FROM parents WHERE user_id = $1', [user.id]);
    const parent = pRes.rows[0] || null;
    if (!parent) return null;
    const cRes = await query(
      `SELECT s.*, c.name AS class_name, c.shift, t.name_kh AS track_name_kh, t.name_en AS track_name_en
       FROM parent_students ps
       JOIN students s ON s.id = ps.student_id
       LEFT JOIN classes c ON c.id = s.class_id
       LEFT JOIN tracks t ON t.id = s.track_id
       WHERE ps.parent_id = $1
       ORDER BY s.grade_level DESC, s.name_en ASC`,
      [parent.id]
    );
    return { ...parent, children: cRes.rows };
  }
  return null;
}

// POST /api/auth/login — accepts phone, student ID/code, teacher code, username, or email
router.post('/login', async (req, res) => {
  try {
    const { identifier, password } = req.body;
    if (!identifier || !password) {
      return res.status(400).json({
        error: 'Please enter your phone/ID and password',
        error_kh: 'សូមបញ្ចូលលេខទូរស័ព្ទ ឬអត្តលេខសិស្ស និងពាក្យសម្ងាត់',
      });
    }

    const cleanId = String(identifier).trim();
    const userRes = await query(
      `SELECT u.* FROM users u
       LEFT JOIN students s ON s.user_id = u.id
       LEFT JOIN teachers t ON t.user_id = u.id
       WHERE LOWER(u.username) = LOWER($1)
          OR u.phone = $1
          OR LOWER(u.email) = LOWER($1)
          OR LOWER(s.student_code) = LOWER($1)
          OR LOWER(t.teacher_code) = LOWER($1)
       LIMIT 1`,
      [cleanId]
    );

    if (!userRes.rows.length) {
      return res.status(401).json({
        error: 'Wrong username or password',
        error_kh: 'ឈ្មោះអ្នកប្រើប្រាស់ ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ',
      });
    }

    const user = userRes.rows[0];
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      return res.status(401).json({
        error: 'Wrong username or password',
        error_kh: 'ឈ្មោះអ្នកប្រើប្រាស់ ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ',
      });
    }

    const sessionId = crypto.randomUUID();
    await query('UPDATE users SET active_session_id = $1, updated_at = NOW() WHERE id = $2', [
      sessionId,
      user.id,
    ]);

    const token = signToken({ userId: user.id, role: user.role, sessionId });
    const profile = await getRoleProfile(user);

    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        phone: user.phone,
        email: user.email,
        role: user.role,
        full_name_kh: user.full_name_kh,
        full_name_en: user.full_name_en,
        avatar_url: user.avatar_url,
        telegram_chat_id: user.telegram_chat_id,
        preferred_lang: user.preferred_lang,
        profile,
      },
    });
  } catch (err) {
    console.error('[Auth] Login error:', err);
    res.status(500).json({ error: 'Login failed', error_kh: 'ការចូលគណនីមានបញ្ហា' });
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  try {
    const profile = await getRoleProfile(req.user);
    res.json({
      user: {
        ...req.user,
        profile,
      },
    });
  } catch (err) {
    console.error('[Auth] /me error:', err);
    res.status(500).json({ error: 'Failed to load profile' });
  }
});

// POST /api/auth/logout
router.post('/logout', authenticate, async (req, res) => {
  try {
    await query('UPDATE users SET active_session_id = NULL WHERE id = $1', [req.user.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Logout failed' });
  }
});

// PATCH /api/auth/preferences
router.patch('/preferences', authenticate, async (req, res) => {
  try {
    const { preferred_lang, telegram_chat_id } = req.body;
    await query(
      `UPDATE users
       SET preferred_lang = COALESCE($1, preferred_lang),
           telegram_chat_id = COALESCE($2, telegram_chat_id),
           updated_at = NOW()
       WHERE id = $3`,
      [preferred_lang || null, telegram_chat_id !== undefined ? telegram_chat_id : null, req.user.id]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update preferences' });
  }
});

// POST /api/auth/forgot-password — logs a reset request for School Administrator
router.post('/forgot-password', async (req, res) => {
  try {
    const identifier = String(req.body.identifier || '').trim();
    if (!identifier) {
      return res.status(400).json({
        error: 'Please enter your username, phone, or student ID',
        error_kh: 'សូមបញ្ចូលឈ្មោះអ្នកប្រើប្រាស់ លេខទូរស័ព្ទ ឬអត្តលេខសិស្ស',
      });
    }
    await query(
      `INSERT INTO notification_logs (channel, recipient, message, status, metadata)
       VALUES ('telegram', 'admin_office', $1, 'sent', $2::jsonb)`,
      [
        `🔑 សំណើកំណត់ពាក្យសម្ងាត់ឡើងវិញ / Password Reset Request: ${identifier}`,
        JSON.stringify({ type: 'password_reset_request', identifier }),
      ]
    );
    res.json({
      ok: true,
      message_en: 'Reset request sent to the school office. Please also contact the School Administrator (012 100 001).',
      message_kh: 'សំណើកំណត់ពាក្យសម្ងាត់ឡើងវិញត្រូវបានផ្ញើទៅការិយាល័យសាលា។ សូមទាក់ទងរដ្ឋបាលសាលា (012 100 001)។',
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to submit reset request' });
  }
});

module.exports = router;
