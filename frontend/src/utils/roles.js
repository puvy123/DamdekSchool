export const STAFF_ROLES = ['admin', 'academic_director', 'department_head', 'teacher'];
export const TEACHING_ROLES = ['department_head', 'teacher'];
export const EXAM_WRITERS = ['admin', 'department_head', 'teacher'];

export const isStaff = (user) => STAFF_ROLES.includes(user?.role);
export const isTeaching = (user) => TEACHING_ROLES.includes(user?.role);
export const canWriteExams = (user) => EXAM_WRITERS.includes(user?.role);

/** Display role label key: teachers show their real responsibilities (subject / homeroom) */
export function roleBadges(user, t) {
  const badges = [];
  if (!user) return badges;
  if (user.role === 'admin') badges.push(t('role_admin'));
  else if (user.role === 'academic_director') badges.push(t('role_academic_director'));
  else if (user.role === 'student') badges.push(t('role_student'));
  else if (user.role === 'parent') badges.push(t('role_parent'));
  else {
    const p = user.profile;
    if (user.role === 'department_head') badges.push(t('role_department_head'));
    if (p?.is_subject_teacher) badges.push(t('role_subject_teacher'));
    if (p?.is_homeroom) badges.push(`${t('role_homeroom_teacher')} ${p.homeroom_classes.map((c) => c.name).join(', ')}`);
    if (!badges.length) badges.push(t('role_teacher'));
  }
  return badges;
}
