const { query } = require('../db');

const STAFF = ['admin', 'academic_director', 'department_head', 'teacher'];
const TEACHING_ROLES = ['department_head', 'teacher'];
const WRITERS = ['admin', 'department_head', 'teacher']; // academic_director is read-only

/**
 * Builds what a staff member may see / edit:
 *  - School Administrator : everything
 *  - Academic Director    : everything, read-only (monitoring)
 *  - Department Head      : all classes of their department + their own teaching
 *  - Teacher              : homeroom class (full view) + classes they teach (own subjects only)
 */
async function buildScope(user) {
  const s = {
    role: user.role,
    all: false,
    readOnly: false,
    teacherId: null,
    trackId: null,
    home: new Set(),
    teach: new Set(),
    dept: new Set(),
    assigned: new Set(), // "classId-subjectId"
  };

  if (user.role === 'admin' || user.role === 'academic_director') {
    s.all = true;
    s.readOnly = user.role === 'academic_director';
  } else if (TEACHING_ROLES.includes(user.role)) {
    const t = (await query('SELECT id, track_id FROM teachers WHERE user_id = $1', [user.id])).rows[0];
    if (t) {
      s.teacherId = t.id;
      s.trackId = t.track_id;
      (await query('SELECT id FROM classes WHERE homeroom_teacher_id = $1', [t.id])).rows.forEach((r) => s.home.add(r.id));
      (await query('SELECT class_id, subject_id FROM teaching_assignments WHERE teacher_id = $1', [t.id])).rows.forEach((r) => {
        s.teach.add(r.class_id);
        s.assigned.add(`${r.class_id}-${r.subject_id}`);
      });
      if (user.role === 'department_head') {
        (await query('SELECT id FROM classes WHERE track_id = $1', [t.track_id])).rows.forEach((r) => s.dept.add(r.id));
      }
    }
  }

  s.fullAccess = (classId) => s.all || s.home.has(classId) || s.dept.has(classId);
  s.anyAccess = (classId) => s.fullAccess(classId) || s.teach.has(classId);
  s.canEditScore = (classId, subjectId) => (s.all && !s.readOnly) || s.assigned.has(`${classId}-${subjectId}`);
  s.canMarkAttendance = (classId) => (s.all && !s.readOnly) || s.home.has(classId) || s.teach.has(classId);
  s.canViewSubject = (classId, subjectId) => s.fullAccess(classId) || s.assigned.has(`${classId}-${subjectId}`);
  s.anyClassIds = () => (s.all ? null : [...new Set([...s.home, ...s.teach, ...s.dept])]);
  s.fullClassIds = () => (s.all ? null : [...new Set([...s.home, ...s.dept])]);
  return s;
}

async function withScope(req, res, next) {
  try {
    req.scope = await buildScope(req.user);
    next();
  } catch (err) {
    console.error('[Scope] error:', err);
    res.status(500).json({ error: 'Failed to resolve permissions' });
  }
}

function forbidden(res) {
  return res.status(403).json({
    error: 'You do not have permission for this class or subject',
    error_kh: 'អ្នកមិនមានសិទ្ធិចូលប្រើថ្នាក់ ឬមុខវិជ្ជានេះទេ',
  });
}

module.exports = { STAFF, TEACHING_ROLES, WRITERS, buildScope, withScope, forbidden };
