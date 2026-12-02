const express = require('express');
const { query } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { sendTelegramMessage, sendSmsMessage } = require('../services/notifications');

const router = express.Router();

// GET /api/fees
router.get('/', authenticate, async (req, res) => {
  try {
    const { status, class_id, student_id } = req.query;
    const conditions = ['1=1'];
    const params = [];

    // Only the School Administrator sees all fees; parents see their children's; students see their own.
    if (req.user.role === 'parent') {
      params.push(req.user.id);
      conditions.push(`f.student_id IN (
        SELECT ps.student_id FROM parent_students ps JOIN parents p ON p.id = ps.parent_id WHERE p.user_id = $${params.length})`);
    } else if (req.user.role === 'student') {
      params.push(req.user.id);
      conditions.push(`s.user_id = $${params.length}`);
    } else if (req.user.role !== 'admin') {
      return res.status(403).json({
        error: 'You do not have permission for this action',
        error_kh: 'អ្នកមិនមានសិទ្ធិធ្វើសកម្មភាពនេះទេ',
      });
    }

    if (status) {
      params.push(status);
      conditions.push(`f.status = $${params.length}`);
    }
    if (class_id) {
      params.push(Number(class_id));
      conditions.push(`s.class_id = $${params.length}`);
    }
    if (student_id) {
      params.push(Number(student_id));
      conditions.push(`f.student_id = $${params.length}`);
    }

    const result = await query(
      `SELECT f.*, s.student_code, s.name_kh AS student_kh, s.name_en AS student_en,
              s.parent_name, s.parent_phone, c.name AS class_name
       FROM fees f
       JOIN students s ON s.id = f.student_id
       LEFT JOIN classes c ON c.id = s.class_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY CASE f.status WHEN 'overdue' THEN 1 WHEN 'pending' THEN 2 WHEN 'partial' THEN 3 ELSE 4 END, f.due_date ASC`,
      params
    );

    const summary = result.rows.reduce(
      (acc, r) => {
        acc.total_billed += Number(r.amount || 0);
        acc.total_collected += Number(r.paid_amount || 0);
        acc[r.status] = (acc[r.status] || 0) + 1;
        return acc;
      },
      { total_billed: 0, total_collected: 0, paid: 0, pending: 0, partial: 0, overdue: 0 }
    );

    res.json({ fees: result.rows, summary });
  } catch (err) {
    console.error('[Fees] list error:', err);
    res.status(500).json({ error: 'Failed to load fees' });
  }
});

// POST /api/fees — create fee invoice
router.post('/', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { student_id, title_kh, title_en, fee_type = 'registration', amount, currency = 'USD', due_date, notes } = req.body;
    if (!student_id || !title_en || !amount) {
      return res.status(400).json({ error: 'student_id, title, and amount are required' });
    }
    const result = await query(
      `INSERT INTO fees (student_id, title_kh, title_en, fee_type, amount, currency, due_date, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [Number(student_id), title_kh || title_en, title_en, fee_type, Number(amount), currency, due_date || new Date().toISOString().slice(0, 10), notes || '']
    );
    res.status(201).json({ fee: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create fee' });
  }
});

// POST /api/fees/:id/pay — record payment (Cash / KHQR / ABA / Wing placeholder) & issue receipt
router.post('/:id/pay', authenticate, authorize('admin', 'parent'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { amount, payment_method = 'khqr' } = req.body;
    const feeRes = await query('SELECT * FROM fees WHERE id = $1', [id]);
    if (!feeRes.rows.length) return res.status(404).json({ error: 'Fee invoice not found' });

    const fee = feeRes.rows[0];
    const payAmount = amount ? Number(amount) : Number(fee.amount) - Number(fee.paid_amount);
    const newPaid = Math.min(Number(fee.amount), Number(fee.paid_amount) + Math.max(0, payAmount));
    const newStatus = newPaid >= Number(fee.amount) ? 'paid' : newPaid > 0 ? 'partial' : fee.status;
    const receipt = fee.receipt_number || `RCP-${new Date().getFullYear()}-${String(id).padStart(4, '0')}`;

    const updated = await query(
      `UPDATE fees
       SET paid_amount = $1, status = $2, payment_method = $3, receipt_number = $4, paid_at = NOW()
       WHERE id = $5 RETURNING *`,
      [newPaid, newStatus, payment_method, receipt, id]
    );

    res.json({
      fee: updated.rows[0],
      gateway_reference: `${String(payment_method).toUpperCase()}-DEMO-${Date.now()}`,
    });
  } catch (err) {
    console.error('[Fees] pay error:', err);
    res.status(500).json({ error: 'Failed to process payment' });
  }
});

// POST /api/fees/:id/remind — send payment reminder via Telegram & SMS placeholder
router.post('/:id/remind', authenticate, authorize('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const r = await query(
      `SELECT f.*, s.name_kh, s.name_en, s.parent_phone, s.parent_telegram_chat_id
       FROM fees f JOIN students s ON s.id = f.student_id WHERE f.id = $1`,
      [id]
    );
    if (!r.rows.length) return res.status(404).json({ error: 'Fee not found' });
    const fee = r.rows[0];
    const remaining = (Number(fee.amount) - Number(fee.paid_amount)).toFixed(2);
    const msg =
      `💰 សាលាឆ្លាត (Sala Smart) - រំលឹកការបង់ប្រាក់\n` +
      `សិស្ស៖ ${fee.name_kh} (${fee.name_en})\n` +
      `បរិយាយ៖ ${fee.title_kh}\n` +
      `ទឹកប្រាក់នៅសល់៖ $${remaining} (កាលបរិច្ឆេទផុតកំណត់៖ ${String(fee.due_date).slice(0, 10)})\n` +
      `អាចបង់តាម KHQR / ABA / Wing។`;

    await sendTelegramMessage(fee.parent_telegram_chat_id || fee.parent_phone, msg, { type: 'fee_reminder', fee_id: id });
    if (fee.parent_phone) {
      await sendSmsMessage(fee.parent_phone, `Sala Smart Fee Reminder: $${remaining} due for ${fee.name_en}.`, { type: 'fee_reminder', fee_id: id });
    }
    await query('UPDATE fees SET reminder_sent_at = NOW() WHERE id = $1', [id]);

    res.json({ ok: true, message: 'Reminder sent via Telegram & SMS' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to send reminder' });
  }
});

module.exports = router;
