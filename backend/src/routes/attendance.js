const express = require('express');
const { query, withTransaction } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { withScope, forbidden, WRITERS } = require('../services/access');
const { sendTelegramMessage, sendSmsMessage } = require('../services/notifications');

const router = express.Router();

// GET /api/attendance/sheet?class_id=1&date=2026-12-01&session=morning
router.get('/sheet', authenticate, async (req, res) => {
  try {
    const classId = Number(req.query.class_id);
    const date = req.query.date || new Date().toISOString().slice(0, 10);
    const session = req.query.session || 'morning';

    if (!classId) {
      return res.status(400).json({ error: 'class_id is required' });
    }

    const result = await query(
      `SELECT s.id AS student_id, s.student_code, s.name_kh, s.name_en, s.gender, s.photo_url,
              s.parent_name, s.parent_phone, s.parent_telegram_chat_id,
              COALESCE(a.status, 'present') AS status,
              COALESCE(a.note, '') AS note,
              COALESCE(a.telegram_notified, false) AS telegram_notified,
              a.id AS attendance_id
       FROM students s
       LEFT JOIN attendance a
         ON a.student_id = s.id AND a.attendance_date = $2 AND a.session = $3
       WHERE s.class_id = $1 AND s.status = 'active'
       ORDER BY s.student_code ASC`,
      [classId, date, session]
    );

    res.json({
      class_id: classId,
      date,
      session,
      records: result.rows,
    });
  } catch (err) {
    console.error('[Attendance] sheet error:', err);
    res.status(500).json({ error: 'Failed to load attendance sheet' });
  }
});

// POST /api/attendance/mark — bulk mark attendance & notify parents of absent students via Telegram
router.post('/mark', authenticate, authorize(...WRITERS), withScope, async (req, res) => {
  try {
    const { class_id, date, session = 'morning', records = [], notify_parents = true } = req.body;
    if (!class_id || !date || !Array.isArray(records)) {
      return res.status(400).json({ error: 'class_id, date, and records are required' });
    }
    if (!req.scope.canMarkAttendance(Number(class_id))) {
      return forbidden(res);
    }

    const absentToNotify = [];

    await withTransaction(async (tx) => {
      for (const rec of records) {
        const status = ['present', 'absent', 'late', 'permission'].includes(rec.status)
          ? rec.status
          : 'present';
        await tx.query(
          `INSERT INTO attendance (student_id, class_id, attendance_date, session, status, note, marked_by, telegram_notified, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())
           ON CONFLICT (student_id, attendance_date, session)
           DO UPDATE SET status = EXCLUDED.status, note = EXCLUDED.note, marked_by = EXCLUDED.marked_by, updated_at = NOW()`,
          [rec.student_id, Number(class_id), date, session, status, rec.note || '', req.user.id, status === 'absent' && notify_parents]
        );
        if (status === 'absent') {
          absentToNotify.push(rec.student_id);
        }
      }
    });

    const notifications = [];
    if (notify_parents && absentToNotify.length > 0) {
      const studentsRes = await query(
        `SELECT s.id, s.name_kh, s.name_en, s.student_code, s.parent_phone, s.parent_telegram_chat_id, c.name AS class_name
         FROM students s
         LEFT JOIN classes c ON c.id = s.class_id
         WHERE s.id = ANY($1::int[])`,
        [absentToNotify]
      );

      for (const st of studentsRes.rows) {
        const msg =
          `🔔 សាលាឆ្លាត (Sala Smart)\n` +
          `ជូនដំណឹងអវត្តមាន៖ សិស្ស ${st.name_kh} (${st.name_en} - ថ្នាក់ ${st.class_name}) អវត្តមាននៅថ្ងៃ ${date} (${session === 'morning' ? 'ពេលព្រឹក' : 'ពេលរសៀល'})។\n` +
          `Absence Alert: Student ${st.name_en} (${st.class_name}) was marked ABSENT on ${date} (${session}).`;
        const tgRes = await sendTelegramMessage(st.parent_telegram_chat_id || st.parent_phone, msg, {
          type: 'absence_alert',
          student_id: st.id,
          date,
        });
        // Also log SMS placeholder if parent phone exists
        if (st.parent_phone) {
          await sendSmsMessage(st.parent_phone, `Sala Smart: ${st.name_en} (${st.class_name}) absent on ${date}.`, {
            type: 'absence_alert',
            student_id: st.id,
          });
        }
        notifications.push({ student: st.name_en, ...tgRes });
      }
    }

    res.json({
      ok: true,
      saved: records.length,
      absent_count: absentToNotify.length,
      notifications_sent: notifications.length,
      notifications,
    });
  } catch (err) {
    console.error('[Attendance] mark error:', err);
    res.status(500).json({ error: 'Failed to save attendance' });
  }
});

// GET /api/attendance/report?class_id=1&month=2026-12
router.get('/report', authenticate, async (req, res) => {
  try {
    const classId = req.query.class_id ? Number(req.query.class_id) : null;
    const month = req.query.month || new Date().toISOString().slice(0, 7); // YYYY-MM

    const dailySql = `
      SELECT a.attendance_date::text AS date,
             c.name AS class_name,
             COUNT(*) FILTER (WHERE a.status = 'present')::int AS present,
             COUNT(*) FILTER (WHERE a.status = 'absent')::int AS absent,
             COUNT(*) FILTER (WHERE a.status = 'late')::int AS late,
             COUNT(*) FILTER (WHERE a.status = 'permission')::int AS permission,
             COUNT(*)::int AS total
      FROM attendance a
      JOIN classes c ON c.id = a.class_id
      WHERE ($1::int IS NULL OR a.class_id = $1)
      GROUP BY a.attendance_date, c.name
      ORDER BY a.attendance_date DESC
      LIMIT 30
    `;

    const studentSql = `
      SELECT s.id, s.student_code, s.name_kh, s.name_en, c.name AS class_name,
             COUNT(*) FILTER (WHERE a.status = 'present')::int AS present,
             COUNT(*) FILTER (WHERE a.status = 'absent')::int AS absent,
             COUNT(*) FILTER (WHERE a.status = 'late')::int AS late,
             COUNT(*) FILTER (WHERE a.status = 'permission')::int AS permission,
             COUNT(a.id)::int AS total_days
      FROM students s
      LEFT JOIN classes c ON c.id = s.class_id
      LEFT JOIN attendance a ON a.student_id = s.id AND TO_CHAR(a.attendance_date, 'YYYY-MM') = $2
      WHERE s.status = 'active' AND ($1::int IS NULL OR s.class_id = $1)
      GROUP BY s.id, s.student_code, s.name_kh, s.name_en, c.name
      ORDER BY absent DESC, s.student_code ASC
    `;

    const [daily, byStudent] = await Promise.all([
      query(dailySql, [classId]),
      query(studentSql, [classId, month]),
    ]);

    res.json({
      month,
      daily: daily.rows,
      by_student: byStudent.rows,
    });
  } catch (err) {
    console.error('[Attendance] report error:', err);
    res.status(500).json({ error: 'Failed to load attendance report' });
  }
});

module.exports = router;
