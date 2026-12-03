const express = require('express');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { query, withTransaction } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { withScope } = require('../services/access');
const {
  createSpreadsheetUpload,
  pickField,
  readSpreadsheetRows,
  sendWorkbook,
  normalizeDateValue,
} = require('../services/spreadsheet');

const router = express.Router();

const uploadDir = path.resolve(__dirname, '../../uploads/students');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, uploadDir),
  filename: (_, file, cb) => {
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${safe}`);
  },
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });
const memoryUpload = createSpreadsheetUpload();

// GET /api/students
router.get('/', authenticate, withScope, async (req, res) => {
  try {
    const { search, class_id, grade_level, track_id, dept_code } = req.query;
    const conditions = ["s.status = 'active'"];
    const params = [];

    if (!req.scope.all && ['teacher', 'department_head'].includes(req.user.role)) {
      const ids = req.scope.anyClassIds() || [];
      params.push(ids.length ? ids : [-1]);
      conditions.push(`s.class_id = ANY($${params.length}::int[])`);
    }
    if (search) {
      params.push(`%${search}%`);
      conditions.push(`(s.name_kh ILIKE $${params.length} OR s.name_en ILIKE $${params.length} OR s.student_code ILIKE $${params.length} OR s.parent_phone ILIKE $${params.length})`);
    }
    if (class_id) {
      params.push(Number(class_id));
      conditions.push(`s.class_id = $${params.length}`);
    }
    if (grade_level) {
      params.push(Number(grade_level));
      conditions.push(`s.grade_level = $${params.length}`);
    }
    if (track_id) {
      params.push(Number(track_id));
      conditions.push(`s.track_id = $${params.length}`);
    }
    if (dept_code) {
      params.push(String(dept_code).toUpperCase());
      conditions.push(`t.code = $${params.length}`);
    }

    const sql = `
      SELECT s.*, c.name AS class_name, c.shift, c.section,
             t.code AS track_code, t.name_kh AS track_name_kh, t.name_en AS track_name_en
      FROM students s
      LEFT JOIN classes c ON c.id = s.class_id
      LEFT JOIN tracks t ON t.id = s.track_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY s.grade_level ASC, c.name ASC, s.student_code ASC
    `;
    const result = await query(sql, params);
    res.json({ students: result.rows });
  } catch (err) {
    console.error('[Students] list error:', err);
    res.status(500).json({ error: 'Failed to load students' });
  }
});

// GET /api/students/export/excel
router.get('/export/excel', authenticate, authorize('admin', 'academic_director', 'department_head', 'teacher'), async (req, res) => {
  try {
    const result = await query(
      `SELECT s.student_code AS "Student Code", s.name_kh AS "Khmer Name", s.name_en AS "English Name",
              s.gender AS "Gender", s.dob::text AS "DOB", s.grade_level AS "Grade",
              c.name AS "Class", t.name_en AS "Track",
              s.parent_name AS "Parent Name", s.parent_phone AS "Parent Phone", s.address AS "Address"
       FROM students s
       LEFT JOIN classes c ON c.id = s.class_id
       LEFT JOIN tracks t ON t.id = s.track_id
       WHERE s.status = 'active'
       ORDER BY s.student_code ASC`
    );

    sendWorkbook(res, 'sala-smart-students.xlsx', [{ name: 'Students', rows: result.rows }]);
  } catch (err) {
    console.error('[Students] excel export error:', err);
    res.status(500).json({ error: 'Failed to export Excel' });
  }
});

// GET /api/students/template/excel
router.get('/template/excel', authenticate, (req, res) => {
  const sample = [
    {
      student_code: 'ST7A99',
      name_kh: 'សុខ ចាន់ណា',
      name_en: 'Sok Channa',
      gender: 'F',
      dob: '2013-05-15',
      class_name: '7A',
      parent_name: 'Mr. Sok',
      parent_phone: '012999888',
      address: 'Damdeak, Sot Nikum, Siem Reap',
    },
    {
      student_code: 'ST11D99',
      name_kh: 'ចាន់ វិចិត្រ',
      name_en: 'Chan Vichet',
      gender: 'M',
      dob: '2009-08-22',
      class_name: '11D',
      parent_name: 'Mrs. Chan',
      parent_phone: '012888777',
      address: 'Damdeak, Sot Nikum, Siem Reap',
    },
  ];
  sendWorkbook(res, 'students-import-template.xlsx', [{ name: 'Template', rows: sample }]);
});

function parseStudentRows(rows, classes, tracks) {
  const classMap = new Map(classes.map((c) => [c.name.toUpperCase(), c]));
  const trackById = new Map(tracks.map((t) => [t.id, t]));
  const defaultClass = classMap.get('7A') || classes[0] || null;

  return rows.map((r, idx) => {
    const errors = [];
    const code = String(pickField(r, ['student_code', 'Student Code', 'code', 'អត្តលេខ']) || '').trim();
    const rawKh = String(pickField(r, ['name_kh', 'Khmer Name', 'ឈ្មោះភាសាខ្មែរ']) || '').trim();
    const rawEn = String(pickField(r, ['name_en', 'English Name', 'ឈ្មោះភាសាអង់គ្លេស']) || '').trim();
    const nameKh = rawKh || rawEn;
    const nameEn = rawEn || rawKh;

    if (!code) errors.push('Missing student_code');
    if (!nameEn) errors.push('Missing student name');

    const rawClass = String(pickField(r, ['class_name', 'Class', 'ថ្នាក់']) || '').trim().toUpperCase();
    const cls = rawClass ? classMap.get(rawClass) : defaultClass;
    if (rawClass && !cls) {
      errors.push(`Unknown class "${rawClass}" (use 7A-12E)`);
    }
    const trk = cls ? trackById.get(cls.track_id) : tracks[0];

    const rawGender = String(pickField(r, ['gender', 'Gender', 'ភេទ']) || 'M').trim().toUpperCase();
    const gender = rawGender.startsWith('F') || rawGender.startsWith('ស') ? 'F' : 'M';
    const dob = normalizeDateValue(pickField(r, ['dob', 'DOB', 'date_of_birth', 'ថ្ងៃខែឆ្នាំកំណើត']), '2010-01-01');

    return {
      row_number: idx + 2,
      valid: errors.length === 0,
      errors,
      student_code: code,
      name_kh: nameKh,
      name_en: nameEn,
      gender,
      dob,
      grade_level: cls ? cls.grade_level : 7,
      class_id: cls?.id || null,
      class_name: cls?.name || rawClass || '',
      track_id: trk?.id || null,
      track_code: trk?.code || '',
      parent_name: String(pickField(r, ['parent_name', 'Parent Name']) || '').trim(),
      parent_phone: String(pickField(r, ['parent_phone', 'Parent Phone']) || '').trim(),
      address: String(pickField(r, ['address', 'Address', 'អាសយដ្ឋាន']) || 'Damdeak, Siem Reap').trim(),
    };
  });
}

async function upsertParsedStudents(validRows) {
  const pwHash = await bcrypt.hash('password123', 10);
  let imported = 0;
  const errors = [];

  await withTransaction(async (tx) => {
    for (const r of validRows) {
      const uRes = await tx.query(
        `INSERT INTO users (username, password_hash, role, full_name_kh, full_name_en)
         VALUES ($1,$2,'student',$3,$4)
         ON CONFLICT (username) DO UPDATE SET full_name_kh = EXCLUDED.full_name_kh, full_name_en = EXCLUDED.full_name_en, is_active = TRUE
         RETURNING id`,
        [r.student_code.toLowerCase(), pwHash, r.name_kh, r.name_en]
      );
      await tx.query(
        `INSERT INTO students (
           user_id, student_code, name_kh, name_en, gender, dob, grade_level,
           class_id, track_id, parent_name, parent_phone, address, status
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'active')
         ON CONFLICT (student_code) DO UPDATE SET
           name_kh = EXCLUDED.name_kh,
           name_en = EXCLUDED.name_en,
           gender = EXCLUDED.gender,
           dob = EXCLUDED.dob,
           grade_level = EXCLUDED.grade_level,
           class_id = EXCLUDED.class_id,
           track_id = EXCLUDED.track_id,
           parent_name = EXCLUDED.parent_name,
           parent_phone = EXCLUDED.parent_phone,
           address = EXCLUDED.address,
           status = 'active'`,
        [
          uRes.rows[0].id,
          r.student_code,
          r.name_kh,
          r.name_en,
          r.gender,
          r.dob,
          r.grade_level,
          r.class_id,
          r.track_id,
          r.parent_name,
          r.parent_phone,
          r.address,
        ]
      );
      imported++;
    }
  });

  return { imported, errors };
}

// POST /api/students/import-preview — parse & validate Excel/CSV before importing
router.post('/import-preview', authenticate, authorize('admin'), memoryUpload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please upload an Excel (.xlsx/.xls) or CSV file' });
    }
    const rawRows = readSpreadsheetRows(req.file.buffer);
    const [classesRes, tracksRes] = await Promise.all([query('SELECT * FROM classes'), query('SELECT * FROM tracks')]);
    const parsed = parseStudentRows(rawRows, classesRes.rows, tracksRes.rows);
    const validCount = parsed.filter((r) => r.valid).length;
    res.json({
      total: parsed.length,
      valid_count: validCount,
      error_count: parsed.length - validCount,
      rows: parsed,
    });
  } catch (err) {
    console.error('[Students] import preview error:', err);
    res.status(500).json({ error: 'Failed to read spreadsheet file' });
  }
});

// POST /api/students/import-commit — commit validated rows from preview
router.post('/import-commit', authenticate, authorize('admin'), async (req, res) => {
  try {
    const incoming = Array.isArray(req.body.rows) ? req.body.rows : [];
    const [classesRes, tracksRes] = await Promise.all([query('SELECT * FROM classes'), query('SELECT * FROM tracks')]);
    const revalidated = parseStudentRows(incoming, classesRes.rows, tracksRes.rows);
    const validRows = revalidated.filter((r) => r.valid);
    if (!validRows.length) {
      return res.status(400).json({ error: 'No valid student rows to import' });
    }
    const { imported } = await upsertParsedStudents(validRows);
    res.json({ imported, skipped: revalidated.length - validRows.length, total: revalidated.length });
  } catch (err) {
    console.error('[Students] import commit error:', err);
    res.status(500).json({ error: 'Failed to save imported students' });
  }
});

// POST /api/students/import — direct import from Excel (.xlsx / .xls / .csv)
router.post('/import', authenticate, authorize('admin'), memoryUpload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please upload an Excel or CSV file' });
    }
    const rawRows = readSpreadsheetRows(req.file.buffer);
    const [classesRes, tracksRes] = await Promise.all([query('SELECT * FROM classes'), query('SELECT * FROM tracks')]);
    const parsed = parseStudentRows(rawRows, classesRes.rows, tracksRes.rows);
    const validRows = parsed.filter((r) => r.valid);
    const errors = parsed
      .filter((r) => !r.valid)
      .map((r) => ({ row: r.row_number, code: r.student_code, message: r.errors.join('; ') }));

    const { imported } = validRows.length ? await upsertParsedStudents(validRows) : { imported: 0 };
    res.json({ imported, total: parsed.length, errors });
  } catch (err) {
    console.error('[Students] import error:', err);
    res.status(500).json({ error: 'Failed to import file' });
  }
});

// POST /api/students
router.post('/', authenticate, authorize('admin'), async (req, res) => {
  try {
    const {
      student_code, name_kh, name_en, gender, dob, grade_level,
      class_id, track_id, parent_name, parent_phone, parent_telegram_chat_id, address, photo_url,
    } = req.body;

    if (!student_code || !name_kh || !name_en) {
      return res.status(400).json({ error: 'Student code, Khmer name, and English name are required' });
    }

    // Derive grade_level and track_id from chosen class so Science/Social/General rule is always enforced
    let resolvedGrade = Number(grade_level || 7);
    let resolvedTrack = track_id ? Number(track_id) : null;
    if (class_id) {
      const clsRow = (await query('SELECT grade_level, track_id FROM classes WHERE id = $1', [Number(class_id)])).rows[0];
      if (clsRow) {
        resolvedGrade = clsRow.grade_level;
        resolvedTrack = clsRow.track_id;
      }
    }

    const pwHash = await bcrypt.hash('password123', 10);
    const uRes = await query(
      `INSERT INTO users (username, password_hash, role, full_name_kh, full_name_en)
       VALUES ($1,$2,'student',$3,$4) RETURNING id`,
      [student_code.toLowerCase(), pwHash, name_kh, name_en]
    );

    const stRes = await query(
      `INSERT INTO students (
         user_id, student_code, name_kh, name_en, gender, dob, photo_url,
         grade_level, class_id, track_id, parent_name, parent_phone, parent_telegram_chat_id, address
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
      [
        uRes.rows[0].id, student_code, name_kh, name_en, gender || 'M', dob || '2011-01-01',
        photo_url || null, resolvedGrade, class_id ? Number(class_id) : null,
        resolvedTrack, parent_name || '', parent_phone || '',
        parent_telegram_chat_id || null, address || '',
      ]
    );

    res.status(201).json({ student: stRes.rows[0] });
  } catch (err) {
    console.error('[Students] create error:', err);
    res.status(400).json({ error: err.message || 'Could not create student' });
  }
});

// PUT /api/students/:id
router.put('/:id', authenticate, authorize('admin', 'department_head', 'teacher'), async (req, res) => {
  try {
    const {
      name_kh, name_en, gender, dob, grade_level, class_id, track_id,
      parent_name, parent_phone, parent_telegram_chat_id, address, photo_url,
    } = req.body;

    const result = await query(
      `UPDATE students
       SET name_kh = COALESCE($1, name_kh),
           name_en = COALESCE($2, name_en),
           gender = COALESCE($3, gender),
           dob = COALESCE($4, dob),
           grade_level = COALESCE($5, grade_level),
           class_id = COALESCE($6, class_id),
           track_id = COALESCE($7, track_id),
           parent_name = COALESCE($8, parent_name),
           parent_phone = COALESCE($9, parent_phone),
           parent_telegram_chat_id = COALESCE($10, parent_telegram_chat_id),
           address = COALESCE($11, address),
           photo_url = COALESCE($12, photo_url)
       WHERE id = $13
       RETURNING *`,
      [
        name_kh, name_en, gender, dob, grade_level ? Number(grade_level) : null,
        class_id ? Number(class_id) : null, track_id ? Number(track_id) : null,
        parent_name, parent_phone, parent_telegram_chat_id, address, photo_url, Number(req.params.id),
      ]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: 'Student not found' });
    }
    res.json({ student: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update student' });
  }
});

// POST /api/students/:id/documents — upload birth certificate / previous school record / photo
router.post('/:id/documents', authenticate, authorize('admin', 'teacher'), upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    const docType = req.body.doc_type || 'document';
    const fileUrl = `/uploads/students/${req.file.filename}`;

    if (docType === 'photo') {
      const r = await query('UPDATE students SET photo_url = $1 WHERE id = $2 RETURNING *', [
        fileUrl,
        Number(req.params.id),
      ]);
      return res.json({ student: r.rows[0], file_url: fileUrl });
    }

    const existing = await query('SELECT documents FROM students WHERE id = $1', [Number(req.params.id)]);
    if (!existing.rows.length) return res.status(404).json({ error: 'Student not found' });

    const docs = Array.isArray(existing.rows[0].documents) ? existing.rows[0].documents : [];
    docs.push({
      name: req.file.originalname,
      type: docType,
      url: fileUrl,
      uploaded_at: new Date().toISOString().slice(0, 10),
    });

    const updated = await query('UPDATE students SET documents = $1::jsonb WHERE id = $2 RETURNING *', [
      JSON.stringify(docs),
      Number(req.params.id),
    ]);
    res.json({ student: updated.rows[0], documents: docs });
  } catch (err) {
    console.error('[Students] upload error:', err);
    res.status(500).json({ error: 'Failed to upload document' });
  }
});

// DELETE /api/students/:id
router.delete('/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    await query("UPDATE students SET status = 'inactive' WHERE id = $1", [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete student' });
  }
});

module.exports = router;
