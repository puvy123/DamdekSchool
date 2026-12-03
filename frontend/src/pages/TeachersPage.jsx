import React, { useEffect, useMemo, useState } from 'react';
import {
  GraduationCap, Plus, CalendarOff, Check, X, Clock, Search, ChevronDown, ChevronUp, Trash2, School, BookOpen, Crown, Loader2,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { PageSkeleton, Badge, useToast, ConfirmModal } from '../components/UI';
import Pagination, { usePagination } from '../components/Pagination';

export default function TeachersPage() {
  const { user } = useAuth();
  const { lang, t, pick, num, formatDate } = useI18n();
  const { showToast } = useToast();
  const role = user?.role;
  const canManage = role === 'admin' || role === 'department_head';
  const isAdmin = role === 'admin';
  const L = (en, kh) => (lang === 'km' ? kh : en);

  const [data, setData] = useState(null);
  const [tracks, setTracks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [expanded, setExpanded] = useState(null);
  const [assignForm, setAssignForm] = useState({ class_id: '', subject_id: '' });
  const [removeTarget, setRemoveTarget] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [showLeave, setShowLeave] = useState(false);
  const [busyAction, setBusyAction] = useState('');
  const [teacherForm, setTeacherForm] = useState({
    teacher_code: '', name_kh: '', name_en: '', gender: 'F', phone: '', track_id: '', subject_ids: [],
  });
  const today = new Date().toISOString().slice(0, 10);
  const [leaveForm, setLeaveForm] = useState({ teacher_id: '', start_date: today, end_date: today, reason: '' });

  const load = async () => {
    try {
      const [res, meta] = await Promise.all([api.get('/teachers'), api.get('/dashboard/meta')]);
      setData(res);
      setTracks(meta.tracks);
      setTeacherForm((f) => ({ ...f, track_id: f.track_id || String(meta.tracks[1]?.id || '') }));
      setLeaveForm((f) => ({ ...f, teacher_id: f.teacher_id || String(res.teachers[0]?.id || '') }));
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const teachers = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.teachers.filter((tc) => {
      if (deptFilter && tc.dept_code !== deptFilter) return false;
      if (roleFilter === 'homeroom' && !tc.is_homeroom) return false;
      if (roleFilter === 'head' && !tc.is_dept_head) return false;
      if (roleFilter === 'cross' && tc.cross_class_count === 0) return false;
      if (q && !`${tc.name_en} ${tc.name_kh} ${tc.teacher_code} ${tc.specialization_en}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data, search, deptFilter, roleFilter]);
  const teachersPg = usePagination(teachers, 10);

  const assign = async (tc) => {
    if (!assignForm.class_id || !assignForm.subject_id) return;
    setBusyAction(`assign-${tc.id}`);
    try {
      await api.post('/teachers/assignments', { teacher_id: tc.id, ...assignForm });
      showToast(L('Teaching assignment saved!', 'បានរក្សាទុកការចាត់តាំងបង្រៀន!'), 'success');
      setAssignForm({ class_id: '', subject_id: '' });
      load();
    } catch (err) { showToast(err.message, 'error'); } finally { setBusyAction(''); }
  };

  const removeAssignment = async () => {
    if (!removeTarget) return;
    setBusyAction('remove');
    try {
      await api.del(`/teachers/assignments/${removeTarget.id}`);
      showToast(L('Assignment removed', 'បានលុបការចាត់តាំង'), 'success');
      setRemoveTarget(null);
      load();
    } catch (err) { showToast(err.message, 'error'); } finally { setBusyAction(''); }
  };

  const setHomeroom = async (classId, teacherId) => {
    setBusyAction(`homeroom-${teacherId}`);
    try {
      await api.patch('/teachers/homeroom', { class_id: classId, teacher_id: teacherId });
      showToast(L('Homeroom teacher updated!', 'បានកែប្រែគ្រូបន្ទុកថ្នាក់!'), 'success');
      load();
    } catch (err) { showToast(err.message, 'error'); } finally { setBusyAction(''); }
  };

  const addTeacher = async (e) => {
    e.preventDefault();
    setBusyAction('add');
    try {
      await api.post('/teachers', {
        ...teacherForm,
        track_id: Number(teacherForm.track_id) || null,
        specialization_en: data.subjects.filter((s) => teacherForm.subject_ids.includes(s.id)).map((s) => s.name_en).join(' & '),
        specialization_kh: data.subjects.filter((s) => teacherForm.subject_ids.includes(s.id)).map((s) => s.name_kh).join(' និង '),
      });
      showToast(L('Teacher added!', 'បានបន្ថែមគ្រូបង្រៀនថ្មី!'), 'success');
      setShowAdd(false);
      load();
    } catch (err) { showToast(err.message, 'error'); } finally { setBusyAction(''); }
  };

  const requestLeave = async (e) => {
    e.preventDefault();
    setBusyAction('leave');
    try {
      await api.post('/teachers/leaves', leaveForm);
      showToast(L('Leave request submitted!', 'បានផ្ញើសំណើសុំច្បាប់!'), 'success');
      setShowLeave(false);
      load();
    } catch (err) { showToast(err.message, 'error'); } finally { setBusyAction(''); }
  };

  const reviewLeave = async (id, status) => {
    setBusyAction(`review-${id}-${status}`);
    try {
      await api.patch(`/teachers/leaves/${id}`, { status });
      showToast(L(`Leave ${status}!`, 'បានធ្វើបច្ចុប្បន្នភាពសំណើសុំច្បាប់!'), 'success');
      load();
    } catch (err) { showToast(err.message, 'error'); } finally { setBusyAction(''); }
  };

  if (loading || !data) return <PageSkeleton />;

  const deptTone = (code) => (code === 'SCIENCE' ? 'primary' : code === 'SOCIAL' ? 'accent' : 'slate');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <GraduationCap className="w-7 h-7 text-[#1E3A8A]" />
          <span>{t('navTeachers')} ({num(teachers.length)})</span>
        </h1>
        <div className="flex flex-wrap gap-2">
          {role !== 'academic_director' && (
            <button onClick={() => setShowLeave(true)} className="btn-secondary">
              <CalendarOff className="w-4 h-4 text-[#EA580C]" />
              <span>{t('requestLeave')}</span>
            </button>
          )}
          {canManage && (
            <button onClick={() => setShowAdd(true)} className="btn-primary">
              <Plus className="w-5 h-5" />
              <span>{t('addTeacher')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      {(role !== 'teacher') && (
        <div className="card p-4 flex flex-wrap gap-3 items-end">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input className="input-field pl-11" placeholder={L('Search name, code, subject...', 'ស្វែងរកឈ្មោះ លេខកូដ មុខវិជ្ជា...')} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {role !== 'department_head' && (
            <select className="input-field w-56" value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
              <option value="">{L('All departments', 'គ្រប់ផ្នែក')}</option>
              {['GENERAL', 'SCIENCE', 'SOCIAL'].map((d) => <option key={d} value={d}>{t(`dept_${d}`)}</option>)}
            </select>
          )}
          <select className="input-field w-56" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="">{L('All roles', 'គ្រប់តួនាទី')}</option>
            <option value="homeroom">{t('role_homeroom_teacher')}</option>
            <option value="head">{t('role_department_head')}</option>
            <option value="cross">{L('Teaches other classes (cross-class)', 'បង្រៀនថ្នាក់ផ្សេងទៀត')}</option>
          </select>
        </div>
      )}

      {/* Teacher list */}
      <div className="space-y-3">
        {teachersPg.pageItems.map((tc) => {
          const open = expanded === tc.id;
          const hoursPct = Math.min(100, Math.round((tc.assigned_hours / (tc.max_hours_per_week || 20)) * 100));
          const deptClasses = data.classes.filter((c) => c.dept_code === tc.dept_code);
          const offeredSubjects = data.subjects.filter((s) => (s.offered_departments || []).includes(tc.dept_code));
          const classSubjects = offeredSubjects.filter((s) => tc.subject_ids.includes(s.id));
          const byClass = tc.assignments.reduce((acc, a) => {
            (acc[a.class_name] = acc[a.class_name] || []).push(a);
            return acc;
          }, {});

          return (
            <div key={tc.id} className="card p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-[#1E3A8A] text-white font-bold text-lg flex items-center justify-center shrink-0">
                    {tc.is_dept_head ? <Crown className="w-6 h-6 text-[#F59E0B]" /> : tc.name_en[0]}
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-bold text-lg truncate">{tc.name_kh}</h2>
                    <p className="text-sm text-slate-500 truncate">{tc.name_en} • {tc.teacher_code} • {tc.phone}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={deptTone(tc.dept_code)}>{pick(tc, 'dept_kh', 'dept_en')}</Badge>
                  {tc.is_dept_head && <Badge tone="warning"><Crown className="w-3 h-3" /> {t('role_department_head')}</Badge>}
                  {tc.is_subject_teacher && <Badge tone="accent"><BookOpen className="w-3 h-3" /> {t('role_subject_teacher')}</Badge>}
                  {tc.homeroom_classes.map((c) => (
                    <Badge key={c.id} tone="success"><School className="w-3 h-3" /> {t('role_homeroom_teacher')} {c.name}</Badge>
                  ))}
                  <Badge tone="primary"><Clock className="w-3 h-3" /> {num(tc.assigned_hours)}/{num(tc.max_hours_per_week)} {L('hrs/wk', 'ម៉ោង/សប្តាហ៍')}</Badge>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-sm">
                {tc.subjects.map((s) => <Badge key={s.id} tone="accent">{pick(s, 'name_kh', 'name_en')}</Badge>)}
                <span className="text-slate-500">• {num(Object.keys(byClass).length)} {L('classes', 'ថ្នាក់')}
                  {tc.cross_class_count > 0 && ` (${num(tc.cross_class_count)} ${L('besides homeroom', 'ក្រៅពីថ្នាក់បន្ទុក')})`}
                </span>
                <div className="h-2 w-28 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden ml-auto">
                  <div className="h-full rounded-full" style={{ width: `${hoursPct}%`, background: hoursPct > 90 ? '#EA580C' : '#16A34A' }} />
                </div>
                <button onClick={() => setExpanded(open ? null : tc.id)} className="btn-secondary min-h-[38px] px-3 py-1.5 text-xs">
                  {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  <span>{t('assignments')}</span>
                </button>
              </div>

              {open && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                    {Object.entries(byClass).map(([cn, list]) => (
                      <div key={cn} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                        <p className="font-bold text-sm mb-1.5 flex items-center gap-1.5">
                          <Badge tone={tc.homeroom_classes.some((c) => c.name === cn) ? 'success' : 'primary'}>{cn}</Badge>
                          {tc.homeroom_classes.some((c) => c.name === cn) && <span className="text-xs text-[#16A34A]">{t('role_homeroom_teacher')}</span>}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {list.map((a) => (
                            <span key={a.id} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold">
                              {pick(a, 'subject_kh', 'subject_en')} ({num(a.weekly_hours)}h)
                              {canManage && (
                                <button onClick={() => setRemoveTarget(a)} className="text-slate-400 hover:text-[#DC2626]" aria-label="Remove">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                    {!tc.assignments.length && <p className="text-sm text-slate-500">{t('noData')}</p>}
                  </div>

                  {canManage && (
                    <div className="flex flex-wrap items-end gap-2 p-3 rounded-xl bg-blue-50/60 dark:bg-blue-950/30">
                      <div>
                        <label className="text-xs font-bold">{t('classLabel')} ({pick(tc, 'dept_kh', 'dept_en')})</label>
                        <select className="input-field mt-1 w-40" value={assignForm.class_id} onChange={(e) => setAssignForm({ ...assignForm, class_id: e.target.value })}>
                          <option value="">--</option>
                          {deptClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-bold">{L('Subject', 'មុខវិជ្ជា')}</label>
                        <select className="input-field mt-1 w-56" value={assignForm.subject_id} onChange={(e) => setAssignForm({ ...assignForm, subject_id: e.target.value })}>
                          <option value="">--</option>
                          {(classSubjects.length ? classSubjects : offeredSubjects).map((s) => <option key={s.id} value={s.id}>{pick(s, 'name_kh', 'name_en')}</option>)}
                        </select>
                      </div>
                      <button onClick={() => assign(tc)} disabled={busyAction === `assign-${tc.id}`} className="btn-primary">
                        {busyAction === `assign-${tc.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                        <span>{busyAction === `assign-${tc.id}` ? t('loading') : L('Assign teaching', 'ចាត់តាំងបង្រៀន')}</span>
                      </button>
                      <div className="ml-auto">
                        <label className="text-xs font-bold">{L('Make homeroom teacher of', 'តែងតាំងជាគ្រូបន្ទុកថ្នាក់')}</label>
                        <select
                          className="input-field mt-1 w-40"
                          disabled={busyAction === `homeroom-${tc.id}`}
                          value=""
                          onChange={(e) => e.target.value && setHomeroom(Number(e.target.value), tc.id)}
                        >
                          <option value="">{busyAction === `homeroom-${tc.id}` ? t('loading') : '--'}</option>
                          {deptClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {!teachers.length && <div className="card p-8 text-center text-slate-500">{t('noData')}</div>}
        {teachersPg.totalItems > 10 && (
          <div className="card overflow-hidden">
            <Pagination
              page={teachersPg.page}
              totalPages={teachersPg.totalPages}
              totalItems={teachersPg.totalItems}
              pageSize={teachersPg.pageSize}
              onPageChange={teachersPg.setPage}
              onPageSizeChange={teachersPg.setPageSize}
            />
          </div>
        )}
      </div>

      {/* Leave requests */}
      <div className="card p-5 space-y-3">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <CalendarOff className="w-5 h-5 text-[#EA580C]" />
          <span>{t('leaveRequests')}</span>
        </h2>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {data.leaves.map((lv) => (
            <div key={lv.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-bold">{pick(lv, 'teacher_kh', 'teacher_en')} ({lv.teacher_code})</p>
                <p className="text-sm text-slate-600 dark:text-slate-300">{lv.reason}</p>
                <p className="text-xs text-slate-500 mt-0.5">{formatDate(lv.start_date)} → {formatDate(lv.end_date)}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={lv.status === 'approved' ? 'success' : lv.status === 'rejected' ? 'danger' : 'warning'}>{lv.status}</Badge>
                {canManage && lv.status === 'pending' && (
                  <>
                    <button
                      onClick={() => reviewLeave(lv.id, 'approved')}
                      disabled={busyAction.startsWith(`review-${lv.id}-`)}
                      className="btn-primary min-h-[38px] px-3 py-1.5 text-xs bg-[#16A34A] hover:bg-green-700"
                    >
                      {busyAction === `review-${lv.id}-approved` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                      <span>{t('approve')}</span>
                    </button>
                    <button
                      onClick={() => reviewLeave(lv.id, 'rejected')}
                      disabled={busyAction.startsWith(`review-${lv.id}-`)}
                      className="btn-danger min-h-[38px] px-3 py-1.5 text-xs"
                    >
                      {busyAction === `review-${lv.id}-rejected` ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                      <span>{t('reject')}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
          {!data.leaves.length && <p className="text-sm text-slate-500 py-3">{t('noData')}</p>}
        </div>
      </div>

      {/* Add teacher */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form onSubmit={addTeacher} className="card max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="text-xl font-bold">{t('addTeacher')}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input className="input-field" placeholder="Teacher Code (e.g. TC059)" value={teacherForm.teacher_code} onChange={(e) => setTeacherForm({ ...teacherForm, teacher_code: e.target.value })} required />
              <input className="input-field" placeholder="Phone (e.g. 012200059)" value={teacherForm.phone} onChange={(e) => setTeacherForm({ ...teacherForm, phone: e.target.value })} />
              <input className="input-field" placeholder={t('khmerName')} value={teacherForm.name_kh} onChange={(e) => setTeacherForm({ ...teacherForm, name_kh: e.target.value })} required />
              <input className="input-field" placeholder={t('englishName')} value={teacherForm.name_en} onChange={(e) => setTeacherForm({ ...teacherForm, name_en: e.target.value })} required />
              {isAdmin && (
                <select className="input-field sm:col-span-2" value={teacherForm.track_id} onChange={(e) => setTeacherForm({ ...teacherForm, track_id: e.target.value })}>
                  {tracks.map((tr) => <option key={tr.id} value={tr.id}>{pick(tr, 'name_kh', 'name_en')}</option>)}
                </select>
              )}
            </div>
            <div>
              <p className="text-sm font-bold mb-1.5">{L('Subjects this teacher can teach', 'មុខវិជ្ជាដែលអាចបង្រៀន')}</p>
              <div className="flex flex-wrap gap-2">
                {data.subjects.map((s) => {
                  const on = teacherForm.subject_ids.includes(s.id);
                  return (
                    <button key={s.id} type="button"
                      onClick={() => setTeacherForm({ ...teacherForm, subject_ids: on ? teacherForm.subject_ids.filter((x) => x !== s.id) : [...teacherForm.subject_ids, s.id] })}
                      className={`px-3 py-1.5 rounded-xl text-sm font-semibold border ${on ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]' : 'border-slate-300 dark:border-slate-700'}`}>
                      {pick(s, 'name_kh', 'name_en')}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAdd(false)} disabled={busyAction === 'add'} className="btn-secondary">{t('cancel')}</button>
              <button type="submit" disabled={busyAction === 'add'} className="btn-primary">
                {busyAction === 'add' && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{busyAction === 'add' ? t('loading') : t('save')}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Leave */}
      {showLeave && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form onSubmit={requestLeave} className="card max-w-md w-full p-6 space-y-4">
            <h3 className="text-xl font-bold">{t('requestLeave')}</h3>
            {isAdmin && (
              <select className="input-field" value={leaveForm.teacher_id} onChange={(e) => setLeaveForm({ ...leaveForm, teacher_id: e.target.value })}>
                {data.teachers.map((tc) => <option key={tc.id} value={tc.id}>{tc.teacher_code} - {pick(tc, 'name_kh', 'name_en')}</option>)}
              </select>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs font-bold">Start</label><input type="date" className="input-field mt-1" value={leaveForm.start_date} onChange={(e) => setLeaveForm({ ...leaveForm, start_date: e.target.value })} required /></div>
              <div><label className="text-xs font-bold">End</label><input type="date" className="input-field mt-1" value={leaveForm.end_date} onChange={(e) => setLeaveForm({ ...leaveForm, end_date: e.target.value })} required /></div>
            </div>
            <textarea className="input-field min-h-[80px]" placeholder="Reason / មូលហេតុ..." value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} required />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowLeave(false)} disabled={busyAction === 'leave'} className="btn-secondary">{t('cancel')}</button>
              <button type="submit" disabled={busyAction === 'leave'} className="btn-primary">
                {busyAction === 'leave' && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{busyAction === 'leave' ? t('loading') : t('save')}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(removeTarget)} danger loading={busyAction === 'remove'}
        title={t('delete')}
        message={removeTarget ? `${removeTarget.class_name} • ${removeTarget.subject_en}` : ''}
        confirmLabel={t('delete')} cancelLabel={t('cancel')}
        onConfirm={removeAssignment} onCancel={() => setRemoveTarget(null)}
      />
    </div>
  );
}
