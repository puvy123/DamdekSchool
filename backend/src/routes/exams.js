const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const XLSX = require('xlsx');
const mammoth = require('mammoth');
const { query, withTransaction } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

const questionImgDir = path.resolve(__dirname, '../../uploads/questions');
fs.mkdirSync(questionImgDir, { recursive: true });

const imgUpload = multer({
  storage: multer.diskStorage({
    destination: (_, __, cb) => cb(null, questionImgDir),
    filename: (_, file, cb) => cb(null, `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`),
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
});

const memUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

const VALID_TYPES = [
  'single_choice', 'multiple_choice', 'true_false', 'fill_blank', 'short_answer', 'essay', 'image_question',
];
const VALID_DIFFS = ['easy', 'medium', 'hard'];

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Parse copy-paste plain text or Word extracted text into structured question rows.
 * Supported format:
 *   Q: What is 2+2?
 *   A) 3
 *   B) 4
 *   C) 5
 *   D) 6
 *   Answer: B
 *   Type: single_choice (optional)
 *   Chapter: Chapter 1 (optional)
 *   Difficulty: easy (optional)
 *   Points: 10 (optional)
 */
function parseQuestionsFromText(rawText) {
  const blocks = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  return blocks.map((block, idx) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    let prompt = '';
    const options = [];
    let answer = '';
    let type = '';
    let chapter = 'Chapter 1';
    let difficulty = 'medium';
    let points = 10;

    for (const line of lines) {
      if (/^(Q\d*|Question|\d+[\.\)])\s*[:\-]?\s*/i.test(line) && !prompt) {
        prompt = line.replace(/^(Q\d*|Question|\d+[\.\)])\s*[:\-]?\s*/i, '').trim();
      } else if (/^[A-D][\.\)]\s+/i.test(line)) {
        const key = line[0].toUpperCase();
        options.push({ option_key: key, text_kh: line.slice(2).trim(), text_en: line.slice(2).trim(), is_correct: false });
      } else if (/^(Answer|Ans|ចម្លើយ)\s*[:\-]/i.test(line)) {
        answer = line.replace(/^(Answer|Ans|ចម្លើយ)\s*[:\-]\s*/i, '').trim();
      } else if (/^(Type|ប្រភេទ)\s*[:\-]/i.test(line)) {
        type = line.replace(/^(Type|ប្រភេទ)\s*[:\-]\s*/i, '').trim().toLowerCase();
      } else if (/^(Chapter|ជំពូក)\s*[:\-]/i.test(line)) {
        chapter = line.replace(/^(Chapter|ជំពូក)\s*[:\-]\s*/i, '').trim();
      } else if (/^(Difficulty|កម្រិត)\s*[:\-]/i.test(line)) {
        difficulty = line.replace(/^(Difficulty|កម្រិត)\s*[:\-]\s*/i, '').trim().toLowerCase();
      } else if (/^(Points|ពិន្ទុ)\s*[:\-]/i.test(line)) {
        points = Number(line.replace(/^(Points|ពិន្ទុ)\s*[:\-]\s*/i, '').trim()) || 10;
      } else if (!prompt) {
        prompt = line;
      }
    }

    if (!type) {
      if (options.length === 2 && /true|false|ត្រូវ|ខុស/i.test(options[0].text_en)) {
        type = 'true_false';
      } else if (options.length >= 2) {
        type = answer.includes(',') ? 'multiple_choice' : 'single_choice';
      } else if (answer) {
        type = 'short_answer';
      } else {
        type = 'essay';
      }
    }

    const answerKeys = answer.split(',').map((a) => a.trim().toUpperCase()).filter(Boolean);
    options.forEach((o) => {
      o.is_correct = answerKeys.includes(o.option_key);
    });

    return validateParsedQuestion({
      row_number: idx + 1,
      prompt_kh: prompt,
      prompt_en: prompt,
      question_type: type,
      chapter,
      difficulty,
      points,
      correct_answer: answer,
      options,
    });
  });
}

function validateParsedQuestion(item) {
  const errors = [];
  if (!item.prompt_en && !item.prompt_kh) {
    errors.push('Question prompt is empty');
  }
  if (!VALID_TYPES.includes(item.question_type)) {
    errors.push(`Invalid question_type "${item.question_type}"`);
  }
  if (!VALID_DIFFS.includes(item.difficulty)) {
    errors.push(`Invalid difficulty "${item.difficulty}" (use easy/medium/hard)`);
  }
  if (['single_choice', 'multiple_choice', 'true_false', 'image_question'].includes(item.question_type)) {
    if (!item.options || item.options.length < 2) {
      errors.push('At least 2 options (A, B, ...) are required');
    } else if (!item.options.some((o) => o.is_correct)) {
      errors.push('No correct answer marked (e.g. Answer: B)');
    }
  }
  if (['fill_blank', 'short_answer'].includes(item.question_type) && !item.correct_answer) {
    errors.push('Correct answer text is required for fill_blank / short_answer');
  }
  if (!item.points || Number(item.points) <= 0) {
    errors.push('Points must be greater than 0');
  }
  return { ...item, valid: errors.length === 0, errors };
}

// ============================================================================
// QUESTION BANK & IMPORTER
// ============================================================================

// GET /api/exams/questions
router.get('/questions', authenticate, authorize('admin', 'academic_director', 'department_head', 'teacher'), async (req, res) => {
  try {
    const { subject_id, grade_level, track_id, chapter, difficulty, question_type } = req.query;
    const conditions = ['1=1'];
    const params = [];

    if (subject_id) { params.push(Number(subject_id)); conditions.push(`q.subject_id = $${params.length}`); }
    if (grade_level) { params.push(Number(grade_level)); conditions.push(`q.grade_level = $${params.length}`); }
    if (track_id) { params.push(Number(track_id)); conditions.push(`q.track_id = $${params.length}`); }
    if (chapter) { params.push(`%${chapter}%`); conditions.push(`q.chapter ILIKE $${params.length}`); }
    if (difficulty) { params.push(difficulty); conditions.push(`q.difficulty = $${params.length}`); }
    if (question_type) { params.push(question_type); conditions.push(`q.question_type = $${params.length}`); }

    const qRes = await query(
      `SELECT q.*, s.name_kh AS subject_kh, s.name_en AS subject_en, t.name_kh AS track_kh, t.name_en AS track_en
       FROM questions q
       JOIN subjects s ON s.id = q.subject_id
       LEFT JOIN tracks t ON t.id = q.track_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY q.id DESC`,
      params
    );

    const qIds = qRes.rows.map((r) => r.id);
    let optsByQ = new Map();
    if (qIds.length) {
      const oRes = await query(
        'SELECT * FROM question_options WHERE question_id = ANY($1::int[]) ORDER BY sort_order ASC',
        [qIds]
      );
      oRes.rows.forEach((o) => {
        if (!optsByQ.has(o.question_id)) optsByQ.set(o.question_id, []);
        optsByQ.get(o.question_id).push(o);
      });
    }

    const questions = qRes.rows.map((q) => ({ ...q, options: optsByQ.get(q.id) || [] }));
    res.json({ questions });
  } catch (err) {
    console.error('[Exams] questions list error:', err);
    res.status(500).json({ error: 'Failed to load question bank' });
  }
});

// POST /api/exams/questions/upload-image
router.post('/questions/upload-image', authenticate, authorize('admin', 'department_head', 'teacher'), imgUpload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No image file uploaded' });
  res.json({ image_url: `/uploads/questions/${req.file.filename}` });
});

// POST /api/exams/questions — create question in bank
router.post('/questions', authenticate, authorize('admin', 'department_head', 'teacher'), async (req, res) => {
  try {
    const {
      subject_id, grade_level = 12, track_id = null, chapter = 'Chapter 1',
      difficulty = 'medium', question_type = 'single_choice',
      prompt_kh, prompt_en, image_url = null, correct_answer = null,
      explanation_kh = '', explanation_en = '', points = 10, options = [],
    } = req.body;

    if (!subject_id || (!prompt_kh && !prompt_en)) {
      return res.status(400).json({ error: 'subject_id and prompt are required' });
    }

    const created = await withTransaction(async (tx) => {
      const qRes = await tx.query(
        `INSERT INTO questions (
           subject_id, grade_level, track_id, chapter, difficulty, question_type,
           prompt_kh, prompt_en, image_url, correct_answer, explanation_kh, explanation_en, points, created_by
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
        [
          Number(subject_id), Number(grade_level), track_id ? Number(track_id) : null,
          chapter, difficulty, question_type,
          prompt_kh || prompt_en, prompt_en || prompt_kh, image_url, correct_answer,
          explanation_kh, explanation_en, Number(points), req.user.id,
        ]
      );
      const qRow = qRes.rows[0];
      const savedOpts = [];
      for (let i = 0; i < options.length; i++) {
        const o = options[i];
        const oRes = await tx.query(
          `INSERT INTO question_options (question_id, option_key, text_kh, text_en, is_correct, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
          [qRow.id, o.option_key || String.fromCharCode(65 + i), o.text_kh || o.text_en, o.text_en || o.text_kh, Boolean(o.is_correct), i + 1]
        );
        savedOpts.push(oRes.rows[0]);
      }
      return { ...qRow, options: savedOpts };
    });

    res.status(201).json({ question: created });
  } catch (err) {
    console.error('[Exams] create question error:', err);
    res.status(500).json({ error: 'Failed to create question' });
  }
});

// GET /api/exams/questions/template — download Excel import template
router.get('/questions/template', authenticate, (req, res) => {
  const sample = [
    {
      question_type: 'single_choice',
      chapter: 'Chapter 1: Algebra',
      difficulty: 'easy',
      points: 10,
      prompt_kh: 'ដោះស្រាយសមីការ 3x = 15',
      prompt_en: 'Solve 3x = 15',
      option_a: 'x = 3',
      option_b: 'x = 5',
      option_c: 'x = 6',
      option_d: 'x = 15',
      correct_answer: 'B',
      explanation_en: 'x = 15 / 3 = 5',
    },
    {
      question_type: 'true_false',
      chapter: 'Chapter 2: Geometry',
      difficulty: 'easy',
      points: 10,
      prompt_kh: 'ផលបូកមុំក្នុងត្រីកោណស្មើ 180°',
      prompt_en: 'The sum of interior angles of a triangle is 180°',
      option_a: 'True',
      option_b: 'False',
      option_c: '',
      option_d: '',
      correct_answer: 'A',
      explanation_en: 'Always 180 degrees in Euclidean geometry',
    },
    {
      question_type: 'fill_blank',
      chapter: 'Chapter 1: Algebra',
      difficulty: 'medium',
      points: 10,
      prompt_kh: 'បំពេញចន្លោះ៖ 5² = ____',
      prompt_en: 'Fill in the blank: 5² = ____',
      option_a: '',
      option_b: '',
      option_c: '',
      option_d: '',
      correct_answer: '25',
      explanation_en: '5 x 5 = 25',
    },
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sample);
  XLSX.utils.book_append_sheet(wb, ws, 'Questions');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', 'attachment; filename="sala-smart-questions-template.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
});

// POST /api/exams/questions/import-preview — parse Excel/CSV, Word (.docx), or pasted text & highlight errors
router.post('/questions/import-preview', authenticate, authorize('admin', 'department_head', 'teacher'), memUpload.single('file'), async (req, res) => {
  try {
    let previewRows = [];

    if (req.file) {
      const ext = path.extname(req.file.originalname).toLowerCase();
      if (ext === '.docx') {
        const result = await mammoth.extractRawText({ buffer: req.file.buffer });
        previewRows = parseQuestionsFromText(result.value);
      } else if (['.xlsx', '.xls', '.csv'].includes(ext)) {
        const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(sheet);
        previewRows = rows.map((r, idx) => {
          const type = String(r.question_type || 'single_choice').trim().toLowerCase();
          const ans = String(r.correct_answer || '').trim();
          const ansKeys = ans.split(',').map((k) => k.trim().toUpperCase());
          const options = [];
          ['A', 'B', 'C', 'D'].forEach((k) => {
            const val = r[`option_${k.toLowerCase()}`] || r[`Option ${k}`] || '';
            if (String(val).trim()) {
              options.push({
                option_key: k,
                text_kh: String(val).trim(),
                text_en: String(val).trim(),
                is_correct: ansKeys.includes(k),
              });
            }
          });
          return validateParsedQuestion({
            row_number: idx + 2,
            question_type: type,
            chapter: String(r.chapter || 'Chapter 1').trim(),
            difficulty: String(r.difficulty || 'medium').trim().toLowerCase(),
            points: Number(r.points || 10),
            prompt_kh: String(r.prompt_kh || r.prompt_en || '').trim(),
            prompt_en: String(r.prompt_en || r.prompt_kh || '').trim(),
            correct_answer: ans,
            explanation_kh: String(r.explanation_kh || r.explanation_en || '').trim(),
            explanation_en: String(r.explanation_en || r.explanation_kh || '').trim(),
            options,
          });
        });
      } else {
        previewRows = parseQuestionsFromText(req.file.buffer.toString('utf8'));
      }
    } else if (req.body.text) {
      previewRows = parseQuestionsFromText(req.body.text);
    } else {
      return res.status(400).json({ error: 'Upload a file (.xlsx, .csv, .docx) or paste text' });
    }

    const validCount = previewRows.filter((r) => r.valid).length;
    res.json({
      total: previewRows.length,
      valid_count: validCount,
      error_count: previewRows.length - validCount,
      rows: previewRows,
    });
  } catch (err) {
    console.error('[Exams] import preview error:', err);
    res.status(500).json({ error: 'Failed to parse questions file' });
  }
});

// POST /api/exams/questions/import-commit — save validated preview rows into DB
router.post('/questions/import-commit', authenticate, authorize('admin', 'department_head', 'teacher'), async (req, res) => {
  try {
    const { subject_id, grade_level = 12, track_id = null, rows = [] } = req.body;
    if (!subject_id || !Array.isArray(rows)) {
      return res.status(400).json({ error: 'subject_id and rows are required' });
    }

    const validRows = rows.filter((r) => r.valid);
    const savedIds = [];

    await withTransaction(async (tx) => {
      for (const r of validRows) {
        const qRes = await tx.query(
          `INSERT INTO questions (
             subject_id, grade_level, track_id, chapter, difficulty, question_type,
             prompt_kh, prompt_en, correct_answer, explanation_kh, explanation_en, points, created_by
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
          [
            Number(subject_id), Number(grade_level), track_id ? Number(track_id) : null,
            r.chapter || 'Chapter 1', r.difficulty || 'medium', r.question_type || 'single_choice',
            r.prompt_kh || r.prompt_en, r.prompt_en || r.prompt_kh, r.correct_answer || null,
            r.explanation_kh || '', r.explanation_en || '', Number(r.points || 10), req.user.id,
          ]
        );
        const qId = qRes.rows[0].id;
        savedIds.push(qId);

        if (Array.isArray(r.options)) {
          for (let i = 0; i < r.options.length; i++) {
            const o = r.options[i];
            await tx.query(
              `INSERT INTO question_options (question_id, option_key, text_kh, text_en, is_correct, sort_order)
               VALUES ($1,$2,$3,$4,$5,$6)`,
              [qId, o.option_key || String.fromCharCode(65 + i), o.text_kh || o.text_en, o.text_en || o.text_kh, Boolean(o.is_correct), i + 1]
            );
          }
        }
      }
    });

    res.json({ ok: true, saved_count: savedIds.length, question_ids: savedIds });
  } catch (err) {
    console.error('[Exams] import commit error:', err);
    res.status(500).json({ error: 'Failed to save imported questions' });
  }
});

// POST /api/exams/questions/random — random pick by subject/chapter/difficulty
router.post('/questions/random', authenticate, authorize('admin', 'department_head', 'teacher'), async (req, res) => {
  try {
    const { subject_id, grade_level, chapter, difficulty, count = 5 } = req.body;
    const conditions = ['1=1'];
    const params = [];
    if (subject_id) { params.push(Number(subject_id)); conditions.push(`subject_id = $${params.length}`); }
    if (grade_level) { params.push(Number(grade_level)); conditions.push(`grade_level = $${params.length}`); }
    if (chapter) { params.push(`%${chapter}%`); conditions.push(`chapter ILIKE $${params.length}`); }
    if (difficulty) { params.push(difficulty); conditions.push(`difficulty = $${params.length}`); }

    params.push(Math.min(100, Math.max(1, Number(count))));
    const result = await query(
      `SELECT * FROM questions WHERE ${conditions.join(' AND ')} ORDER BY RANDOM() LIMIT $${params.length}`,
      params
    );
    res.json({ questions: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to pick random questions' });
  }
});

// ============================================================================
// EXAMS CRUD & BUILDER
// ============================================================================

// GET /api/exams
router.get('/', authenticate, async (req, res) => {
  try {
    const { mode, subject_id } = req.query;
    const conditions = ['1=1'];
    const params = [];
    if (mode) { params.push(mode); conditions.push(`e.exam_mode = $${params.length}`); }
    if (subject_id) { params.push(Number(subject_id)); conditions.push(`e.subject_id = $${params.length}`); }
    if (req.user.role === 'student' || req.user.role === 'parent') {
      conditions.push("e.status = 'published'");
    }
    if (req.user.role === 'student') {
      const me = (await query('SELECT grade_level, class_id FROM students WHERE user_id = $1', [req.user.id])).rows[0];
      if (me) {
        params.push(me.grade_level);
        conditions.push(`e.grade_level = $${params.length}`);
        params.push(me.class_id);
        conditions.push(`(e.class_id IS NULL OR e.class_id = $${params.length})`);
      }
    }

    const examsRes = await query(
      `SELECT e.*,
              s.name_kh AS subject_kh, s.name_en AS subject_en, s.code AS subject_code,
              c.name AS class_name,
              t.name_kh AS track_kh, t.name_en AS track_en,
              (SELECT COUNT(*)::int FROM exam_questions eq WHERE eq.exam_id = e.id) AS question_count,
              (SELECT COALESCE(SUM(eq.points), 0)::float FROM exam_questions eq WHERE eq.exam_id = e.id) AS total_points,
              (SELECT COUNT(*)::int FROM exam_attempts ea WHERE ea.exam_id = e.id AND ea.status IN ('submitted','graded')) AS submission_count
       FROM exams e
       JOIN subjects s ON s.id = e.subject_id
       LEFT JOIN classes c ON c.id = e.class_id
       LEFT JOIN tracks t ON t.id = e.track_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY e.created_at DESC`,
      params
    );

    // If student, attach their own attempt counts/best score
    let myAttemptsByExam = new Map();
    if (req.user.role === 'student') {
      const stRes = await query('SELECT id FROM students WHERE user_id = $1', [req.user.id]);
      const stId = stRes.rows[0]?.id;
      if (stId) {
        const aRes = await query('SELECT * FROM exam_attempts WHERE student_id = $1 ORDER BY attempt_number DESC', [stId]);
        aRes.rows.forEach((a) => {
          if (!myAttemptsByExam.has(a.exam_id)) myAttemptsByExam.set(a.exam_id, []);
          myAttemptsByExam.get(a.exam_id).push(a);
        });
      }
    }

    const exams = examsRes.rows.map((e) => ({
      ...e,
      requires_access_code: Boolean(e.access_code),
      access_code: req.user.role === 'student' ? undefined : e.access_code,
      my_attempts: myAttemptsByExam.get(e.id) || [],
    }));

    res.json({ exams });
  } catch (err) {
    console.error('[Exams] list error:', err);
    res.status(500).json({ error: 'Failed to load exams' });
  }
});

// POST /api/exams — create exam from step-by-step wizard
router.post('/', authenticate, authorize('admin', 'department_head', 'teacher'), async (req, res) => {
  try {
    const {
      title_kh, title_en, description_kh = '', description_en = '',
      subject_id, grade_level = 12, track_id = null, class_id = null,
      exam_mode = 'online', start_time = null, end_time = null,
      duration_minutes = 45, max_attempts = 1,
      shuffle_questions = true, shuffle_answers = true,
      passing_score = 50, show_result = true, access_code = null,
      status = 'published', question_ids = [],
    } = req.body;

    if (!subject_id || (!title_kh && !title_en)) {
      return res.status(400).json({ error: 'Subject and exam title are required' });
    }

    const created = await withTransaction(async (tx) => {
      const eRes = await tx.query(
        `INSERT INTO exams (
           title_kh, title_en, description_kh, description_en,
           subject_id, grade_level, track_id, class_id, exam_mode,
           start_time, end_time, duration_minutes, max_attempts,
           shuffle_questions, shuffle_answers, passing_score, show_result,
           access_code, status, created_by
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
         RETURNING *`,
        [
          title_kh || title_en, title_en || title_kh, description_kh, description_en,
          Number(subject_id), Number(grade_level), track_id ? Number(track_id) : null,
          class_id ? Number(class_id) : null, exam_mode,
          start_time || null, end_time || null, Number(duration_minutes), Number(max_attempts),
          Boolean(shuffle_questions), Boolean(shuffle_answers), Number(passing_score), Boolean(show_result),
          access_code ? String(access_code).trim() : null, status, req.user.id,
        ]
      );
      const exam = eRes.rows[0];

      if (Array.isArray(question_ids) && question_ids.length) {
        const qPts = await tx.query('SELECT id, points FROM questions WHERE id = ANY($1::int[])', [
          question_ids.map(Number),
        ]);
        const ptMap = new Map(qPts.rows.map((q) => [q.id, Number(q.points)]));
        for (let i = 0; i < question_ids.length; i++) {
          const qid = Number(question_ids[i]);
          await tx.query(
            `INSERT INTO exam_questions (exam_id, question_id, sort_order, points)
             VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
            [exam.id, qid, i + 1, ptMap.get(qid) || 10]
          );
        }
      }
      return exam;
    });

    res.status(201).json({ exam: created });
  } catch (err) {
    console.error('[Exams] create error:', err);
    res.status(500).json({ error: 'Failed to create exam' });
  }
});

// POST /api/exams/:id/paper-scores — Paper-exam mode: enter paper scores into same reports
router.post('/:id/paper-scores', authenticate, authorize('admin', 'department_head', 'teacher'), async (req, res) => {
  try {
    const examId = Number(req.params.id);
    const { entries = [], max_score = 100 } = req.body; // [{ student_id, score }]
    const examRes = await query('SELECT * FROM exams WHERE id = $1', [examId]);
    if (!examRes.rows.length) return res.status(404).json({ error: 'Exam not found' });
    const exam = examRes.rows[0];

    await withTransaction(async (tx) => {
      for (const e of entries) {
        if (e.score === '' || e.score === null || e.score === undefined) continue;
        const sc = Math.min(Number(max_score), Math.max(0, Number(e.score)));
        const pct = Number(((sc / Number(max_score)) * 100).toFixed(2));
        const passed = pct >= Number(exam.passing_score || 50);

        const existing = await tx.query(
          'SELECT id FROM exam_attempts WHERE exam_id = $1 AND student_id = $2 LIMIT 1',
          [examId, Number(e.student_id)]
        );
        if (existing.rows.length) {
          await tx.query(
            `UPDATE exam_attempts
             SET manual_score = $1, total_score = $1, max_score = $2, percentage = $3, passed = $4, status = 'graded', submitted_at = NOW()
             WHERE id = $5`,
            [sc, Number(max_score), pct, passed, existing.rows[0].id]
          );
        } else {
          await tx.query(
            `INSERT INTO exam_attempts (exam_id, student_id, attempt_number, submitted_at, status, manual_score, total_score, max_score, percentage, passed, is_practice)
             VALUES ($1,$2,1,NOW(),'graded',$3,$3,$4,$5,$6,false)`,
            [examId, Number(e.student_id), sc, Number(max_score), pct, passed]
          );
        }
      }
    });

    res.json({ ok: true, saved: entries.length });
  } catch (err) {
    console.error('[Exams] paper scores error:', err);
    res.status(500).json({ error: 'Failed to save paper exam scores' });
  }
});

// ============================================================================
// STUDENT EXAM RUNNER (Start, Auto-save, Tab-switch anti-cheat, Submit)
// ============================================================================

async function loadExamQuestionsForAttempt(exam, orderedIds) {
  const qRes = await query(
    `SELECT eq.question_id, eq.points, eq.sort_order,
            q.question_type, q.prompt_kh, q.prompt_en, q.image_url, q.chapter, q.difficulty
     FROM exam_questions eq
     JOIN questions q ON q.id = eq.question_id
     WHERE eq.exam_id = $1
     ORDER BY eq.sort_order ASC`,
    [exam.id]
  );

  const qIds = qRes.rows.map((r) => r.question_id);
  const oRes = qIds.length
    ? await query(
        'SELECT id, question_id, option_key, text_kh, text_en, sort_order FROM question_options WHERE question_id = ANY($1::int[]) ORDER BY sort_order ASC',
        [qIds]
      )
    : { rows: [] };

  const optsMap = new Map();
  oRes.rows.forEach((o) => {
    if (!optsMap.has(o.question_id)) optsMap.set(o.question_id, []);
    optsMap.get(o.question_id).push(o);
  });

  const qMap = new Map(
    qRes.rows.map((q) => {
      let opts = optsMap.get(q.question_id) || [];
      if (exam.shuffle_answers && opts.length > 2) {
        opts = shuffleArray(opts);
      }
      return [q.question_id, { ...q, id: q.question_id, options: opts }];
    })
  );

  if (Array.isArray(orderedIds) && orderedIds.length) {
    return orderedIds.map((id) => qMap.get(id)).filter(Boolean);
  }
  return Array.from(qMap.values());
}

// POST /api/exams/:id/start — start or resume exam attempt
router.post('/:id/start', authenticate, async (req, res) => {
  try {
    const examId = Number(req.params.id);
    const { access_code } = req.body;

    const examRes = await query(
      `SELECT e.*, s.name_kh AS subject_kh, s.name_en AS subject_en
       FROM exams e JOIN subjects s ON s.id = e.subject_id WHERE e.id = $1`,
      [examId]
    );
    if (!examRes.rows.length) return res.status(404).json({ error: 'Exam not found' });
    const exam = examRes.rows[0];

    // Resolve student record (allow Admin/Teacher to preview using first Grade 12 student)
    let studentId = null;
    if (req.user.role === 'student') {
      const stRes = await query('SELECT id FROM students WHERE user_id = $1', [req.user.id]);
      studentId = stRes.rows[0]?.id;
    } else {
      const stRes = await query('SELECT id FROM students ORDER BY id ASC LIMIT 1');
      studentId = stRes.rows[0]?.id;
    }
    if (!studentId) return res.status(400).json({ error: 'Student profile not found' });

    // Check existing in_progress attempt first (resume seamlessly after disconnect/reload!)
    const activeRes = await query(
      `SELECT * FROM exam_attempts WHERE exam_id = $1 AND student_id = $2 AND status = 'in_progress' ORDER BY id DESC LIMIT 1`,
      [examId, studentId]
    );

    let attempt = activeRes.rows[0];
    if (!attempt) {
      // Access code check
      if (exam.access_code && req.user.role === 'student') {
        if (!access_code || String(access_code).trim().toUpperCase() !== String(exam.access_code).trim().toUpperCase()) {
          return res.status(403).json({
            code: 'ACCESS_CODE_REQUIRED',
            error: 'Invalid exam access code',
            error_kh: 'លេខកូដចូលប្រឡងមិនត្រឹមត្រូវ',
          });
        }
      }

      // Attempt count check
      const countRes = await query(
        'SELECT COUNT(*)::int AS cnt FROM exam_attempts WHERE exam_id = $1 AND student_id = $2',
        [examId, studentId]
      );
      const usedAttempts = countRes.rows[0].cnt;
      if (exam.exam_mode !== 'practice' && usedAttempts >= exam.max_attempts && req.user.role === 'student') {
        return res.status(400).json({
          error: `Maximum attempts (${exam.max_attempts}) reached`,
          error_kh: `អ្នកបានប្រឡងអស់ចំនួនកំណត់ (${exam.max_attempts} ដង) ហើយ`,
        });
      }

      // Build question order (shuffled if enabled)
      const eqRes = await query('SELECT question_id, points FROM exam_questions WHERE exam_id = $1 ORDER BY sort_order ASC', [examId]);
      let order = eqRes.rows.map((r) => r.question_id);
      if (exam.shuffle_questions) {
        order = shuffleArray(order);
      }
      const maxScore = eqRes.rows.reduce((sum, r) => sum + Number(r.points || 0), 0) || 100;

      const ins = await query(
        `INSERT INTO exam_attempts (exam_id, student_id, attempt_number, max_score, question_order, session_id, is_practice)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7) RETURNING *`,
        [examId, studentId, usedAttempts + 1, maxScore, JSON.stringify(order), req.sessionId || null, exam.exam_mode === 'practice']
      );
      attempt = ins.rows[0];
    }

    const questions = await loadExamQuestionsForAttempt(exam, attempt.question_order);
    const savedAnswersRes = await query('SELECT * FROM exam_answers WHERE attempt_id = $1', [attempt.id]);

    const startedMs = new Date(attempt.started_at).getTime();
    const durationSec = Number(exam.duration_minutes) * 60;
    const elapsedSec = Math.floor((Date.now() - startedMs) / 1000);
    const remainingSec = Math.max(0, durationSec - elapsedSec);

    res.json({
      attempt,
      exam: {
        id: exam.id,
        title_kh: exam.title_kh,
        title_en: exam.title_en,
        subject_kh: exam.subject_kh,
        subject_en: exam.subject_en,
        exam_mode: exam.exam_mode,
        duration_minutes: exam.duration_minutes,
        passing_score: exam.passing_score,
        show_result: exam.show_result,
      },
      remaining_seconds: remainingSec,
      questions,
      saved_answers: savedAnswersRes.rows,
    });
  } catch (err) {
    console.error('[Exams] start error:', err);
    res.status(500).json({ error: 'Failed to start exam' });
  }
});

// POST /api/exams/attempts/:attemptId/answer — auto-save every 10s / on change
router.post('/attempts/:attemptId/answer', authenticate, async (req, res) => {
  try {
    const attemptId = Number(req.params.attemptId);
    const { answers = [] } = req.body; // [{ question_id, selected_option_ids, text_answer, is_flagged }]

    const attRes = await query('SELECT * FROM exam_attempts WHERE id = $1', [attemptId]);
    if (!attRes.rows.length) return res.status(404).json({ error: 'Attempt not found' });
    if (attRes.rows[0].status !== 'in_progress') {
      return res.status(400).json({ error: 'Attempt already submitted' });
    }

    await withTransaction(async (tx) => {
      for (const a of answers) {
        await tx.query(
          `INSERT INTO exam_answers (attempt_id, question_id, selected_option_ids, text_answer, is_flagged, updated_at)
           VALUES ($1,$2,$3::jsonb,$4,$5,NOW())
           ON CONFLICT (attempt_id, question_id)
           DO UPDATE SET
             selected_option_ids = EXCLUDED.selected_option_ids,
             text_answer = EXCLUDED.text_answer,
             is_flagged = EXCLUDED.is_flagged,
             updated_at = NOW()`,
          [
            attemptId,
            Number(a.question_id),
            JSON.stringify(Array.isArray(a.selected_option_ids) ? a.selected_option_ids : []),
            a.text_answer !== undefined && a.text_answer !== null ? String(a.text_answer) : null,
            Boolean(a.is_flagged),
          ]
        );
      }
    });

    res.json({ ok: true, saved_at: new Date().toISOString() });
  } catch (err) {
    console.error('[Exams] autosave error:', err);
    res.status(500).json({ error: 'Failed to save answers' });
  }
});

// POST /api/exams/attempts/:attemptId/tab-switch — anti-cheating detection log
router.post('/attempts/:attemptId/tab-switch', authenticate, async (req, res) => {
  try {
    const attemptId = Number(req.params.attemptId);
    const { event = 'visibility_hidden' } = req.body;
    const attRes = await query('SELECT tab_switches, tab_switch_log FROM exam_attempts WHERE id = $1', [attemptId]);
    if (!attRes.rows.length) return res.status(404).json({ error: 'Attempt not found' });

    const log = Array.isArray(attRes.rows[0].tab_switch_log) ? attRes.rows[0].tab_switch_log : [];
    log.push({ event, timestamp: new Date().toISOString() });

    const updated = await query(
      `UPDATE exam_attempts SET tab_switches = tab_switches + 1, tab_switch_log = $1::jsonb WHERE id = $2 RETURNING tab_switches`,
      [JSON.stringify(log), attemptId]
    );
    res.json({ tab_switches: updated.rows[0].tab_switches });
  } catch (err) {
    res.status(500).json({ error: 'Failed to log tab switch' });
  }
});

// POST /api/exams/attempts/:attemptId/submit — submit & auto-grade objective questions
router.post('/attempts/:attemptId/submit', authenticate, async (req, res) => {
  try {
    const attemptId = Number(req.params.attemptId);
    const { answers = [] } = req.body;

    const attRes = await query('SELECT * FROM exam_attempts WHERE id = $1', [attemptId]);
    if (!attRes.rows.length) return res.status(404).json({ error: 'Attempt not found' });
    const attempt = attRes.rows[0];

    const examRes = await query('SELECT * FROM exams WHERE id = $1', [attempt.exam_id]);
    const exam = examRes.rows[0];

    // Save any final answers sent on submit
    if (Array.isArray(answers) && answers.length) {
      await withTransaction(async (tx) => {
        for (const a of answers) {
          await tx.query(
            `INSERT INTO exam_answers (attempt_id, question_id, selected_option_ids, text_answer, is_flagged, updated_at)
             VALUES ($1,$2,$3::jsonb,$4,$5,NOW())
             ON CONFLICT (attempt_id, question_id)
             DO UPDATE SET
               selected_option_ids = EXCLUDED.selected_option_ids,
               text_answer = EXCLUDED.text_answer,
               is_flagged = EXCLUDED.is_flagged,
               updated_at = NOW()`,
            [
              attemptId,
              Number(a.question_id),
              JSON.stringify(Array.isArray(a.selected_option_ids) ? a.selected_option_ids : []),
              a.text_answer !== undefined && a.text_answer !== null ? String(a.text_answer) : null,
              Boolean(a.is_flagged),
            ]
          );
        }
      });
    }

    // Load exam questions, correct options, and student answers
    const eqRes = await query(
      `SELECT eq.question_id, eq.points, q.question_type, q.correct_answer
       FROM exam_questions eq JOIN questions q ON q.id = eq.question_id
       WHERE eq.exam_id = $1`,
      [exam.id]
    );
    const qIds = eqRes.rows.map((r) => r.question_id);
    const optsRes = qIds.length
      ? await query('SELECT id, question_id, is_correct FROM question_options WHERE question_id = ANY($1::int[])', [qIds])
      : { rows: [] };
    const ansRes = await query('SELECT * FROM exam_answers WHERE attempt_id = $1', [attemptId]);
    const ansMap = new Map(ansRes.rows.map((a) => [a.question_id, a]));

    let autoScore = 0;
    let maxScore = 0;
    let hasEssay = false;

    await withTransaction(async (tx) => {
      for (const q of eqRes.rows) {
        const pts = Number(q.points || 0);
        maxScore += pts;
        const studentAns = ansMap.get(q.question_id);

        if (q.question_type === 'essay') {
          hasEssay = true;
          continue;
        }

        let isCorrect = false;
        if (studentAns) {
          if (['single_choice', 'multiple_choice', 'true_false', 'image_question'].includes(q.question_type)) {
            const correctIds = optsRes.rows
              .filter((o) => o.question_id === q.question_id && o.is_correct)
              .map((o) => o.id)
              .sort((a, b) => a - b);
            const chosenIds = (Array.isArray(studentAns.selected_option_ids) ? studentAns.selected_option_ids : [])
              .map(Number)
              .sort((a, b) => a - b);
            isCorrect = correctIds.length > 0 && JSON.stringify(correctIds) === JSON.stringify(chosenIds);
          } else if (['fill_blank', 'short_answer'].includes(q.question_type)) {
            const expected = String(q.correct_answer || '').trim().toLowerCase();
            const actual = String(studentAns.text_answer || '').trim().toLowerCase();
            isCorrect = expected !== '' && actual === expected;
          }
        }

        const earned = isCorrect ? pts : 0;
        autoScore += earned;

        if (studentAns) {
          await tx.query(
            'UPDATE exam_answers SET is_correct = $1, auto_points = $2 WHERE id = $3',
            [isCorrect, earned, studentAns.id]
          );
        } else {
          await tx.query(
            `INSERT INTO exam_answers (attempt_id, question_id, is_correct, auto_points)
             VALUES ($1,$2,false,0)`,
            [attemptId, q.question_id]
          );
        }
      }

      const finalStatus = hasEssay ? 'submitted' : 'graded';
      const pct = maxScore > 0 ? Number(((autoScore / maxScore) * 100).toFixed(2)) : 0;
      const passed = pct >= Number(exam.passing_score || 50);

      await tx.query(
        `UPDATE exam_attempts
         SET submitted_at = NOW(), status = $1, auto_score = $2, total_score = $2 + manual_score,
             max_score = $3, percentage = $4, passed = $5
         WHERE id = $6`,
        [finalStatus, autoScore, maxScore || 100, pct, passed, attemptId]
      );
    });

    const finalRes = await query('SELECT * FROM exam_attempts WHERE id = $1', [attemptId]);
    res.json({
      attempt: finalRes.rows[0],
      needs_manual_grading: hasEssay,
    });
  } catch (err) {
    console.error('[Exams] submit error:', err);
    res.status(500).json({ error: 'Failed to submit exam' });
  }
});

// ============================================================================
// TEACHER ESSAY GRADING & RESULTS ANALYTICS
// ============================================================================

// GET /api/exams/grading/pending — list ungraded essay answers
router.get('/grading/pending', authenticate, authorize('admin', 'academic_director', 'department_head', 'teacher'), async (req, res) => {
  try {
    const result = await query(
      `SELECT ea.id AS answer_id, ea.attempt_id, ea.question_id, ea.text_answer, ea.manual_points, ea.teacher_feedback,
              q.prompt_kh, q.prompt_en, q.points AS max_points, q.correct_answer AS rubric,
              e.title_kh AS exam_kh, e.title_en AS exam_en,
              st.student_code, st.name_kh AS student_kh, st.name_en AS student_en, c.name AS class_name,
              att.submitted_at, att.tab_switches
       FROM exam_answers ea
       JOIN questions q ON q.id = ea.question_id
       JOIN exam_attempts att ON att.id = ea.attempt_id
       JOIN exams e ON e.id = att.exam_id
       JOIN students st ON st.id = att.student_id
       LEFT JOIN classes c ON c.id = st.class_id
       WHERE q.question_type = 'essay' AND att.status IN ('submitted', 'graded')
       ORDER BY (ea.manual_points IS NULL) DESC, att.submitted_at DESC`
    );
    res.json({ essays: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load pending essays' });
  }
});

// POST /api/exams/grading/:answerId — teacher grades an essay answer
router.post('/grading/:answerId', authenticate, authorize('admin', 'department_head', 'teacher'), async (req, res) => {
  try {
    const answerId = Number(req.params.answerId);
    const { manual_points, teacher_feedback = '' } = req.body;

    const aRes = await query(
      `SELECT ea.*, att.exam_id, att.max_score, att.auto_score, e.passing_score
       FROM exam_answers ea
       JOIN exam_attempts att ON att.id = ea.attempt_id
       JOIN exams e ON e.id = att.exam_id
       WHERE ea.id = $1`,
      [answerId]
    );
    if (!aRes.rows.length) return res.status(404).json({ error: 'Answer not found' });
    const ans = aRes.rows[0];

    await query(
      'UPDATE exam_answers SET manual_points = $1, teacher_feedback = $2, is_correct = ($1 > 0) WHERE id = $3',
      [Number(manual_points), teacher_feedback, answerId]
    );

    // Recalculate attempt total score
    const sumRes = await query(
      `SELECT COALESCE(SUM(auto_points), 0)::float AS auto_sum,
              COALESCE(SUM(COALESCE(manual_points, 0)), 0)::float AS manual_sum,
              COUNT(*) FILTER (WHERE q.question_type = 'essay' AND ea.manual_points IS NULL)::int AS ungraded_essays
       FROM exam_answers ea JOIN questions q ON q.id = ea.question_id
       WHERE ea.attempt_id = $1`,
      [ans.attempt_id]
    );
    const { auto_sum, manual_sum, ungraded_essays } = sumRes.rows[0];
    const total = auto_sum + manual_sum;
    const maxScore = Number(ans.max_score || 100);
    const pct = maxScore > 0 ? Number(((total / maxScore) * 100).toFixed(2)) : 0;
    const passed = pct >= Number(ans.passing_score || 50);

    await query(
      `UPDATE exam_attempts
       SET auto_score = $1, manual_score = $2, total_score = $3, percentage = $4, passed = $5, status = $6
       WHERE id = $7`,
      [auto_sum, manual_sum, total, pct, passed, ungraded_essays === 0 ? 'graded' : 'submitted', ans.attempt_id]
    );

    res.json({ ok: true, total_score: total, percentage: pct, passed });
  } catch (err) {
    console.error('[Exams] grade essay error:', err);
    res.status(500).json({ error: 'Failed to save grade' });
  }
});

// GET /api/exams/attempts/:attemptId/review — full answer review for student/teacher/parent
router.get('/attempts/:attemptId/review', authenticate, async (req, res) => {
  try {
    const attemptId = Number(req.params.attemptId);
    const attRes = await query(
      `SELECT att.*, e.title_kh, e.title_en, e.show_result, e.passing_score, e.exam_mode,
              s.name_kh AS subject_kh, s.name_en AS subject_en,
              st.student_code, st.name_kh AS student_kh, st.name_en AS student_en
       FROM exam_attempts att
       JOIN exams e ON e.id = att.exam_id
       JOIN subjects s ON s.id = e.subject_id
       JOIN students st ON st.id = att.student_id
       WHERE att.id = $1`,
      [attemptId]
    );
    if (!attRes.rows.length) return res.status(404).json({ error: 'Attempt not found' });
    const attempt = attRes.rows[0];

    const itemsRes = await query(
      `SELECT eq.question_id, eq.points, q.question_type, q.prompt_kh, q.prompt_en, q.image_url,
              q.correct_answer, q.explanation_kh, q.explanation_en, q.chapter,
              ea.selected_option_ids, ea.text_answer, ea.is_correct, ea.auto_points, ea.manual_points, ea.teacher_feedback
       FROM exam_questions eq
       JOIN questions q ON q.id = eq.question_id
       LEFT JOIN exam_answers ea ON ea.attempt_id = $1 AND ea.question_id = eq.question_id
       WHERE eq.exam_id = $2
       ORDER BY eq.sort_order ASC`,
      [attemptId, attempt.exam_id]
    );

    const qIds = itemsRes.rows.map((r) => r.question_id);
    const optsRes = qIds.length
      ? await query('SELECT * FROM question_options WHERE question_id = ANY($1::int[]) ORDER BY sort_order ASC', [qIds])
      : { rows: [] };
    const optsMap = new Map();
    optsRes.rows.forEach((o) => {
      if (!optsMap.has(o.question_id)) optsMap.set(o.question_id, []);
      optsMap.get(o.question_id).push(o);
    });

    const items = itemsRes.rows.map((r) => ({ ...r, options: optsMap.get(r.question_id) || [] }));
    res.json({ attempt, items });
  } catch (err) {
    console.error('[Exams] review error:', err);
    res.status(500).json({ error: 'Failed to load exam review' });
  }
});

// GET /api/exams/results/summary — student results (by subject, by track, history) & teacher/admin class rankings
router.get('/results/summary', authenticate, async (req, res) => {
  try {
    let filterStudentId = req.query.student_id ? Number(req.query.student_id) : null;
    if (req.user.role === 'student') {
      const stRes = await query('SELECT id FROM students WHERE user_id = $1', [req.user.id]);
      filterStudentId = stRes.rows[0]?.id || null;
    }

    const attemptsRes = await query(
      `SELECT att.*, e.title_kh, e.title_en, e.exam_mode, e.passing_score, e.show_result,
              sub.id AS subject_id, sub.code AS subject_code, sub.name_kh AS subject_kh, sub.name_en AS subject_en,
              st.student_code, st.name_kh AS student_kh, st.name_en AS student_en,
              c.name AS class_name,
              t.code AS track_code, t.name_kh AS track_kh, t.name_en AS track_en
       FROM exam_attempts att
       JOIN exams e ON e.id = att.exam_id
       JOIN subjects sub ON sub.id = e.subject_id
       JOIN students st ON st.id = att.student_id
       LEFT JOIN classes c ON c.id = st.class_id
       LEFT JOIN tracks t ON t.id = COALESCE(e.track_id, st.track_id)
       WHERE att.status IN ('submitted', 'graded')
         ${filterStudentId ? 'AND att.student_id = $1' : ''}
       ORDER BY att.submitted_at DESC NULLS LAST`,
      filterStudentId ? [filterStudentId] : []
    );

    const attempts = attemptsRes.rows;

    // Group by Subject
    const bySubMap = new Map();
    attempts.forEach((a) => {
      if (!bySubMap.has(a.subject_id)) {
        bySubMap.set(a.subject_id, {
          subject_id: a.subject_id,
          code: a.subject_code,
          name_kh: a.subject_kh,
          name_en: a.subject_en,
          sum: 0,
          count: 0,
        });
      }
      const g = bySubMap.get(a.subject_id);
      g.sum += Number(a.percentage || 0);
      g.count += 1;
    });
    const by_subject = Array.from(bySubMap.values()).map((g) => ({
      ...g,
      avg_pct: Number((g.sum / g.count).toFixed(1)),
    }));

    // Group by Track
    const byTrackMap = new Map();
    attempts.forEach((a) => {
      const k = a.track_code || 'GENERAL';
      if (!byTrackMap.has(k)) {
        byTrackMap.set(k, {
          code: k,
          name_kh: a.track_kh || 'ទូទៅ',
          name_en: a.track_en || 'General',
          sum: 0,
          count: 0,
        });
      }
      const g = byTrackMap.get(k);
      g.sum += Number(a.percentage || 0);
      g.count += 1;
    });
    const by_track = Array.from(byTrackMap.values()).map((g) => ({
      ...g,
      avg_pct: Number((g.sum / g.count).toFixed(1)),
    }));

    // Class ranking (for teacher/admin)
    const studentAvgMap = new Map();
    attempts.filter((a) => !a.is_practice).forEach((a) => {
      if (!studentAvgMap.has(a.student_id)) {
        studentAvgMap.set(a.student_id, {
          student_id: a.student_id,
          student_code: a.student_code,
          name_kh: a.student_kh,
          name_en: a.student_en,
          class_name: a.class_name,
          sum: 0,
          count: 0,
          tab_switches: 0,
        });
      }
      const g = studentAvgMap.get(a.student_id);
      g.sum += Number(a.percentage || 0);
      g.count += 1;
      g.tab_switches += Number(a.tab_switches || 0);
    });
    const rankings = Array.from(studentAvgMap.values())
      .map((g) => ({ ...g, avg_pct: Number((g.sum / g.count).toFixed(1)) }))
      .sort((a, b) => b.avg_pct - a.avg_pct)
      .map((g, idx) => ({ ...g, rank: idx + 1 }));

    const latest = attempts[0] || null;
    res.json({
      latest,
      attempts,
      by_subject,
      by_track,
      rankings,
    });
  } catch (err) {
    console.error('[Exams] results summary error:', err);
    res.status(500).json({ error: 'Failed to load exam results' });
  }
});

module.exports = router;
