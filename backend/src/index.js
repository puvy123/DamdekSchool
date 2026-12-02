const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { initSchema, query } = require('./db');
const { seedDatabase } = require('./db/seed');
const { sendTelegramMessage } = require('./services/notifications');
const { authenticate } = require('./middleware/auth');

const authRoutes = require('./routes/auth');
const dashboardRoutes = require('./routes/dashboard');
const studentRoutes = require('./routes/students');
const attendanceRoutes = require('./routes/attendance');
const gradeRoutes = require('./routes/grades');
const examRoutes = require('./routes/exams');
const timetableRoutes = require('./routes/timetable');
const teacherRoutes = require('./routes/teachers');
const feeRoutes = require('./routes/fees');
const announcementRoutes = require('./routes/announcements');
const portalRoutes = require('./routes/portal');
const reportRoutes = require('./routes/reports');

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true }));

// Static uploads directory
const uploadsPath = path.resolve(__dirname, '../uploads');
fs.mkdirSync(uploadsPath, { recursive: true });
app.use('/uploads', express.static(uploadsPath));

// Health check
app.get('/api/health', async (req, res) => {
  try {
    await query('SELECT 1');
    res.json({ ok: true, app: 'Sala Smart (សាលាឆ្លាត)', time: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Ensure first-boot seeding finishes before serving data endpoints, while keeping /api/health responsive
let seedingPromise = null;
app.use('/api', async (req, res, next) => {
  if (req.path === '/health' || !seedingPromise) return next();
  try {
    await seedingPromise;
    next();
  } catch (err) {
    next(err);
  }
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/grades', gradeRoutes);
app.use('/api/exams', examRoutes);
app.use('/api/timetable', timetableRoutes);
app.use('/api/teachers', teacherRoutes);
app.use('/api/fees', feeRoutes);
app.use('/api/announcements', announcementRoutes);
app.use('/api/portal', portalRoutes);
app.use('/api/reports', reportRoutes);

// Telegram test endpoint from Settings
app.post('/api/notifications/test-telegram', authenticate, async (req, res) => {
  try {
    const chatId = req.body.chat_id || req.user.telegram_chat_id || 'demo_test_chat';
    const result = await sendTelegramMessage(
      chatId,
      `✅ សាលាឆ្លាត (Sala Smart) Telegram Test\nSent by ${req.user.full_name_en} at ${new Date().toLocaleString()}`,
      { type: 'test' }
    );
    res.json({ ok: true, result });
  } catch (err) {
    res.status(500).json({ error: 'Telegram test failed' });
  }
});

// Serve built frontend in production if dist exists
const frontendDist = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

async function start() {
  try {
    await initSchema();
    const cnt = await query('SELECT COUNT(*)::int AS c FROM users');
    if (cnt.rows[0].c === 0) {
      seedingPromise = seedDatabase({ close: false })
        .catch((err) => {
          console.error('[Seed] Initial seed failed:', err);
          throw err;
        })
        .finally(() => {
          seedingPromise = null;
        });
    }
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`\n========================================`);
      console.log(`  Sala Smart (សាលាឆ្លាត) API running!`);
      console.log(`  URL: http://localhost:${PORT}`);
      console.log(`========================================\n`);
    });
  } catch (err) {
    console.error('[Server] Startup failed:', err);
    process.exit(1);
  }
}

if (require.main === module) {
  start();
}

module.exports = app;
