import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { FileSpreadsheet, Save, GraduationCap, Lock, Award, Info, Upload, Download, Loader2 } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { useOffline } from '../context/OfflineContext';
import { PageSkeleton, Badge, useToast } from '../components/UI';
import FileImportModal from '../components/FileImportModal';
import Pagination, { usePagination } from '../components/Pagination';

export default function GradesPage() {
  const { user } = useAuth();
  const { lang, t, pick, num } = useI18n();
  const { isOnline, enqueueAction } = useOffline();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [tab, setTab] = useState('entry'); // entry | bacii
  const [meta, setMeta] = useState(null);
  const [classId, setClassId] = useState(searchParams.get('class_id') || '');
  const [period, setPeriod] = useState('monthly-1'); // monthly-N | semester1 | semester2 | bacii_prep
  const [sheet, setSheet] = useState(null);
  const [edited, setEdited] = useState({});
  const [bacii, setBacii] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const focusSubject = searchParams.get('subject_id') ? Number(searchParams.get('subject_id')) : null;

  // Classes this user may open (admin/AD: all 30; dept head: department + own; teacher: homeroom + taught)
  const myClasses = useMemo(() => {
    if (!meta) return [];
    const sc = meta.scope;
    if (sc.all) return meta.classes;
    const ids = new Set([...sc.home_class_ids, ...sc.teach_class_ids, ...sc.dept_class_ids]);
    return meta.classes.filter((c) => ids.has(c.id));
  }, [meta]);

  useEffect(() => {
    api.get('/dashboard/meta').then((m) => {
      setMeta(m);
      const sc = m.scope;
      if (!classId) {
        const first = sc.home_class_ids[0] || sc.teach_class_ids[0] || sc.dept_class_ids[0] || m.classes[0]?.id;
        setClassId(String(first));
      }
    });
  }, []);

  const periodParams = () => {
    if (period.startsWith('monthly-')) return { period_type: 'monthly', month_number: Number(period.split('-')[1]) };
    if (period === 'semester1' || period === 'semester2') return { period_type: period, month_number: 0 };
    return { period_type: 'bacii_prep', month_number: 1 };
  };

  const loadSheet = () => {
    if (!classId) return;
    setLoading(true);
    const p = periodParams();
    api.get(`/grades/sheet?class_id=${classId}&period_type=${p.period_type}&month_number=${p.month_number}`)
      .then((res) => {
        setSheet(res);
        const init = {};
        res.rows.forEach((r) => {
          Object.entries(r.subject_scores).forEach(([subId, val]) => {
            init[`${r.id}-${subId}`] = val ?? '';
          });
        });
        setEdited(init);
      })
      .catch((err) => { showToast(err.message, 'error'); setSheet(null); })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (tab === 'entry') loadSheet();
    else if (tab === 'bacii') {
      setLoading(true);
      api.get('/grades/bacii-prep').then(setBacii).catch((err) => showToast(err.message, 'error')).finally(() => setLoading(false));
    }
  }, [classId, period, tab]);

  const handleSave = async () => {
    if (!sheet) return;
    const editable = new Set(sheet.editable_subject_ids);
    const entries = [];
    Object.entries(edited).forEach(([key, val]) => {
      const [student_id, subject_id] = key.split('-').map(Number);
      if (!editable.has(subject_id) || val === '' || val === null) return;
      entries.push({ student_id, subject_id, score: Number(val) });
    });
    const p = periodParams();
    const payload = { class_id: Number(classId), ...p, entries };

    if (!isOnline) {
      enqueueAction('Scores Draft', 'POST', '/grades/save', payload);
      showToast(lang === 'km' ? 'បានរក្សាទុកពិន្ទុបណ្តោះអាសន្ន (Offline)!' : 'Scores saved offline!', 'warning');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post('/grades/save', payload);
      showToast(lang === 'km' ? `បានរក្សាទុកពិន្ទុ ${num(res.saved)} ធាតុ!` : `Saved ${res.saved} scores — totals & ranks updated!`, 'success');
      loadSheet();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const months = meta?.calendar?.months || [];
  const periodOptions = [
    ...months.map((m) => ({
      value: `monthly-${m.index}`,
      label: lang === 'km' ? `ពិន្ទុប្រចាំខែ ${m.kh} (ខែទី ${m.index})` : `Monthly - ${m.en} (Month ${m.index})`,
    })),
    { value: 'semester1', label: lang === 'km' ? 'ពិន្ទុប្រឡងឆមាសទី១' : 'Semester 1 Examination' },
    { value: 'semester2', label: lang === 'km' ? 'ពិន្ទុប្រឡងឆមាសទី២' : 'Semester 2 Examination' },
    ...(sheet?.class_info?.grade_level === 12 || myClasses.find((c) => String(c.id) === String(classId))?.grade_level === 12
      ? [{ value: 'bacii_prep', label: t('baciiPrep') }]
      : []),
  ];

  const groupedClasses = [7, 8, 9, 10, 11, 12].map((g) => ({ grade: g, list: myClasses.filter((c) => c.grade_level === g) })).filter((g) => g.list.length);
  const canEditAny = sheet && sheet.editable_subject_ids.length > 0;
  const activePeriodLabel = periodOptions.find((o) => o.value === period)?.label || period;
  const entryPg = usePagination(sheet?.rows || [], 20);
  const baciiPg = usePagination(bacii?.students || [], 15);

  const scoresQueryString = () => {
    const p = periodParams();
    return `class_id=${classId}&period_type=${p.period_type}&month_number=${p.month_number}`;
  };

  const previewImportScores = async (file) => {
    const p = periodParams();
    const fd = new FormData();
    fd.append('file', file);
    fd.append('class_id', classId);
    fd.append('period_type', p.period_type);
    fd.append('month_number', String(p.month_number));
    return api.upload('/grades/import-preview', fd);
  };

  const confirmImportScores = async (preview) => {
    const p = periodParams();
    const res = await api.post('/grades/import-commit', {
      class_id: Number(classId),
      ...p,
      entries: preview.entries,
    });
    showToast(
      lang === 'km'
        ? `បាននាំចូលពិន្ទុ ${num(res.saved)} ធាតុ!`
        : `Imported ${res.saved} scores — totals & ranks updated!`,
      'success'
    );
    loadSheet();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 no-print">
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <FileSpreadsheet className="w-7 h-7 text-[#1E3A8A]" />
          <span>{t('scoreEntry')}</span>
        </h1>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setTab('entry')} className={tab === 'entry' ? 'btn-primary' : 'btn-secondary'}>
            <FileSpreadsheet className="w-4 h-4" />
            <span>{t('scoreEntry')}</span>
          </button>
          <button onClick={() => setTab('bacii')} className={tab === 'bacii' ? 'btn-primary' : 'btn-secondary'}>
            <GraduationCap className="w-4 h-4" />
            <span>{t('baciiPrep')}</span>
          </button>
          <button onClick={() => navigate('/reports')} className="btn-secondary">
            <Award className="w-4 h-4" />
            <span>{t('navReports')}</span>
          </button>
        </div>
      </div>

      {tab === 'entry' && (
        <div className="space-y-4">
          <div className="card p-4 flex flex-wrap items-end gap-3">
            <div>
              <label className="text-xs font-bold text-slate-500">{t('classLabel')}</label>
              <select value={classId} onChange={(e) => setClassId(e.target.value)} className="input-field mt-1 w-52">
                {groupedClasses.map((g) => (
                  <optgroup key={g.grade} label={`${t('gradeWord')} ${g.grade}`}>
                    {g.list.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} — {pick(c, 'track_name_kh', 'track_name_en')}
                        {meta.scope.home_class_ids.includes(c.id) ? ' ★' : ''}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div className="flex-1 min-w-[240px]">
              <label className="text-xs font-bold text-slate-500">{lang === 'km' ? 'រយៈពេល / ការប្រឡង' : 'Period / Examination'}</label>
              <select value={period} onChange={(e) => setPeriod(e.target.value)} className="input-field mt-1">
                {periodOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div className="flex flex-wrap gap-2 ml-auto">
              {sheet && (
                <button
                  type="button"
                  onClick={() => api.download(`/grades/export/excel?${scoresQueryString()}`, `scores-${sheet.class_info.name}.xlsx`)}
                  className="btn-secondary"
                >
                  <Download className="w-5 h-5 text-[#16A34A]" />
                  <span>{t('exportExcel')}</span>
                </button>
              )}
              {canEditAny && (
                <button type="button" onClick={() => setShowImport(true)} className="btn-secondary">
                  <Upload className="w-5 h-5 text-[#1E3A8A]" />
                  <span>{t('importFile')}</span>
                </button>
              )}
              <button onClick={handleSave} disabled={saving || !canEditAny} className="btn-primary">
                {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                <span>{saving ? t('loading') : t('saveScores')}</span>
              </button>
            </div>
          </div>

          {sheet && (
            <div className="card p-4 flex flex-wrap items-start gap-3 text-sm bg-blue-50/60 dark:bg-blue-950/30">
              <Info className="w-5 h-5 text-[#1E3A8A] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p>
                  <strong>{sheet.class_info.name}</strong> • {pick(sheet.class_info, 'dept_kh', 'dept_en')} • {t('role_homeroom_teacher')}:{' '}
                  <strong>{pick(sheet.class_info, 'homeroom_kh', 'homeroom_en') || '-'}</strong>
                </p>
                {canEditAny ? (
                  <p className="text-[#16A34A] font-semibold">
                    {lang === 'km' ? 'អ្នកអាចបញ្ចូលពិន្ទុមុខវិជ្ជា៖ ' : 'You can enter scores for: '}
                    {sheet.subjects.filter((s) => s.can_edit).map((s) => pick(s, 'name_kh', 'name_en')).join(', ')}
                  </p>
                ) : (
                  <p className="text-slate-600 dark:text-slate-300 flex items-center gap-1">
                    <Lock className="w-4 h-4" />
                    {lang === 'km' ? 'មើលតែប៉ុណ្ណោះ (មិនមែនគ្រូបង្រៀនមុខវិជ្ជាក្នុងថ្នាក់នេះ)' : 'View only — you are not the subject teacher for this class'}
                  </p>
                )}
                {sheet.is_homeroom_view && (
                  <p className="text-[#1E3A8A] dark:text-blue-300 font-semibold">
                    {lang === 'km' ? 'ក្នុងនាមគ្រូបន្ទុកថ្នាក់ អ្នកអាចមើលពិន្ទុគ្រប់មុខវិជ្ជា' : 'As homeroom teacher you can review all subject scores'}
                  </p>
                )}
              </div>
            </div>
          )}

          {loading || !sheet ? (
            <PageSkeleton />
          ) : (
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                      <th className="p-3 font-bold sticky left-0 bg-slate-50 dark:bg-slate-800">{t('khmerName')}</th>
                      {sheet.subjects.map((sub) => (
                        <th key={sub.id} className={`p-3 font-bold text-center min-w-[104px] ${sub.can_edit ? 'bg-green-50 dark:bg-green-950/30' : ''} ${focusSubject === sub.id ? 'ring-2 ring-[#F59E0B] ring-inset' : ''}`}>
                          <div>{pick(sub, 'name_kh', 'name_en')}</div>
                          <div className="text-[11px] font-normal text-slate-500 truncate max-w-[110px]">{pick(sub, 'teacher_kh', 'teacher_en')}</div>
                          {!sub.can_edit && <Lock className="w-3 h-3 inline text-slate-400" />}
                        </th>
                      ))}
                      <th className="p-3 font-bold text-center">{t('total')}</th>
                      <th className="p-3 font-bold text-center">{t('average')}</th>
                      <th className="p-3 font-bold text-center">{t('rank')}</th>
                      <th className="p-3 font-bold text-center">{t('mention')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {entryPg.pageItems.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                        <td className="p-3 sticky left-0 bg-white dark:bg-slate-900">
                          <div className="font-bold">{row.name_kh}</div>
                          <div className="text-xs text-slate-500">{row.name_en} • {row.student_code}</div>
                        </td>
                        {sheet.subjects.map((sub) => {
                          const key = `${row.id}-${sub.id}`;
                          return (
                            <td key={sub.id} className="p-2 text-center">
                              {sub.can_edit ? (
                                <input
                                  type="number" min="0" max={sub.max_score} step="0.5"
                                  value={edited[key] ?? ''}
                                  onChange={(e) => setEdited({ ...edited, [key]: e.target.value })}
                                  className="w-20 min-h-[40px] text-center rounded-lg border-2 border-green-300 dark:border-green-800 bg-white dark:bg-slate-800 font-semibold"
                                />
                              ) : (
                                <span className="font-semibold text-slate-700 dark:text-slate-200">{row.subject_scores[sub.id] ?? '-'}</span>
                              )}
                            </td>
                          );
                        })}
                        <td className="p-3 text-center font-bold">{num(row.total_score)}</td>
                        <td className="p-3 text-center font-extrabold text-[#1E3A8A] dark:text-blue-300">{num(row.average_pct)}</td>
                        <td className="p-3 text-center font-bold">#{num(row.rank)}</td>
                        <td className="p-3 text-center">
                          <Badge tone={row.average_pct >= 80 ? 'success' : row.average_pct >= 50 ? 'primary' : 'danger'}>
                            {row.mention.grade} • {lang === 'km' ? row.mention.kh : row.mention.en}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={entryPg.page}
                totalPages={entryPg.totalPages}
                totalItems={entryPg.totalItems}
                pageSize={entryPg.pageSize}
                onPageChange={entryPg.setPage}
                onPageSizeChange={entryPg.setPageSize}
              />
            </div>
          )}
        </div>
      )}

      {tab === 'bacii' && (
        loading || !bacii ? (
          <PageSkeleton />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="card p-5">
                <p className="text-sm text-slate-500">{lang === 'km' ? 'សិស្សថ្នាក់ទី១២ (12A-12E)' : 'Grade 12 Candidates (12A-12E)'}</p>
                <p className="text-3xl font-extrabold text-[#1E3A8A] mt-1">{num(bacii.total_grade12)}</p>
              </div>
              <div className="card p-5">
                <p className="text-sm text-slate-500">{lang === 'km' ? 'ព្យាករណ៍ជាប់បាក់ឌុប' : 'Predicted BacII Pass'}</p>
                <p className="text-3xl font-extrabold text-[#16A34A] mt-1">{num(bacii.predicted_pass_count)}</p>
              </div>
              <div className="card p-5">
                <p className="text-sm text-slate-500">{lang === 'km' ? 'អត្រាត្រៀមខ្លួនរួចរាល់' : 'Readiness Pass Rate'}</p>
                <p className="text-3xl font-extrabold text-[#F59E0B] mt-1">{num(bacii.predicted_pass_rate)}%</p>
              </div>
            </div>
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800 text-sm">
                      <th className="p-3.5 font-bold">#</th>
                      <th className="p-3.5 font-bold">{t('khmerName')}</th>
                      <th className="p-3.5 font-bold">{t('classLabel')}</th>
                      <th className="p-3.5 font-bold">{t('department')}</th>
                      <th className="p-3.5 font-bold text-center">{lang === 'km' ? 'ភាគរយ' : 'Readiness'}</th>
                      <th className="p-3.5 font-bold text-center">{lang === 'km' ? 'និទ្ទេសព្យាករណ៍' : 'Predicted'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {baciiPg.pageItems.map((st) => (
                      <tr key={st.id}>
                        <td className="p-3.5 font-bold">{num(st.rank)}</td>
                        <td className="p-3.5">
                          <div className="font-bold">{st.name_kh}</div>
                          <div className="text-xs text-slate-500">{st.name_en} • {st.student_code}</div>
                        </td>
                        <td className="p-3.5"><Badge tone="primary">{st.class_name}</Badge></td>
                        <td className="p-3.5 text-sm">{pick(st, 'track_kh', 'track_en')}</td>
                        <td className="p-3.5 text-center font-bold">{num(st.readiness_pct)}%</td>
                        <td className="p-3.5 text-center">
                          <Badge tone={st.on_track ? 'success' : 'danger'}>
                            <Award className="w-3.5 h-3.5" />
                            {st.predicted_grade.grade} ({lang === 'km' ? st.predicted_grade.kh : st.predicted_grade.en})
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={baciiPg.page}
                totalPages={baciiPg.totalPages}
                totalItems={baciiPg.totalItems}
                pageSize={baciiPg.pageSize}
                onPageChange={baciiPg.setPage}
                onPageSizeChange={baciiPg.setPageSize}
              />
            </div>
          </div>
        )
      )}
      <FileImportModal
        open={showImport}
        onClose={() => setShowImport(false)}
        title={lang === 'km' ? 'នាំចូលពិន្ទុពីឯកសារ (Excel / CSV)' : 'Import Scores (Excel / CSV)'}
        subtitle={
          sheet
            ? `${sheet.class_info.name} • ${activePeriodLabel}`
            : ''
        }
        onDownloadTemplate={() =>
          api.download(
            `/grades/template/excel?${scoresQueryString()}`,
            `scores-template-${sheet?.class_info?.name || 'class'}.xlsx`
          )
        }
        onPreviewFile={previewImportScores}
        onConfirm={confirmImportScores}
        extraSummary={(p) => (
          <Badge tone="primary">
            {lang === 'km' ? `ពិន្ទុសរុប: ${num(p.entries_count)}` : `Score Cells: ${num(p.entries_count)}`}
          </Badge>
        )}
        columns={[
          { key: 'student_code', label: t('studentCode') },
          {
            key: 'student_name',
            label: t('khmerName'),
            render: (r) => <span className="font-semibold">{r.student_name || '-'}</span>,
          },
          {
            key: 'cells',
            label: t('subjectsWord'),
            render: (r) => (
              <div className="flex flex-wrap gap-1">
                {(r.cells || []).map((c, idx) => (
                  <span
                    key={idx}
                    className={`px-2 py-0.5 rounded-lg text-xs font-bold ${
                      c.valid
                        ? 'bg-blue-100 text-[#1E3A8A] dark:bg-blue-950 dark:text-blue-300'
                        : 'bg-red-100 text-[#DC2626] dark:bg-red-950 dark:text-red-300'
                    }`}
                  >
                    {c.subject_code}: {c.score}
                  </span>
                ))}
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
