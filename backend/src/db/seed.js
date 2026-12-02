const bcrypt = require('bcryptjs');
const { query, initSchema, closeDb, bulkInsert } = require('./index');
const { autoGenerateTimetable } = require('../services/timetableGen');
const { currentAcademicYear, fmtDate } = require('../services/calendar');
const D = require('./seedData');

const LETTERS = ['A', 'B', 'C', 'D', 'E'];
const pad = (n, w) => String(n).padStart(w, '0');

function makePerson(counters, gender) {
  const idx = counters[gender]++;
  const sn = D.SURNAMES[(idx * 7 + 3) % D.SURNAMES.length];
  const list = gender === 'F' ? D.FEMALE_NAMES : D.MALE_NAMES;
  const gn = list[(idx * 5 + 1) % list.length];
  return { kh: `${sn[0]} ${gn[0]}`, en: `${sn[1]} ${gn[1]}` };
}

/**
 * Seeds the full school: Grades 7-12 x classes A-E (30 classes), 14 subjects,
 * departments, teachers with assignments & homerooms, students, scores, attendance,
 * timetable, fees, announcements and the exam module.
 *
 * SEED_FULL_YEAR=1 additionally seeds all 10 months, both semester exams and BacII mock scores.
 */
async function seedDatabase(options = { close: true }) {
  await initSchema();

  const existing = await query('SELECT COUNT(*)::int AS cnt FROM users');
  if (existing.rows[0].cnt > 0) {
    console.log('[Seed] Database already contains data. Skipping seed.');
    if (options.close) await closeDb();
    return;
  }

  const YEAR = currentAcademicYear();
  const FULL = process.env.SEED_FULL_YEAR !== '0';
  console.log(`[Seed] Seeding Sala Smart (សាលាឆ្លាត) for academic year ${YEAR}${FULL ? ' (full year demo data)' : ''}...`);
  const passwordHash = await bcrypt.hash('password123', 10);
  const counters = { M: 0, F: 0 };

  // ---------------------------------------------------------------- tracks (departments)
  const trackRows = {};
  for (const t of D.TRACKS) {
    const r = await query(
      'INSERT INTO tracks (code, name_kh, name_en, description_kh, description_en) VALUES ($1,$2,$3,$4,$5) RETURNING *',
      [t.code, t.kh, t.en, t.dkh, t.den]
    );
    trackRows[t.code] = r.rows[0];
  }

  // ---------------------------------------------------------------- subjects (14)
  const subjectRows = {};
  for (let i = 0; i < D.SUBJECTS.length; i++) {
    const s = D.SUBJECTS[i];
    const r = await query(
      `INSERT INTO subjects (code, name_kh, name_en, max_score, coefficient, weekly_hours, offered_departments, sort_order)
       VALUES ($1,$2,$3,100,1,$4,$5::jsonb,$6) RETURNING *`,
      [s.code, s.kh, s.en, s.hours, JSON.stringify(s.depts), i + 1]
    );
    subjectRows[s.code] = r.rows[0];
  }

  // ---------------------------------------------------------------- management users
  const adminUser = (await query(
    `INSERT INTO users (username, phone, email, password_hash, role, full_name_kh, full_name_en, telegram_chat_id)
     VALUES ('admin','012100001','admin@salasmart.edu.kh',$1,'admin','នាយក សុខ វណ្ណា','Principal Sok Vanna','demo_admin_chat') RETURNING *`,
    [passwordHash]
  )).rows[0];
  await query(
    `INSERT INTO users (username, phone, email, password_hash, role, full_name_kh, full_name_en)
     VALUES ('director','012100002','director@salasmart.edu.kh',$1,'academic_director','នាយករងបច្ចេកទេស ម៉ៅ សុជាតិ','Academic Director Mao Sochet')`,
    [passwordHash]
  );

  // ---------------------------------------------------------------- classes (6 grades x 5 sections)
  const classes = [];
  for (let g = 7; g <= 12; g++) {
    for (let li = 0; li < 5; li++) {
      const letter = LETTERS[li];
      const dept = g < 10 ? 'GENERAL' : li < 3 ? 'SCIENCE' : 'SOCIAL';
      const shift = li < 3 ? 'morning' : 'afternoon';
      const roomNo = li < 3 ? li + 1 : li - 2; // rooms are shared between the two shifts
      const room = `R${g}0${roomNo}`;
      const r = await query(
        `INSERT INTO classes (name, grade_level, section, track_id, academic_year, shift, room)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [`${g}${letter}`, g, letter, trackRows[dept].id, YEAR, shift, room]
      );
      classes.push({ ...r.rows[0], dept });
    }
  }
  const classByName = new Map(classes.map((c) => [c.name, c]));
  const subjByCode = Object.fromEntries(D.SUBJECTS.map((s) => [s.code, s]));

  // ---------------------------------------------------------------- teachers (by department & specialty)
  const plan = [];
  for (const dept of ['SCIENCE', 'SOCIAL', 'GENERAL']) {
    const dClasses = classes.filter((c) => c.dept === dept);
    for (const group of D.TEACHER_GROUPS) {
      const offered = group.filter((code) => subjByCode[code].depts.includes(dept));
      if (!offered.length) continue;
      const demand = dClasses.length * offered.reduce((a, code) => a + subjByCode[code].hours, 0);
      const n = Math.max(1, Math.ceil(demand / 18));
      for (let k = 0; k < n; k++) plan.push({ dept, group: offered });
    }
  }

  const HEAD_GROUP = { GENERAL: 'KHMR', SCIENCE: 'PHYS', SOCIAL: 'HIST' };
  const headPlanIdx = {};
  plan.forEach((p, i) => {
    if (headPlanIdx[p.dept] === undefined && p.group[0] === HEAD_GROUP[p.dept]) headPlanIdx[p.dept] = i;
  });
  const daraIdx = plan.findIndex((p) => p.dept === 'SCIENCE' && p.group[0] === 'CHEM');

  const teachers = [];
  for (let i = 0; i < plan.length; i++) {
    const p = plan[i];
    const code = `TC${pad(i + 1, 3)}`;
    const gender = i === 0 ? 'F' : i === daraIdx ? 'M' : i % 2 === 0 ? 'M' : 'F';
    let name = makePerson(counters, gender);
    let username = code.toLowerCase();
    let phone = `0122${pad(i + 1, 5)}`;
    let role = 'teacher';
    if (i === 0) { name = { kh: 'ចាន់ សុភា', en: 'Chan Sophea' }; username = 'sophea'; }
    if (i === daraIdx) { name = { kh: 'គឹម ដារ៉ា', en: 'Kim Dara' }; username = 'dara'; }
    const headDept = Object.keys(headPlanIdx).find((d) => headPlanIdx[d] === i);
    if (headDept) {
      role = 'department_head';
      username = `head_${headDept.toLowerCase()}`;
      phone = `01211000${headDept === 'GENERAL' ? 1 : headDept === 'SCIENCE' ? 2 : 3}`;
    }
    const subjectIds = p.group.map((c) => subjectRows[c].id);
    const specEn = p.group.map((c) => subjByCode[c].en).join(' & ');
    const specKh = p.group.map((c) => subjByCode[c].kh).join(' និង ');

    const u = (await query(
      `INSERT INTO users (username, phone, email, password_hash, role, full_name_kh, full_name_en)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [username, phone, `${username}@salasmart.edu.kh`, passwordHash, role, name.kh, name.en]
    )).rows[0];
    const t = (await query(
      `INSERT INTO teachers (user_id, teacher_code, name_kh, name_en, gender, phone, track_id,
                             specialization_kh, specialization_en, subject_ids, max_hours_per_week)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,20) RETURNING *`,
      [u.id, code, name.kh, name.en, gender, phone, trackRows[p.dept].id, specKh, specEn, JSON.stringify(subjectIds)]
    )).rows[0];
    teachers.push({ ...t, user: u, dept: p.dept, group: p.group, hours: 0, role });
  }
  for (const [dept, idx] of Object.entries(headPlanIdx)) {
    await query('UPDATE tracks SET head_teacher_id = $1 WHERE id = $2', [teachers[idx].id, trackRows[dept].id]);
  }

  // Sample leave requests for teacher management
  if (teachers.length > 2) {
    await query(
      `INSERT INTO teacher_leaves (teacher_id, start_date, end_date, reason, status)
       VALUES ($1, CURRENT_DATE + INTERVAL '3 days', CURRENT_DATE + INTERVAL '4 days', 'Family ceremony in Siem Reap / ចូលរួមពិធីគ្រួសារនៅសៀមរាប', 'pending')`,
      [teachers[daraIdx >= 0 ? daraIdx : 1].id]
    );
  }

  // ---------------------------------------------------------------- teaching assignments
  const assignments = [];
  const teacherUserByClassSubject = new Map();
  for (const cls of classes) {
    const offered = D.SUBJECTS.filter((s) => s.depts.includes(cls.dept));
    for (const s of offered) {
      const pool = teachers.filter((t) => t.dept === cls.dept && t.group.includes(s.code));
      pool.sort((a, b) => a.hours - b.hours || a.id - b.id);
      const chosen = pool[0];
      chosen.hours += s.hours;
      assignments.push({ teacher: chosen, cls, subject: s.code });
      teacherUserByClassSubject.set(`${cls.id}-${subjectRows[s.code].id}`, chosen.user.id);
    }
  }
  await bulkInsert(
    'teaching_assignments',
    ['teacher_id', 'class_id', 'subject_id', 'academic_year'],
    assignments.map((a) => [a.teacher.id, a.cls.id, subjectRows[a.subject].id, YEAR])
  );

  // ---------------------------------------------------------------- homeroom teachers (1 per class)
  const HOME_OK = ['MATH', 'PHYS', 'BIO', 'KHMR', 'HIST', 'ENGL', 'MORAL', 'EARTH', 'GEOG', 'ECON'];
  const usedHome = new Set();
  const homeroomOf = new Map();
  const teachersOfClass = (cls) => [...new Set(assignments.filter((a) => a.cls.id === cls.id).map((a) => a.teacher))];
  const setHome = (cls, t) => { homeroomOf.set(cls.id, t); usedHome.add(t.id); };

  const sophea = teachers[0];
  const c12A = classByName.get('12A');
  if (teachersOfClass(c12A).some((t) => t.id === sophea.id)) setHome(c12A, sophea);
  for (const cls of classes) {
    if (homeroomOf.has(cls.id)) continue;
    const cands = teachersOfClass(cls).filter((t) => !usedHome.has(t.id));
    const preferred = cands.filter((t) => HOME_OK.includes(t.group[0]));
    const pool = (preferred.length ? preferred : cands).sort((a, b) => a.hours - b.hours || a.id - b.id);
    setHome(cls, pool[0]);
  }
  for (const cls of classes) {
    await query('UPDATE classes SET homeroom_teacher_id = $1 WHERE id = $2', [homeroomOf.get(cls.id).id, cls.id]);
  }

  // ---------------------------------------------------------------- parents
  const parentsData = [
    { username: 'parent1', phone: '012300001', kh: 'លោក សុខ ចន្ថា', en: 'Mr. Sok Chantha', occ: 'Business Owner', addr: 'Phnom Penh, Toul Kork', tg: 'demo_tg_parent1' },
    { username: 'parent2', phone: '012300002', kh: 'លោកស្រី លឹម សុខា', en: 'Mrs. Lim Sokha', occ: 'Accountant', addr: 'Phnom Penh, Boeung Keng Kang', tg: 'demo_tg_parent2' },
    { username: 'parent3', phone: '012300003', kh: 'លោក វ៉ាន់ សារឿន', en: 'Mr. Vann Saroeun', occ: 'Civil Servant', addr: 'Phnom Penh, Daun Penh', tg: 'demo_tg_parent3' },
    { username: 'parent4', phone: '012300004', kh: 'លោកស្រី ចាន់ ម៉ាលី', en: 'Mrs. Chan Maly', occ: 'Pharmacist', addr: 'Phnom Penh, Sen Sok', tg: 'demo_tg_parent4' },
  ];
  const parents = [];
  for (const p of parentsData) {
    const u = (await query(
      `INSERT INTO users (username, phone, password_hash, role, full_name_kh, full_name_en, telegram_chat_id)
       VALUES ($1,$2,$3,'parent',$4,$5,$6) RETURNING *`,
      [p.username, p.phone, passwordHash, p.kh, p.en, p.tg]
    )).rows[0];
    const par = (await query(
      `INSERT INTO parents (user_id, name_kh, name_en, phone, telegram_chat_id, occupation, address)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [u.id, p.kh, p.en, p.phone, p.tg, p.occ, p.addr]
    )).rows[0];
    parents.push({ user: u, parent: par });
  }
  const PARENT_LINKS = { ST12A01: 0, ST9B01: 0, ST12A02: 1, ST11D01: 2, ST8A01: 3 };

  // ---------------------------------------------------------------- students (5 per class = 150)
  const students = [];
  const parentStudentRows = [];
  let seq = 0;
  for (const cls of classes) {
    for (let k = 0; k < 5; k++) {
      seq++;
      const gender = k % 2 === 0 ? 'M' : 'F';
      const person = makePerson(counters, gender);
      const code = `ST${cls.name}${pad(k + 1, 2)}`;
      const birthYear = 2026 - 6 - cls.grade_level;
      const dob = `${birthYear}-${pad((seq % 12) + 1, 2)}-${pad((seq % 27) + 1, 2)}`;
      const linkIdx = PARENT_LINKS[code];
      const linked = linkIdx !== undefined ? parents[linkIdx].parent : null;
      const phone = `015${pad(100000 + seq, 6)}`;

      const u = (await query(
        `INSERT INTO users (username, phone, email, password_hash, role, full_name_kh, full_name_en)
         VALUES ($1,$2,$3,$4,'student',$5,$6) RETURNING id`,
        [code.toLowerCase(), phone, `${code.toLowerCase()}@student.salasmart.edu.kh`, passwordHash, person.kh, person.en]
      )).rows[0];

      const st = (await query(
        `INSERT INTO students (user_id, student_code, name_kh, name_en, gender, dob, grade_level, class_id, track_id,
                               parent_id, parent_name, parent_phone, parent_telegram_chat_id, address, documents)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb) RETURNING *`,
        [
          u.id, code, person.kh, person.en, gender, dob, cls.grade_level, cls.id, cls.track_id,
          linked ? linked.id : null,
          linked ? linked.name_en : `Parent of ${person.en}`,
          linked ? linked.phone : `016${pad(200000 + seq, 6)}`,
          linked ? linked.telegram_chat_id : `tg_parent_${seq}`,
          D.ADDRESSES[seq % D.ADDRESSES.length],
          JSON.stringify([
            { name: 'Birth Certificate.pdf', type: 'birth_certificate', uploaded_at: '2026-10-15' },
            { name: 'Previous School Record.pdf', type: 'previous_record', uploaded_at: '2026-10-15' },
          ]),
        ]
      )).rows[0];
      students.push({ ...st, cls, idx: seq });
      if (linked) parentStudentRows.push([linked.id, st.id, 'parent']);
    }
  }
  await bulkInsert('parent_students', ['parent_id', 'student_id', 'relationship'], parentStudentRows);

  // ---------------------------------------------------------------- attendance (last 7 days, Mon-Sat)
  const statuses = ['present', 'present', 'present', 'present', 'present', 'present', 'present', 'present', 'late', 'absent', 'permission'];
  const attRows = [];
  for (let d = 6; d >= 0; d--) {
    const dt = new Date();
    dt.setDate(dt.getDate() - d);
    if (dt.getDay() === 0) continue;
    const date = fmtDate(dt);
    students.forEach((st, i) => {
      const status = statuses[(i * 3 + d * 5) % statuses.length];
      attRows.push([st.id, st.class_id, date, st.cls.shift, status, homeroomOf.get(st.class_id).user.id, status === 'absent']);
    });
  }
  await bulkInsert(
    'attendance',
    ['student_id', 'class_id', 'attendance_date', 'session', 'status', 'marked_by', 'telegram_notified'],
    attRows
  );

  // ---------------------------------------------------------------- scores
  const monthsToSeed = FULL ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] : [1];
  const scoreRows = [];
  const scoreCols = ['student_id', 'subject_id', 'class_id', 'academic_year', 'period_type', 'month_number', 'score', 'max_score', 'entered_by'];
  students.forEach((st, i) => {
    const base = 0.45 + ((i * 37) % 51) / 100; // 0.45 .. 0.95
    const offered = D.SUBJECTS.filter((s) => s.depts.includes(st.cls.dept));
    offered.forEach((s, sIdx) => {
      const subjId = subjectRows[s.code].id;
      const by = teacherUserByClassSubject.get(`${st.class_id}-${subjId}`);
      const sc = (bonus, salt) => {
        const v = 100 * (base + (((i * 3 + sIdx * 5 + salt) % 13) - 6) * 0.012 + bonus);
        return Math.min(100, Math.max(20, Math.round(v * 2) / 2));
      };
      monthsToSeed.forEach((m) => {
        scoreRows.push([st.id, subjId, st.class_id, YEAR, 'monthly', m, sc(m * 0.004, m), 100, by]);
      });
      if (FULL) {
        scoreRows.push([st.id, subjId, st.class_id, YEAR, 'semester1', 0, sc(0.02, 21), 100, by]);
        scoreRows.push([st.id, subjId, st.class_id, YEAR, 'semester2', 0, sc(0.03, 22), 100, by]);
      }
      if (st.grade_level === 12) {
        scoreRows.push([st.id, subjId, st.class_id, YEAR, 'bacii_prep', 1, sc(0.03, 31), 100, by]);
      }
    });
  });
  await bulkInsert('scores', scoreCols, scoreRows);

  // ---------------------------------------------------------------- timetable (conflict-free)
  const tt = await autoGenerateTimetable(YEAR);

  // ---------------------------------------------------------------- fees
  const feeStatuses = ['paid', 'paid', 'paid', 'pending', 'partial', 'overdue'];
  const methods = ['khqr', 'aba', 'wing', 'cash'];
  const feeRows = [];
  students.forEach((st, i) => {
    const status = feeStatuses[i % feeStatuses.length];
    const amount = st.grade_level >= 10 ? 45 : 35;
    const paid = status === 'paid' ? amount : status === 'partial' ? 20 : 0;
    feeRows.push([
      st.id, 'ថ្លៃចុះឈ្មោះ និង ឯកសារសិក្សា ' + YEAR, `Registration & Study Materials ${YEAR}`, 'registration',
      amount, paid, 'USD', '2026-12-20', status,
      paid > 0 ? methods[i % methods.length] : null,
      paid > 0 ? `RCP-2026-${pad(1001 + i, 4)}` : null,
      paid > 0 ? new Date().toISOString() : null,
    ]);
    if (st.grade_level === 12) {
      const exPaid = i % 2 === 0;
      feeRows.push([
        st.id, 'ថ្លៃបំប៉នត្រៀមប្រឡងបាក់ឌុប (ថ្នាក់ទី១២)', 'Grade 12 BacII Prep Extra Class', 'extra_class',
        25, exPaid ? 25 : 0, 'USD', '2027-01-10', exPaid ? 'paid' : 'pending',
        exPaid ? 'khqr' : null, exPaid ? `RCP-BAC-${pad(2001 + i, 4)}` : null, exPaid ? new Date().toISOString() : null,
      ]);
    }
  });
  await bulkInsert(
    'fees',
    ['student_id', 'title_kh', 'title_en', 'fee_type', 'amount', 'paid_amount', 'currency', 'due_date', 'status', 'payment_method', 'receipt_number', 'paid_at'],
    feeRows
  );

  // ---------------------------------------------------------------- announcements & calendar
  const announcementsData = [
    {
      kh: 'របាយការណ៍ពិន្ទុប្រចាំខែវិច្ឆិកា ត្រូវបានបង្ហាញហើយ',
      en: 'November Monthly Academic Performance Report is now available',
      ckh: 'របាយការណ៍លទ្ធផលសិក្សាប្រចាំខែវិច្ឆិកា (ខែទី១ នៃឆ្នាំសិក្សា) អាចមើលបានក្នុងម៉ឺនុយ «របាយការណ៍»។',
      cen: 'The November (Month 1) monthly academic performance report is available under "Reports".',
      cat: 'general', date: '2026-11-30', tg: true,
    },
    {
      kh: 'ការប្រឡងឆមាសទី១ (បន្ទាប់ពី ៥ ខែដំបូង)',
      en: 'Semester 1 Examination (after the first five months)',
      ckh: 'ការប្រឡងឆមាសទី១ នឹងប្រព្រឹត្តទៅចាប់ពីថ្ងៃទី១ ដល់ទី៧ ខែមេសា បន្ទាប់ពីចប់ការសិក្សា ៥ ខែដំបូង (វិច្ឆិកា - មីនា)។',
      cen: 'The Semester 1 Examination is held 1-7 April, after the first five months (November - March).',
      cat: 'exam', date: '2027-04-01', tg: true,
    },
    {
      kh: 'ការប្រឡងឆមាសទី២ (បន្ទាប់ពី ៥ ខែបន្ទាប់)',
      en: 'Semester 2 Examination (after the second five months)',
      ckh: 'ការប្រឡងឆមាសទី២ នឹងប្រព្រឹត្តទៅចាប់ពីថ្ងៃទី១ ដល់ទី៧ ខែកញ្ញា បន្ទាប់ពីចប់ការសិក្សា ៥ ខែ (មេសា - សីហា)។',
      cen: 'The Semester 2 Examination is held 1-7 September, after the second five months (April - August).',
      cat: 'exam', date: '2027-09-01', tg: false,
    },
    {
      kh: 'ពិធីបុណ្យចូលឆ្នាំថ្មីប្រពៃណីជាតិខ្មែរ (ឈប់សម្រាក)',
      en: 'Khmer New Year Holiday (Chaul Chnam Thmey)',
      ckh: 'សាលានឹងឈប់សម្រាកចាប់ពីថ្ងៃទី១៤ ដល់ ១៦ មេសា។ សួស្តីឆ្នាំថ្មី!',
      cen: 'School will be closed from April 14-16 for Khmer New Year. Happy New Year!',
      cat: 'holiday', date: '2027-04-14', tg: true,
    },
    {
      kh: 'ពិធីបុណ្យភ្ជុំបិណ្ឌប្រពៃណីជាតិ (ឈប់សម្រាក)',
      en: 'Pchum Ben Festival Holiday',
      ckh: 'សាលាឈប់សម្រាកក្នុងឱកាសពិធីបុណ្យភ្ជុំបិណ្ឌ។',
      cen: 'School closed for the Pchum Ben Festival.',
      cat: 'holiday', date: '2026-10-10', tg: false,
    },
    {
      kh: 'ការប្រឡងសាកល្បងបាក់ឌុបលើកទី២ សម្រាប់ថ្នាក់ទី១២',
      en: 'Grade 12 BacII Mock Exam #2',
      ckh: 'សិស្សថ្នាក់ទី១២ ទាំងអស់ត្រូវចូលរួមប្រឡងសាកល្បងតាមប្រព័ន្ធ Sala Smart។',
      cen: 'All Grade 12 students must attend Mock Exam #2 on Sala Smart.',
      cat: 'event', date: '2026-12-18', tg: true,
    },
  ];
  for (const a of announcementsData) {
    await query(
      `INSERT INTO announcements (title_kh, title_en, content_kh, content_en, category, event_date, push_telegram, telegram_sent_at, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [a.kh, a.en, a.ckh, a.cen, a.cat, a.date, a.tg, a.tg ? new Date().toISOString() : null, adminUser.id]
    );
  }

  // ---------------------------------------------------------------- question bank + 2 exams (Grade 12 Science)
  const teacherUserId = sophea.user.id;
  const insertedQuestions = [];
  for (const q of D.QUESTIONS) {
    const qRow = (await query(
      `INSERT INTO questions (subject_id, grade_level, track_id, chapter, difficulty, question_type,
                              prompt_kh, prompt_en, image_url, correct_answer, explanation_kh, explanation_en, points, created_by)
       VALUES ($1,12,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
      [subjectRows[q.subj].id, trackRows.SCIENCE.id, q.ch, q.diff, q.type, q.pkh, q.pen, q.img || null,
        q.correct || null, q.ekh, q.een, q.pts, teacherUserId]
    )).rows[0];
    const opts = [];
    for (let i = 0; i < (q.options || []).length; i++) {
      const o = q.options[i];
      const oRow = (await query(
        `INSERT INTO question_options (question_id, option_key, text_kh, text_en, is_correct, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [qRow.id, String.fromCharCode(65 + i), o.kh, o.en, o.ok, i + 1]
      )).rows[0];
      opts.push(oRow);
    }
    insertedQuestions.push({ ...qRow, options: opts, subjCode: q.subj });
  }

  const startWindow = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const endWindow = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
  const mkExam = async (titleKh, titleEn, dKh, dEn, subj, mode, duration, attempts, shuffleQ, code) => (await query(
    `INSERT INTO exams (title_kh, title_en, description_kh, description_en, subject_id, grade_level, track_id, class_id,
                        exam_mode, start_time, end_time, duration_minutes, max_attempts, shuffle_questions, shuffle_answers,
                        passing_score, show_result, access_code, status, created_by)
     VALUES ($1,$2,$3,$4,$5,12,$6,$7,$8,$9,$10,$11,$12,$13,true,50,true,$14,'published',$15) RETURNING *`,
    [titleKh, titleEn, dKh, dEn, subjectRows[subj].id, trackRows.SCIENCE.id, classByName.get('12A').id,
      mode, startWindow, endWindow, duration, attempts, shuffleQ, code, teacherUserId]
  )).rows[0];

  const exam1 = await mkExam(
    'ប្រឡងពាក់កណ្តាលឆមាស គណិតវិទ្យា ថ្នាក់ទី១២', 'Grade 12 Mathematics Midterm Exam',
    'រួមមានសំណួរពហុជ្រើសរើស បំពេញចន្លោះ រូបភាព និងសំណួរសរសេរ។',
    'Includes multiple choice, true/false, image diagram, fill-in-the-blank, and essay questions.',
    'MATH', 'online', 45, 2, true, 'MATH12'
  );
  const exam2 = await mkExam(
    'លំហាត់អនុវត្តវិញ្ញាសាបាក់ឌុបចាស់ រូបវិទ្យា ថ្នាក់ទី១២', 'Grade 12 Physics Past BacII Practice Exam',
    'អនុវត្តដោយសេរី (មិនគិតពិន្ទុ)។', 'Ungraded practice mode using past national exam questions.',
    'PHYS', 'practice', 30, 10, false, null
  );

  const mathQs = insertedQuestions.filter((q) => q.subjCode === 'MATH');
  const physQs = insertedQuestions.filter((q) => q.subjCode === 'PHYS');
  await bulkInsert('exam_questions', ['exam_id', 'question_id', 'sort_order', 'points'],
    [...mathQs.map((q, i) => [exam1.id, q.id, i + 1, q.points]), ...physQs.map((q, i) => [exam2.id, q.id, i + 1, q.points])]);

  // Sample attempts for the first 5 students of class 12A
  const seedAttempt = async (exam, qs, st, who, isPractice, pendingEssay) => {
    let auto = 0;
    let manual = 0;
    let max = 0;
    const answerRows = [];
    qs.forEach((q, j) => {
      const pts = Number(q.points);
      max += pts;
      const right = (who * 3 + j) % 5 !== 0;
      if (q.question_type === 'essay') {
        const mp = pendingEssay ? null : 14;
        if (mp) manual += mp;
        answerRows.push([null, q.id, '[]', "Find f'(x)=0 for the critical points, then check the sign change of f'(x). Example: f(x)=x^2 has a minimum at x=0.", mp !== null ? true : null, 0, mp, mp !== null ? 'Good explanation! / ពន្យល់បានល្អ!' : null]);
      } else if (q.options.length) {
        const correct = q.options.filter((o) => o.is_correct).map((o) => o.id);
        const wrong = q.options.filter((o) => !o.is_correct).map((o) => o.id);
        const chosen = right ? correct : [wrong[0]];
        if (right) auto += pts;
        answerRows.push([null, q.id, JSON.stringify(chosen), null, right, right ? pts : 0, null, null]);
      } else {
        if (right) auto += pts;
        answerRows.push([null, q.id, '[]', right ? q.correct_answer : '0', right, right ? pts : 0, null, null]);
      }
    });
    const total = auto + manual;
    const pct = max ? Math.round((total / max) * 10000) / 100 : 0;
    const att = (await query(
      `INSERT INTO exam_attempts (exam_id, student_id, attempt_number, started_at, submitted_at, status,
                                  auto_score, manual_score, total_score, max_score, percentage, passed, tab_switches, is_practice)
       VALUES ($1,$2,1,NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days' + INTERVAL '32 minutes',$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [exam.id, st.id, pendingEssay ? 'submitted' : 'graded', auto, manual, total, max, pct, pct >= 50, who === 3 ? 2 : 0, isPractice]
    )).rows[0];
    for (const r of answerRows) {
      r[0] = att.id;
      await query(
        `INSERT INTO exam_answers (attempt_id, question_id, selected_option_ids, text_answer, is_correct, auto_points, manual_points, teacher_feedback)
         VALUES ($1,$2,$3::jsonb,$4,$5,$6,$7,$8)`,
        r
      );
    }
  };
  const g12A = students.filter((s) => s.cls.name === '12A');
  for (let who = 0; who < g12A.length; who++) {
    await seedAttempt(exam1, mathQs, g12A[who], who, false, who === 1);
    if (who === 0) await seedAttempt(exam2, physQs, g12A[who], 7, true, false);
  }

  // ---------------------------------------------------------------- messages & log
  const firstChild = students.find((s) => s.student_code === 'ST12A01');
  await query(
    `INSERT INTO messages (sender_id, recipient_id, student_id, subject, body) VALUES ($1,$2,$3,$4,$5)`,
    [parents[0].user.id, sophea.user.id, firstChild.id,
      "សួរសុខទុក្ខការសិក្សា / Asking about my child's Math progress",
      'ជម្រាបសួរអ្នកគ្រូ សុភា! តើកូនខ្ញុំរៀនគណិតវិទ្យាយ៉ាងម៉េចដែរ? / Hello Teacher Sophea, how is my child doing in Math?']
  );
  await query(
    `INSERT INTO messages (sender_id, recipient_id, student_id, subject, body) VALUES ($1,$2,$3,$4,$5)`,
    [sophea.user.id, parents[0].user.id, firstChild.id, 'Re: Math progress',
      'ជម្រាបសួរលោកពូ! កូនរៀនបានល្អ។ / Hello! Your child is doing well and scored well this month.']
  );
  await query(
    `INSERT INTO notification_logs (channel, recipient, message, status)
     VALUES ('telegram','demo_tg_parent1','សាលាឆ្លាត: របាយការណ៍ប្រចាំខែវិច្ឆិកា ត្រូវបានបង្ហាញហើយ។','sent')`
  );

  const homeCount = new Set([...homeroomOf.values()].map((t) => t.id)).size;
  console.log(
    `[Seed] Done! ${classes.length} classes (Grades 7-12 x A-E), ${D.SUBJECTS.length} subjects, ${teachers.length} teachers ` +
    `(${homeCount} homerooms, ${assignments.length} teaching assignments), ${students.length} students, ` +
    `${scoreRows.length} scores, ${tt.count} timetable periods, 2 exams.`
  );
  if (options.close) await closeDb();
}

if (require.main === module) {
  seedDatabase({ close: true }).catch((err) => {
    console.error('[Seed] Error:', err);
    process.exitCode = 1;
  });
}

module.exports = { seedDatabase };
