import React, { useEffect, useState } from 'react';
import { Calendar, Sparkles, UserCheck, Sun, Sunset, Loader2 } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { PageSkeleton, Badge, useToast } from '../components/UI';

const DAYS = [
  { d: 1, kh: 'ចន្ទ', en: 'Mon' },
  { d: 2, kh: 'អង្គារ', en: 'Tue' },
  { d: 3, kh: 'ពុធ', en: 'Wed' },
  { d: 4, kh: 'ព្រហស្បតិ៍', en: 'Thu' },
  { d: 5, kh: 'សុក្រ', en: 'Fri' },
  { d: 6, kh: 'សៅរ៍', en: 'Sat' },
];

export default function TimetablePage() {
  const { user } = useAuth();
  const { lang, t, pick, num } = useI18n();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'admin';

  const [meta, setMeta] = useState({ classes: [], teachers: [] });
  const [classId, setClassId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [shift, setShift] = useState('');
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [subModalSlot, setSubModalSlot] = useState(null);
  const [subTeacherId, setSubTeacherId] = useState('');
  const [savingSub, setSavingSub] = useState(false);

  useEffect(() => {
    api.get('/dashboard/meta').then((m) => {
      setMeta(m);
      if (user?.role === 'student' && user.profile?.class_id) {
        setClassId(String(user.profile.class_id));
      } else if ((user?.role === 'teacher' || user?.role === 'department_head') && m.scope?.teacher_id) {
        setTeacherId(String(m.scope.teacher_id));
      } else if (m.classes?.length) {
        const c12A = m.classes.find((c) => c.name === '12A');
        setClassId(String(c12A?.id || m.classes[0].id));
      }
    });
  }, [user]);

  const loadTimetable = async () => {
    if (!classId && !shift && !teacherId) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (classId) qs.set('class_id', classId);
      if (teacherId) qs.set('teacher_id', teacherId);
      if (shift) qs.set('shift', shift);
      const res = await api.get(`/timetable?${qs.toString()}`);
      setEntries(res.entries || []);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTimetable();
  }, [classId, teacherId, shift]);

  const handleAutoGenerate = async () => {
    setGenerating(true);
    try {
      const res = await api.post('/timetable/auto-generate', {});
      showToast(
        lang === 'km'
          ? `បានបង្កើតកាលវិភាគគ្មានជាន់ម៉ោងចំនួន ${num(res.count)} ម៉ោង!`
          : `Auto-generated ${res.count} conflict-free periods!`,
        'success'
      );
      loadTimetable();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleAssignSub = async (e) => {
    e.preventDefault();
    if (!subModalSlot) return;
    setSavingSub(true);
    try {
      await api.patch(`/timetable/${subModalSlot.id}/substitute`, {
        substitute_teacher_id: subTeacherId ? Number(subTeacherId) : null,
      });
      showToast(lang === 'km' ? 'បានកំណត់គ្រូជំនួសជោគជ័យ!' : 'Substitute teacher updated!', 'success');
      setSubModalSlot(null);
      loadTimetable();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingSub(false);
    }
  };

  const periods = [1, 2, 3, 4, 5];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <Calendar className="w-7 h-7 text-[#1E3A8A]" />
          <span>{t('navTimetable')}</span>
        </h1>
        {isAdmin && (
          <button onClick={handleAutoGenerate} disabled={generating} className="btn-accent">
            {generating ? <Loader2 className="w-5 h-5 animate-spin" /> : <Sparkles className="w-5 h-5" />}
            <span>{generating ? t('loading') : t('autoGenerate')}</span>
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="card p-4 flex flex-wrap gap-3 items-end">
        <div>
          <label className="text-xs font-bold text-slate-500">{t('classLabel')}</label>
          <select value={classId} onChange={(e) => setClassId(e.target.value)} className="input-field mt-1 w-48">
            <option value="">{t('allClasses')}</option>
            {[7, 8, 9, 10, 11, 12].map((g) => (
              <optgroup key={g} label={`${t('gradeWord')} ${g}`}>
                {meta.classes.filter((c) => c.grade_level === g).map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.shift})</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        {user?.role !== 'student' && (
          <div>
            <label className="text-xs font-bold text-slate-500">{t('teachersWord')}</label>
            <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className="input-field mt-1 w-56">
              <option value="">{lang === 'km' ? 'គ្រូទាំងអស់' : 'All Teachers'}</option>
              {meta.teachers.map((tc) => (
                <option key={tc.id} value={tc.id}>{tc.teacher_code} - {pick(tc, 'name_kh', 'name_en')}</option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label className="text-xs font-bold text-slate-500">{lang === 'km' ? 'វេនសិក្សា' : 'Shift'}</label>
          <select value={shift} onChange={(e) => setShift(e.target.value)} className="input-field mt-1 w-44">
            <option value="">All Shifts</option>
            <option value="morning">{t('morningShift')}</option>
            <option value="afternoon">{t('afternoonShift')}</option>
          </select>
        </div>
      </div>

      {loading ? (
        <PageSkeleton />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                <th className="p-3.5 font-bold w-28">{lang === 'km' ? 'ម៉ោង' : 'Period'}</th>
                {DAYS.map((day) => (
                  <th key={day.d} className="p-3.5 font-bold text-center">
                    {lang === 'km' ? day.kh : day.en}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {periods.map((p) => (
                <tr key={p}>
                  <td className="p-3.5 font-bold text-sm text-[#1E3A8A] dark:text-blue-300">
                    {lang === 'km' ? `ម៉ោងទី ${num(p)}` : `Period ${p}`}
                  </td>
                  {DAYS.map((day) => {
                    const cellSlots = entries.filter((e) => e.day_of_week === day.d && e.period_number === p);
                    return (
                      <td key={day.d} className="p-2 align-top">
                        <div className="space-y-2">
                          {cellSlots.map((slot) => (
                            <div
                              key={slot.id}
                              className={`p-3 rounded-xl border text-sm space-y-1 ${
                                slot.substitute_teacher_id
                                  ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300'
                                  : 'bg-blue-50/50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-bold text-[#1E3A8A] dark:text-blue-300">
                                  {pick(slot, 'subject_kh', 'subject_en')}
                                </span>
                                <Badge tone={slot.shift === 'morning' ? 'primary' : 'accent'}>
                                  {slot.shift === 'morning' ? <Sun className="w-3 h-3" /> : <Sunset className="w-3 h-3" />}
                                  {slot.class_name}
                                </Badge>
                              </div>
                              <div className="text-xs text-slate-600 dark:text-slate-300">
                                {slot.start_time} - {slot.end_time} • {slot.room}
                              </div>
                              <div className="text-xs font-medium">
                                {slot.substitute_teacher_id ? (
                                  <span className="text-[#D97706] font-bold">
                                    Sub: {pick(slot, 'sub_teacher_kh', 'sub_teacher_en')}
                                  </span>
                                ) : (
                                  <span>{pick(slot, 'teacher_kh', 'teacher_en')}</span>
                                )}
                              </div>
                              {isAdmin && (
                                <button
                                  onClick={() => {
                                    setSubModalSlot(slot);
                                    setSubTeacherId(String(slot.substitute_teacher_id || ''));
                                  }}
                                  className="text-xs font-bold text-[#1E3A8A] hover:underline inline-flex items-center gap-1 pt-1"
                                >
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>{t('assignSubstitute')}</span>
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Substitute Teacher Modal */}
      {subModalSlot && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form onSubmit={handleAssignSub} className="card max-w-md w-full p-6 space-y-4">
            <h3 className="text-xl font-bold">{t('assignSubstitute')}</h3>
            <p className="text-sm text-slate-500">
              {subModalSlot.class_name} • {pick(subModalSlot, 'subject_kh', 'subject_en')} ({subModalSlot.start_time})
            </p>
            <select
              className="input-field"
              value={subTeacherId}
              onChange={(e) => setSubTeacherId(e.target.value)}
            >
              <option value="">{lang === 'km' ? '-- គ្មានគ្រូជំនួស (គ្រូដើម) --' : '-- None (Original Teacher) --'}</option>
              {meta.teachers
                .filter((tc) => tc.id !== subModalSlot.teacher_id)
                .map((tc) => (
                  <option key={tc.id} value={tc.id}>
                    {pick(tc, 'name_kh', 'name_en')} ({tc.teacher_code})
                  </option>
                ))}
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSubModalSlot(null)} disabled={savingSub} className="btn-secondary">{t('cancel')}</button>
              <button type="submit" disabled={savingSub} className="btn-primary">
                {savingSub && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{savingSub ? t('loading') : t('save')}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
