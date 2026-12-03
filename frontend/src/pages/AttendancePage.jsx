import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckSquare, Check, X, Clock, FileCheck, Send, BarChart2, CalendarDays, Loader2,
} from 'lucide-react';
import { api } from '../api/client';
import { useI18n } from '../i18n';
import { useOffline } from '../context/OfflineContext';
import { PageSkeleton, Badge, useToast } from '../components/UI';
import Pagination, { usePagination } from '../components/Pagination';

export default function AttendancePage() {
  const { lang, t, num } = useI18n();
  const { isOnline, enqueueAction } = useOffline();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [tab, setTab] = useState('sheet'); // 'sheet' | 'reports'
  const [classes, setClasses] = useState([]);
  const [scope, setScope] = useState({ all: true, read_only: false, home_class_ids: [], teach_class_ids: [] });
  const [classId, setClassId] = useState(searchParams.get('class_id') || '');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [session, setSession] = useState('morning');
  const [records, setRecords] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get('/dashboard/meta').then((m) => {
      const sc = m.scope || { all: true, read_only: false, home_class_ids: [], teach_class_ids: [], dept_class_ids: [] };
      setScope(sc);
      const allowed = sc.all
        ? (m.classes || [])
        : (m.classes || []).filter((c) => new Set([...sc.home_class_ids, ...sc.teach_class_ids, ...sc.dept_class_ids]).has(c.id));
      setClasses(allowed);
      if (!classId && allowed.length) {
        const preferred = sc.home_class_ids?.[0] || sc.teach_class_ids?.[0] || allowed.find((c) => c.name === '12A')?.id || allowed[0].id;
        setClassId(String(preferred));
      }
    });
  }, []);

  const canMarkCurrent = !scope.read_only && (
    scope.all ||
    scope.home_class_ids?.includes(Number(classId)) ||
    scope.teach_class_ids?.includes(Number(classId))
  );

  useEffect(() => {
    if (!classId) return;
    setLoading(true);
    if (tab === 'sheet') {
      api.get(`/attendance/sheet?class_id=${classId}&date=${date}&session=${session}`)
        .then((res) => setRecords(res.records || []))
        .catch((err) => showToast(err.message, 'error'))
        .finally(() => setLoading(false));
    } else {
      api.get(`/attendance/report?class_id=${classId}&month=${date.slice(0, 7)}`)
        .then(setReport)
        .catch((err) => showToast(err.message, 'error'))
        .finally(() => setLoading(false));
    }
  }, [classId, date, session, tab]);

  const setStatus = (studentId, status) => {
    setRecords((prev) =>
      prev.map((r) => (r.student_id === studentId ? { ...r, status } : r))
    );
  };

  const markAllPresent = () => {
    setRecords((prev) => prev.map((r) => ({ ...r, status: 'present' })));
    showToast(lang === 'km' ? 'បានជ្រើសរើសមានវត្តមានទាំងអស់' : 'Marked all students present', 'info');
  };

  const handleSave = async () => {
    const payload = {
      class_id: Number(classId),
      date,
      session,
      notify_parents: true,
      records: records.map((r) => ({
        student_id: r.student_id,
        status: r.status,
        note: r.note || '',
      })),
    };

    if (!isOnline) {
      enqueueAction(`Attendance ${date}`, 'POST', '/attendance/mark', payload);
      showToast(
        lang === 'km'
          ? 'គ្មានអ៊ីនធឺណិត៖ បានរក្សាទុកក្នុងឧបករណ៍ ហើយនឹងផ្ញើពេលមានអ៊ីនធឺណិត!'
          : 'Offline: Saved draft locally and will sync automatically when online!',
        'warning'
      );
      return;
    }

    setSaving(true);
    try {
      const res = await api.post('/attendance/mark', payload);
      showToast(
        lang === 'km'
          ? `បានរក្សាទុកវត្តមាន ${num(res.saved)} នាក់! ផ្ញើសារ Telegram ទៅមាតាបិតា ${num(res.notifications_sent)} នាក់។`
          : `Saved attendance for ${res.saved} students! Sent ${res.notifications_sent} Telegram alert(s) to parents.`,
        'success'
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const counts = records.reduce(
    (acc, r) => {
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    },
    { present: 0, absent: 0, late: 0, permission: 0 }
  );
  const dailyPg = usePagination(records, 20);
  const reportPg = usePagination(report?.by_student || [], 15);

  return (
    <div className="space-y-5 pb-20">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <CheckSquare className="w-7 h-7 text-[#1E3A8A]" />
          <span>{t('navAttendance')}</span>
        </h1>
        <div className="flex gap-2">
          <button
            onClick={() => setTab('sheet')}
            className={tab === 'sheet' ? 'btn-primary' : 'btn-secondary'}
          >
            <CalendarDays className="w-4 h-4" />
            <span>{t('dailySheet')}</span>
          </button>
          <button
            onClick={() => setTab('reports')}
            className={tab === 'reports' ? 'btn-primary' : 'btn-secondary'}
          >
            <BarChart2 className="w-4 h-4" />
            <span>{t('attendanceReports')}</span>
          </button>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="card p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
        <div>
          <label className="text-xs font-bold text-slate-500">{t('classLabel')}</label>
          <select value={classId} onChange={(e) => setClassId(e.target.value)} className="input-field mt-1">
            {[7, 8, 9, 10, 11, 12].map((g) => {
              const list = classes.filter((c) => c.grade_level === g);
              return list.length ? (
                <optgroup key={g} label={`${t('gradeWord')} ${g}`}>
                  {list.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.shift})</option>
                  ))}
                </optgroup>
              ) : null;
            })}
          </select>
        </div>
        <div>
          <label className="text-xs font-bold text-slate-500">{lang === 'km' ? 'កាលបរិច្ឆេទ' : 'Date'}</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input-field mt-1" />
        </div>
        <div>
          <label className="text-xs font-bold text-slate-500">{lang === 'km' ? 'វេនសិក្សា' : 'Shift'}</label>
          <select value={session} onChange={(e) => setSession(e.target.value)} className="input-field mt-1">
            <option value="morning">{t('morningShift')}</option>
            <option value="afternoon">{t('afternoonShift')}</option>
          </select>
        </div>
        {tab === 'sheet' && canMarkCurrent && (
          <button onClick={markAllPresent} className="btn-secondary border-[#16A34A] text-[#16A34A] font-bold">
            <Check className="w-5 h-5" />
            <span>{t('markAllPresent')}</span>
          </button>
        )}
      </div>

      {loading ? (
        <PageSkeleton />
      ) : tab === 'sheet' ? (
        <>
          {/* Live Counter Summary */}
          <div className="grid grid-cols-4 gap-2 text-center">
            <div className="card p-3 border-l-4 border-[#16A34A]">
              <p className="text-xs font-bold text-[#16A34A]">{t('present')}</p>
              <p className="text-xl font-extrabold">{num(counts.present)}</p>
            </div>
            <div className="card p-3 border-l-4 border-[#DC2626]">
              <p className="text-xs font-bold text-[#DC2626]">{t('absent')}</p>
              <p className="text-xl font-extrabold">{num(counts.absent)}</p>
            </div>
            <div className="card p-3 border-l-4 border-[#EA580C]">
              <p className="text-xs font-bold text-[#EA580C]">{t('late')}</p>
              <p className="text-xl font-extrabold">{num(counts.late)}</p>
            </div>
            <div className="card p-3 border-l-4 border-[#1E3A8A]">
              <p className="text-xs font-bold text-[#1E3A8A]">{t('permission')}</p>
              <p className="text-xl font-extrabold">{num(counts.permission)}</p>
            </div>
          </div>

          {/* Mobile-First One-Tap Student Attendance Cards */}
          <div className="space-y-3">
            {dailyPg.pageItems.map((rec, idx) => (
              <div
                key={rec.student_id}
                className={`card p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors ${
                  rec.status === 'absent'
                    ? 'border-red-300 bg-red-50/40 dark:bg-red-950/20'
                    : rec.status === 'late'
                    ? 'border-orange-300 bg-orange-50/40 dark:bg-orange-950/20'
                    : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-sm font-bold text-slate-400 w-6">{num(dailyPg.startIndex + idx + 1)}</span>
                  <div className="w-11 h-11 rounded-full bg-[#1E3A8A] text-white font-bold flex items-center justify-center shrink-0">
                    {rec.name_en[0]}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-base truncate">{rec.name_kh}</p>
                    <p className="text-sm text-slate-500 truncate">{rec.name_en} • {rec.student_code}</p>
                  </div>
                </div>

                {/* Large 44px+ One-Tap Status Buttons */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setStatus(rec.student_id, 'present')}
                    className={`min-h-[46px] px-3.5 rounded-xl font-bold text-sm inline-flex items-center justify-center gap-1.5 border-2 transition-all ${
                      rec.status === 'present'
                        ? 'bg-[#16A34A] text-white border-[#16A34A] shadow-sm'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                    <span>{t('present')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setStatus(rec.student_id, 'absent')}
                    className={`min-h-[46px] px-3.5 rounded-xl font-bold text-sm inline-flex items-center justify-center gap-1.5 border-2 transition-all ${
                      rec.status === 'absent'
                        ? 'bg-[#DC2626] text-white border-[#DC2626] shadow-sm'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <X className="w-4 h-4" />
                    <span>{t('absent')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setStatus(rec.student_id, 'late')}
                    className={`min-h-[46px] px-3.5 rounded-xl font-bold text-sm inline-flex items-center justify-center gap-1.5 border-2 transition-all ${
                      rec.status === 'late'
                        ? 'bg-[#EA580C] text-white border-[#EA580C] shadow-sm'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Clock className="w-4 h-4" />
                    <span>{t('late')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setStatus(rec.student_id, 'permission')}
                    className={`min-h-[46px] px-3.5 rounded-xl font-bold text-sm inline-flex items-center justify-center gap-1.5 border-2 transition-all ${
                      rec.status === 'permission'
                        ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] shadow-sm'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <FileCheck className="w-4 h-4" />
                    <span>{t('permission')}</span>
                  </button>
                </div>
              </div>
            ))}
            {dailyPg.totalItems > 10 && (
              <div className="card overflow-hidden">
                <Pagination
                  page={dailyPg.page}
                  totalPages={dailyPg.totalPages}
                  totalItems={dailyPg.totalItems}
                  pageSize={dailyPg.pageSize}
                  onPageChange={dailyPg.setPage}
                  onPageSizeChange={dailyPg.setPageSize}
                />
              </div>
            )}
          </div>

          {/* Sticky Bottom Save & Notify Parents Button */}
          {canMarkCurrent && (
            <div className="fixed bottom-16 lg:bottom-4 left-0 lg:left-60 right-0 px-4 z-20 pointer-events-none">
              <div className="max-w-3xl mx-auto pointer-events-auto">
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="btn-primary w-full py-4 text-lg shadow-xl border-2 border-white/20"
                >
                  {saving ? <Loader2 className="w-5 h-5 animate-spin text-[#F59E0B]" /> : <Send className="w-5 h-5 text-[#F59E0B]" />}
                  <span>
                    {saving ? t('loading') : t('saveAndNotify')}
                    {counts.absent > 0 ? ` (${num(counts.absent)} ${t('absent')})` : ''}
                  </span>
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        /* Attendance Reports Tab */
        <div className="space-y-6">
          <div className="card overflow-hidden">
            <h2 className="text-lg font-bold p-5 pb-3">
              {lang === 'km' ? 'របាយការណ៍ប្រចាំខែតាមសិស្ស' : 'Monthly Report by Student'} ({report?.month})
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800 text-sm">
                    <th className="p-3 font-bold">{t('studentCode')}</th>
                    <th className="p-3 font-bold">{t('khmerName')}</th>
                    <th className="p-3 font-bold text-center text-[#16A34A]">{t('present')}</th>
                    <th className="p-3 font-bold text-center text-[#DC2626]">{t('absent')}</th>
                    <th className="p-3 font-bold text-center text-[#EA580C]">{t('late')}</th>
                    <th className="p-3 font-bold text-center text-[#1E3A8A]">{t('permission')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {reportPg.pageItems.map((st) => (
                    <tr key={st.id}>
                      <td className="p-3 font-mono text-sm">{st.student_code}</td>
                      <td className="p-3">
                        <span className="font-bold">{st.name_kh}</span>{' '}
                        <span className="text-sm text-slate-500">({st.name_en})</span>
                      </td>
                      <td className="p-3 text-center font-bold text-[#16A34A]">{num(st.present)}</td>
                      <td className="p-3 text-center">
                        <Badge tone={st.absent > 0 ? 'danger' : 'slate'}>{num(st.absent)}</Badge>
                      </td>
                      <td className="p-3 text-center font-bold text-[#EA580C]">{num(st.late)}</td>
                      <td className="p-3 text-center font-bold text-[#1E3A8A]">{num(st.permission)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={reportPg.page}
              totalPages={reportPg.totalPages}
              totalItems={reportPg.totalItems}
              pageSize={reportPg.pageSize}
              onPageChange={reportPg.setPage}
              onPageSizeChange={reportPg.setPageSize}
            />
          </div>
        </div>
      )}
    </div>
  );
}
