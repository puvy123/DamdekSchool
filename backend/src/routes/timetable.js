const express = require('express');
const { query } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { autoGenerateTimetable } = require('../services/timetableGen');
const { currentAcademicYear } = require('../services/calendar');

const router = express.Router();

// GET /api/timetable?class_id=&teacher_id=&shift=
router.get('/', authenticate, async (req, res) => {
  try {
    const { class_id, teacher_id, shift } = req.query;
    const conditions = ['1=1'];
    const params = [];

    if (class_id) {
      params.push(Number(class_id));
      conditions.push(`tt.class_id = $${params.length}`);
    }
    if (teacher_id) {
      params.push(Number(teacher_id));
      conditions.push(`(tt.teacher_id = $${params.length} OR tt.substitute_teacher_id = $${params.length})`);
    }
    if (shift) {
      params.push(shift);
      conditions.push(`tt.shift = $${params.length}`);
    }

    const result = await query(
      `SELECT tt.*,
              c.name AS class_name, c.grade_level,
              sub.code AS subject_code, sub.name_kh AS subject_kh, sub.name_en AS subject_en,
              tc.name_kh AS teacher_kh, tc.name_en AS teacher_en,
              st.name_kh AS sub_teacher_kh, st.name_en AS sub_teacher_en
       FROM timetable tt
       JOIN classes c ON c.id = tt.class_id
       JOIN subjects sub ON sub.id = tt.subject_id
       JOIN teachers tc ON tc.id = tt.teacher_id
       LEFT JOIN teachers st ON st.id = tt.substitute_teacher_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY tt.shift ASC, tt.day_of_week ASC, tt.period_number ASC`,
      params
    );

    res.json({ entries: result.rows });
  } catch (err) {
    console.error('[Timetable] get error:', err);
    res.status(500).json({ error: 'Failed to load timetable' });
  }
});

// POST /api/timetable/auto-generate — conflict-free schedule generation
router.post('/auto-generate', authenticate, authorize('admin'), async (req, res) => {
  try {
    const result = await autoGenerateTimetable(req.body.academic_year || currentAcademicYear());
    res.json({ ok: true, count: result.count, unplaced: result.unplaced });
  } catch (err) {
    console.error('[Timetable] generate error:', err);
    res.status(500).json({ error: 'Failed to generate timetable' });
  }
});

// PATCH /api/timetable/:id/substitute — assign or clear substitute teacher with conflict check
router.patch('/:id/substitute', authenticate, authorize('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const subTeacherId = req.body.substitute_teacher_id ? Number(req.body.substitute_teacher_id) : null;

    const slotRes = await query('SELECT * FROM timetable WHERE id = $1', [id]);
    if (!slotRes.rows.length) {
      return res.status(404).json({ error: 'Timetable slot not found' });
    }
    const slot = slotRes.rows[0];

    if (subTeacherId) {
      const conflict = await query(
        `SELECT tt.id, c.name AS class_name FROM timetable tt
         JOIN classes c ON c.id = tt.class_id
         WHERE tt.id <> $1
           AND tt.day_of_week = $2 AND tt.shift = $3 AND tt.period_number = $4
           AND (tt.teacher_id = $5 OR tt.substitute_teacher_id = $5)`,
        [id, slot.day_of_week, slot.shift, slot.period_number, subTeacherId]
      );
      if (conflict.rows.length > 0) {
        return res.status(409).json({
          error: `Teacher conflict: already teaching class ${conflict.rows[0].class_name} in this period`,
          error_kh: `គ្រូជាប់បង្រៀនថ្នាក់ ${conflict.rows[0].class_name} នៅម៉ោងនេះហើយ`,
        });
      }
    }

    const updated = await query(
      'UPDATE timetable SET substitute_teacher_id = $1 WHERE id = $2 RETURNING *',
      [subTeacherId, id]
    );
    res.json({ entry: updated.rows[0] });
  } catch (err) {
    console.error('[Timetable] substitute error:', err);
    res.status(500).json({ error: 'Failed to assign substitute teacher' });
  }
});

module.exports = router;
