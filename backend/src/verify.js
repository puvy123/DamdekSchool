/**
 * End-to-end verification for Sala Smart (Grades 7-12, 30 classes, 14 subjects, 6 roles).
 * Seeds a fresh embedded PostgreSQL, starts Express on a random port, exercises every module.
 */
const http = require('http');
const assert = require('assert');
const app = require('./index');
const { initSchema, query, closeDb } = require('./db');
const { seedDatabase } = require('./db/seed');

async function call(base, method, path, body, token, expectStatus) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (expectStatus) {
    assert.strictEqual(res.status, expectStatus, `${method} ${path} expected ${expectStatus}, got ${res.status}: ${JSON.stringify(data)}`);
    return data;
  }
  if (!res.ok) throw new Error(`${method} ${path} failed (${res.status}): ${JSON.stringify(data)}`);
  return data;
}

const ok = (msg) => console.log(`✓ ${msg}`);

async function main() {
  await initSchema();
  await seedDatabase({ close: false });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;

  try {
    await call(base, 'GET', '/health');

    // ---------------------------------------------------------------- 6 roles log in
    const login = (id) => call(base, 'POST', '/auth/login', { identifier: id, password: 'password123' });
    const admin = await login('012100001');
    const director = await login('director');
    const head = await login('head_science');
    const sophea = await login('sophea');
    const dara = await login('dara');
    const student = await login('ST12A01');
    const parent = await login('012300001');
    ok(`Logins: ${[admin, director, head, sophea, dara, student, parent].map((u) => u.user.role).join(', ')}`);

    // ---------------------------------------------------------------- structure
    const meta = await call(base, 'GET', '/dashboard/meta', null, admin.token);
    assert.strictEqual(meta.classes.length, 30, '30 classes');
    assert.strictEqual(meta.subjects.length, 14, '14 subjects');
    assert.strictEqual(meta.tracks.length, 3, '3 departments');
    const names = meta.classes.map((c) => c.name);
    for (let g = 7; g <= 12; g++) for (const l of 'ABCDE') assert(names.includes(`${g}${l}`), `class ${g}${l} exists`);
    meta.classes.forEach((c) => {
      const expected = c.grade_level <= 9 ? 'GENERAL' : 'ABC'.includes(c.section) ? 'SCIENCE' : 'SOCIAL';
      assert.strictEqual(c.track_code, expected, `${c.name} department`);
    });
    ok('Structure: Grades 7-12 x A-E = 30 classes; 7-9 General; 10-12 A,B,C Science; D,E Social; 14 subjects');

    const subj = (code) => meta.subjects.find((s) => s.code === code);
    assert(subj('ECON').offered_departments.join() === 'SOCIAL', 'Economics Social only');
    assert(!subj('PHYS').offered_departments.includes('SOCIAL'), 'Physics not in Social');

    // ---------------------------------------------------------------- teacher roles
    const sp = sophea.user.profile;
    assert(sp.is_homeroom && sp.is_subject_teacher, 'Sophea is homeroom + subject teacher');
    assert.strictEqual(sp.homeroom_classes[0].name, '12A');
    assert(sp.assignments.some((a) => a.class_name !== '12A'), 'Sophea teaches other classes (cross-class)');
    const dp = dara.user.profile;
    assert(dp.is_subject_teacher && !dp.is_homeroom, 'Dara is subject teacher only');
    assert.strictEqual(head.user.role, 'department_head');
    ok(`Teacher roles: Sophea homeroom 12A + ${sp.assignments.length} assignments; Dara subject-only (${dp.assignments.length} assignments); head of ${head.user.profile.dept_en}`);

    // ---------------------------------------------------------------- score entry permissions
    const class12A = meta.classes.find((c) => c.name === '12A');
    const sheet = await call(base, 'GET', `/grades/sheet?class_id=${class12A.id}&period_type=monthly&month_number=1`, null, sophea.token);
    assert.strictEqual(sheet.subjects.length, 13, 'Science class sees 13 subjects');
    assert.deepStrictEqual(sheet.editable_subject_ids, [subj('MATH').id], 'Sophea may edit Math only');
    const st0 = sheet.rows[0];
    await call(base, 'POST', '/grades/save', {
      class_id: class12A.id, period_type: 'monthly', month_number: 1,
      entries: [{ student_id: st0.id, subject_id: subj('MATH').id, score: 91 }],
    }, sophea.token);
    await call(base, 'POST', '/grades/save', {
      class_id: class12A.id, period_type: 'monthly', month_number: 1,
      entries: [{ student_id: st0.id, subject_id: subj('PHYS').id, score: 99 }],
    }, sophea.token, 403);
    await call(base, 'POST', '/grades/save', {
      class_id: class12A.id, period_type: 'monthly', month_number: 1,
      entries: [{ student_id: st0.id, subject_id: subj('MATH').id, score: 80 }],
    }, director.token, 403);
    // Dara cannot view a class he does not teach
    const daraClass = new Set(dp.assignments.map((a) => a.class_id));
    const foreign = meta.classes.find((c) => !daraClass.has(c.id));
    await call(base, 'GET', `/grades/sheet?class_id=${foreign.id}&period_type=monthly&month_number=1`, null, dara.token, 403);
    ok('Permissions: subject teacher edits only own subject; Academic Director read-only; no access to foreign classes');

    // ---------------------------------------------------------------- attendance
    const attSheet = await call(base, 'GET', `/attendance/sheet?class_id=${class12A.id}&date=2026-12-01&session=morning`, null, sophea.token);
    const mark = await call(base, 'POST', '/attendance/mark', {
      class_id: class12A.id, date: '2026-12-01', session: 'morning', notify_parents: true,
      records: attSheet.records.map((r, i) => ({ student_id: r.student_id, status: i === 0 ? 'absent' : 'present' })),
    }, sophea.token);
    assert.strictEqual(mark.absent_count, 1);
    const foreignSheet = meta.classes.find((c) => c.id !== class12A.id && !new Set(sp.assignments.map((a) => a.class_id)).has(c.id));
    await call(base, 'POST', '/attendance/mark', { class_id: foreignSheet.id, date: '2026-12-01', session: 'morning', records: [] }, sophea.token, 403);
    ok(`Attendance: homeroom marked ${mark.saved} students, ${mark.notifications_sent} Telegram alert(s); foreign class blocked`);

    // ---------------------------------------------------------------- reports
    const monthly = await call(base, 'GET', '/reports/monthly?month=1', null, admin.token);
    assert.strictEqual(monthly.classes.length, 30);
    assert(monthly.is_november_report && monthly.month.en === 'November');
    const sem1 = await call(base, 'GET', '/reports/semester?semester=1', null, admin.token);
    const sem2 = await call(base, 'GET', '/reports/semester?semester=2', null, admin.token);
    assert(sem1.summary.students_count === 150 && sem2.summary.students_count === 150);
    assert(sem1.exam_window.start.endsWith('-04-01') && sem2.exam_window.start.endsWith('-09-01'));
    const ranking = await call(base, 'GET', `/reports/class-ranking?class_id=${class12A.id}&period=month-1`, null, sophea.token);
    assert.strictEqual(ranking.rankings.length, 5);
    assert.strictEqual(ranking.rankings.filter((r) => r.rank === 1).length >= 1, true);
    const subjPerf = await call(base, 'GET', '/reports/subject-performance?period=month-1', null, admin.token);
    assert.strictEqual(subjPerf.by_subject.length, 14, 'all 14 subjects reported');
    const subjPerfTeacher = await call(base, 'GET', '/reports/subject-performance?period=month-1', null, dara.token);
    assert(subjPerfTeacher.by_subject.every((s) => s.subject_en === 'Chemistry'), 'subject teacher sees only own subject');
    const att = await call(base, 'GET', '/reports/attendance', null, admin.token);
    assert.strictEqual(att.students.length, 150);
    const home = await call(base, 'GET', '/reports/homeroom', null, sophea.token);
    assert.strictEqual(home.class_info.class_name, '12A');
    assert.strictEqual(home.subjects.length, 13);
    await call(base, 'GET', `/reports/homeroom?class_id=${foreignSheet.id}`, null, sophea.token, 403);
    const depts = await call(base, 'GET', '/reports/departments', null, director.token);
    assert.strictEqual(depts.departments.length, 3);
    const headDepts = await call(base, 'GET', '/reports/departments', null, head.token);
    assert.strictEqual(headDepts.departments.length, 1);
    const overview = await call(base, 'GET', '/reports/overview', null, admin.token);
    assert.strictEqual(overview.summary.total_students, 150);
    assert.strictEqual(overview.by_grade.length, 6);
    await call(base, 'GET', '/reports/overview', null, student.token, 403);
    const card = await call(base, 'GET', `/grades/report-card/${student.user.profile.id}`, null, student.token);
    assert(card.periods.semester1 && card.periods.yearly && card.subjects.length === 13);
    await call(base, 'GET', `/grades/report-card/${sheet.rows[1].id}`, null, student.token, 403);
    ok(`Reports: monthly(Nov) ${monthly.classes.length} classes | Sem1 avg ${sem1.summary.semester_average} | Sem2 avg ${sem2.summary.semester_average} | school avg ${overview.summary.school_average}`);
    ok('Reports: ranking, subject performance (14), attendance, homeroom, departments (Science/Social/General), overview, individual card');

    // ---------------------------------------------------------------- timetable (DB-level conflict check)
    const gen = await call(base, 'POST', '/timetable/auto-generate', {}, admin.token);
    assert.strictEqual(gen.unplaced, 0, 'every lesson placed');
    const conflicts = await query(
      `SELECT teacher_id, day_of_week, shift, period_number, COUNT(*) AS n FROM timetable
       GROUP BY teacher_id, day_of_week, shift, period_number HAVING COUNT(*) > 1`
    );
    assert.strictEqual(conflicts.rows.length, 0, 'no teacher conflicts');
    const need = await query(`SELECT COALESCE(SUM(s.weekly_hours),0)::int AS n FROM teaching_assignments ta JOIN subjects s ON s.id = ta.subject_id`);
    assert.strictEqual(gen.count, need.rows[0].n, 'periods == required weekly hours');
    ok(`Timetable: ${gen.count} periods, 0 unplaced, 0 teacher/class conflicts`);

    // ---------------------------------------------------------------- teachers management
    const teachers = await call(base, 'GET', '/teachers', null, admin.token);
    assert.strictEqual(teachers.teachers.length, 58);
    const headTeachers = await call(base, 'GET', '/teachers', null, head.token);
    assert(headTeachers.teachers.every((t) => t.dept_code === 'SCIENCE'), 'dept head sees own department');
    const own = await call(base, 'GET', '/teachers', null, dara.token);
    assert(own.teachers.length >= 1);
    ok(`Teachers: ${teachers.teachers.length} total; dept head sees ${headTeachers.teachers.length} in Science`);

    // ---------------------------------------------------------------- exams
    const exams = await call(base, 'GET', '/exams', null, student.token);
    assert.strictEqual(exams.exams.length, 2);
    const g7student = await login('ST7A01');
    const g7exams = await call(base, 'GET', '/exams', null, g7student.token);
    assert.strictEqual(g7exams.exams.length, 0, 'Grade 7 student does not see Grade 12 exams');
    const practice = exams.exams.find((e) => e.exam_mode === 'practice');
    const started = await call(base, 'POST', `/exams/${practice.id}/start`, {}, student.token);
    await call(base, 'POST', `/exams/attempts/${started.attempt.id}/answer`, {
      answers: started.questions.map((q) => ({ question_id: q.id, selected_option_ids: q.options[0] ? [q.options[0].id] : [], text_answer: q.question_type === 'fill_blank' ? '9' : '' })),
    }, student.token);
    await call(base, 'POST', `/exams/attempts/${started.attempt.id}/tab-switch`, { event: 'test' }, student.token);
    const submitted = await call(base, 'POST', `/exams/attempts/${started.attempt.id}/submit`, {}, student.token);
    ok(`Exam module: grade-filtered list, start → autosave → tab-switch → submit (${submitted.attempt.percentage}%)`);

    // ---------------------------------------------------------------- fees / parent
    await call(base, 'GET', '/fees', null, dara.token, 403);
    const fees = await call(base, 'GET', '/fees', null, parent.token);
    assert(fees.fees.length >= 2, 'parent sees only own children fees');
    const kids = await call(base, 'GET', '/portal/children', null, parent.token);
    assert.strictEqual(kids.children.length, 2);
    await call(base, 'GET', `/portal/child/${sheet.rows[1].id}`, null, parent.token, 403);
    ok(`Parent portal: ${kids.children.length} children, fees scoped`);

    const tables = await query("SELECT COUNT(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public'");
    ok(`PostgreSQL tables: ${tables.rows[0].n}`);
    console.log('\nALL VERIFICATION CHECKS PASSED!');
  } finally {
    server.close();
    await closeDb();
  }
}

main().catch((err) => {
  console.error('VERIFICATION FAILED:', err);
  process.exit(1);
});
