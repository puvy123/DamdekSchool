const express = require('express');
const { query } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { sendTelegramMessage } = require('../services/notifications');

const router = express.Router();

// GET /api/announcements
router.get('/', authenticate, async (req, res) => {
  try {
    const { category } = req.query;
    const result = await query(
      `SELECT a.*, u.full_name_kh AS author_kh, u.full_name_en AS author_en
       FROM announcements a
       LEFT JOIN users u ON u.id = a.created_by
       ${category ? 'WHERE a.category = $1' : ''}
       ORDER BY a.event_date ASC NULLS LAST, a.created_at DESC`,
      category ? [category] : []
    );
    res.json({ announcements: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load announcements' });
  }
});

// POST /api/announcements
router.post('/', authenticate, authorize('admin', 'academic_director', 'department_head', 'teacher'), async (req, res) => {
  try {
    const {
      title_kh, title_en, content_kh, content_en,
      category = 'general', event_date, push_telegram = false,
    } = req.body;

    if (!title_kh && !title_en) {
      return res.status(400).json({ error: 'Title is required' });
    }

    const result = await query(
      `INSERT INTO announcements (title_kh, title_en, content_kh, content_en, category, event_date, push_telegram, telegram_sent_at, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [
        title_kh || title_en,
        title_en || title_kh,
        content_kh || content_en || '',
        content_en || content_kh || '',
        category,
        event_date || null,
        Boolean(push_telegram),
        push_telegram ? new Date().toISOString() : null,
        req.user.id,
      ]
    );

    let telegramResult = null;
    if (push_telegram) {
      const text =
        `📢 សាលាឆ្លាត (Sala Smart)\n` +
        `${title_kh || title_en}\n${title_en || ''}\n\n` +
        `${content_kh || content_en || ''}` +
        (event_date ? `\n📅 ${event_date}` : '');
      telegramResult = await sendTelegramMessage(null, text, {
        type: 'announcement',
        announcement_id: result.rows[0].id,
      });
    }

    res.status(201).json({ announcement: result.rows[0], telegram: telegramResult });
  } catch (err) {
    console.error('[Announcements] create error:', err);
    res.status(500).json({ error: 'Failed to create announcement' });
  }
});

// DELETE /api/announcements/:id
router.delete('/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    await query('DELETE FROM announcements WHERE id = $1', [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete announcement' });
  }
});

module.exports = router;
