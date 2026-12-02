const { query, withTransaction, bulkInsert } = require('../db');

const DAYS = 6; // Monday - Saturday
const PERIODS = 5; // periods per shift

const SHIFT_PERIODS = {
  morning: [
    { period: 1, start: '07:00', end: '07:50' },
    { period: 2, start: '07:55', end: '08:45' },
    { period: 3, start: '08:50', end: '09:40' },
    { period: 4, start: '09:50', end: '10:40' },
    { period: 5, start: '10:45', end: '11:35' },
  ],
  afternoon: [
    { period: 1, start: '13:00', end: '13:50' },
    { period: 2, start: '13:55', end: '14:45' },
    { period: 3, start: '14:50', end: '15:40' },
    { period: 4, start: '15:50', end: '16:40' },
    { period: 5, start: '16:45', end: '17:35' },
  ],
};

/**
 * Conflict-free scheduling via bipartite edge colouring.
 * Every lesson is an edge (class -- teacher); a colour is a time slot.
 * A proper edge colouring means no class and no teacher is ever double-booked.
 * By Konig's theorem K = max(class load, teacher load) colours always suffice.
 */
function edgeColour(edges, K) {
  const U = new Map();
  const V = new Map();
  const dayCount = new Map(); // `${class}|${subject}` -> counts per day
  const getU = (u) => { let a = U.get(u); if (!a) { a = new Array(K).fill(-1); U.set(u, a); } return a; };
  const getV = (v) => { let a = V.get(v); if (!a) { a = new Array(K).fill(-1); V.set(v, a); } return a; };
  const days = (g) => { let a = dayCount.get(g); if (!a) { a = new Array(DAYS).fill(0); dayCount.set(g, a); } return a; };
  const colour = new Array(edges.length).fill(-1);

  const assign = (i, c) => {
    colour[i] = c;
    getU(edges[i].u)[c] = i;
    getV(edges[i].v)[c] = i;
    days(edges[i].group)[c % DAYS] += 1;
  };
  const unassign = (i) => {
    const c = colour[i];
    getU(edges[i].u)[c] = -1;
    getV(edges[i].v)[c] = -1;
    days(edges[i].group)[c % DAYS] -= 1;
    colour[i] = -1;
  };

  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    const Uu = getU(e.u);
    const Vv = getV(e.v);
    const used = days(e.group);

    // 1) a slot free for both class and teacher, preferring a day not yet used by this subject
    let chosen = -1;
    let fallback = -1;
    for (let c = 0; c < K; c++) {
      if (Uu[c] === -1 && Vv[c] === -1) {
        if (fallback === -1) fallback = c;
        if (used[c % DAYS] === 0) { chosen = c; break; }
      }
    }
    if (chosen === -1) chosen = fallback;
    if (chosen !== -1) { assign(i, chosen); continue; }

    // 2) otherwise flip an alternating a/b path (classic bipartite edge colouring)
    let a = -1;
    let b = -1;
    for (let c = 0; c < K; c++) if (Uu[c] === -1) { a = c; break; }
    for (let c = 0; c < K; c++) if (Vv[c] === -1) { b = c; break; }
    if (a === -1 || b === -1) continue; // more lessons than slots (cannot happen unless overloaded)

    const path = [];
    let side = 'v';
    let node = e.v;
    let cur = a;
    for (;;) {
      const arr = side === 'v' ? getV(node) : getU(node);
      const ei = arr[cur];
      if (ei === -1) break;
      path.push(ei);
      if (side === 'v') { side = 'u'; node = edges[ei].u; } else { side = 'v'; node = edges[ei].v; }
      cur = cur === a ? b : a;
    }
    const old = path.map((ei) => colour[ei]);
    path.forEach(unassign);
    path.forEach((ei, k) => assign(ei, old[k] === a ? b : a));
    assign(i, a);
  }
  return colour;
}

/**
 * Generate the full-school timetable from teaching assignments.
 * Guarantees: no teacher teaches two classes in the same slot, no class has two lessons in one slot.
 */
async function autoGenerateTimetable(academicYear) {
  const classes = (await query('SELECT id, shift, room FROM classes')).rows;
  const assignments = (await query(
    `SELECT ta.class_id, ta.subject_id, ta.teacher_id, s.weekly_hours
     FROM teaching_assignments ta JOIN subjects s ON s.id = ta.subject_id
     WHERE ta.academic_year = $1
     ORDER BY ta.class_id, ta.subject_id`,
    [academicYear]
  )).rows;

  const classMap = new Map(classes.map((c) => [c.id, c]));
  const rows = [];
  let unplaced = 0;

  for (const shift of ['morning', 'afternoon']) {
    const edges = [];
    for (const a of assignments) {
      const cls = classMap.get(a.class_id);
      if (!cls || cls.shift !== shift) continue;
      for (let k = 0; k < a.weekly_hours; k++) {
        edges.push({
          u: a.class_id, v: a.teacher_id, group: `${a.class_id}|${a.subject_id}`,
          class_id: a.class_id, subject_id: a.subject_id, teacher_id: a.teacher_id,
        });
      }
    }
    if (!edges.length) continue;

    const degree = new Map();
    let K = 1;
    for (const e of edges) {
      const du = (degree.get(`u${e.u}`) || 0) + 1;
      const dv = (degree.get(`v${e.v}`) || 0) + 1;
      degree.set(`u${e.u}`, du);
      degree.set(`v${e.v}`, dv);
      K = Math.max(K, du, dv);
    }
    K = Math.min(K, DAYS * PERIODS);

    const colours = edgeColour(edges, K);
    colours.forEach((c, i) => {
      if (c < 0) { unplaced++; return; }
      const e = edges[i];
      const day = (c % DAYS) + 1;
      const period = Math.floor(c / DAYS) + 1;
      const slot = SHIFT_PERIODS[shift][period - 1];
      rows.push([
        e.class_id, e.subject_id, e.teacher_id, day, shift, period,
        slot.start, slot.end, classMap.get(e.class_id).room, academicYear,
      ]);
    });
  }

  await withTransaction(async (tx) => {
    await tx.query('DELETE FROM timetable WHERE academic_year = $1', [academicYear]);
    await bulkInsert(
      'timetable',
      ['class_id', 'subject_id', 'teacher_id', 'day_of_week', 'shift', 'period_number', 'start_time', 'end_time', 'room', 'academic_year'],
      rows,
      tx
    );
  });

  return { count: rows.length, unplaced };
}

module.exports = { autoGenerateTimetable, SHIFT_PERIODS, DAYS, PERIODS };
