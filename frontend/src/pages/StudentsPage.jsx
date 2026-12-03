import React, { useEffect, useState, useRef, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Users, Plus, Upload, Download, Printer, Search, FileText, Trash2, Edit2, X, Award, Loader2,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { PageSkeleton, Badge, ConfirmModal, EmptyState, useToast } from '../components/UI';
import FileImportModal from '../components/FileImportModal';
import Pagination, { usePagination } from '../components/Pagination';

export default function StudentsPage() {
  const { user } = useAuth();
  const { lang, t, pick, num, formatDate } = useI18n();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const docInputRef = useRef(null);

  const [students, setStudents] = useState([]);
  const [meta, setMeta] = useState({ classes: [], tracks: [], scope: { all: true } });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [gradeFilter, setGradeFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const studentsPg = usePagination(students, 15);
  const [docType, setDocType] = useState('birth_certificate');
  const [form, setForm] = useState({
    student_code: '', name_kh: '', name_en: '', gender: 'M', dob: '2011-01-01',
    grade_level: 7, class_id: '', track_id: '', parent_name: '', parent_phone: '', address: '',
  });

  const isAdmin = user?.role === 'admin';
  const canEdit = ['admin', 'department_head', 'teacher'].includes(user?.role);

  const myClasses = useMemo(() => {
    if (!meta.classes.length) return [];
    const sc = meta.scope;
    if (!sc || sc.all) return meta.classes;
    const ids = new Set([...(sc.home_class_ids || []), ...(sc.teach_class_ids || []), ...(sc.dept_class_ids || [])]);
    return meta.classes.filter((c) => ids.has(c.id));
  }, [meta]);

  const filteredClassOptions = useMemo(() => {
    return myClasses.filter((c) => {
      if (gradeFilter && String(c.grade_level) !== gradeFilter) return false;
      if (deptFilter && c.track_code !== deptFilter) return false;
      return true;
    });
  }, [myClasses, gradeFilter, deptFilter]);

  const loadData = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set('search', search);
      if (gradeFilter) qs.set('grade_level', gradeFilter);
      if (deptFilter) qs.set('dept_code', deptFilter);
      if (classFilter) qs.set('class_id', classFilter);
      const [stRes, metaRes] = await Promise.all([
        api.get(`/students?${qs.toString()}`),
        api.get('/dashboard/meta'),
      ]);
      setStudents(stRes.students || []);
      setMeta(metaRes);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [classFilter, gradeFilter, deptFilter]);

  const handleSaveStudent = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (form.id) {
        await api.put(`/students/${form.id}`, form);
        showToast(lang === 'km' ? 'បានកែប្រែព័ត៌មានសិស្ស!' : 'Student updated!', 'success');
      } else {
        await api.post('/students', form);
        showToast(lang === 'km' ? 'បានបន្ថែមសិស្សថ្មី!' : 'Student added!', 'success');
      }
      setShowForm(false);
      loadData();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const previewImportStudents = async (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return api.upload('/students/import-preview', fd);
  };

  const confirmImportStudents = async (preview) => {
    const res = await api.post('/students/import-commit', { rows: preview.rows });
    showToast(
      lang === 'km'
        ? `បាននាំចូលសិស្ស ${num(res.imported)}/${num(res.total)} នាក់!`
        : `Imported ${res.imported}/${res.total} students!`,
      'success'
    );
    loadData();
  };

  const handleUploadDoc = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedStudent) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('doc_type', docType);
    setUploadingDoc(true);
    try {
      const res = await api.upload(`/students/${selectedStudent.id}/documents`, fd);
      setSelectedStudent(res.student);
      showToast(lang === 'km' ? 'បានផ្ទុកឡើងឯកសារជោគជ័យ!' : 'Document uploaded!', 'success');
      loadData();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setUploadingDoc(false);
      e.target.value = '';
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.del(`/students/${deleteTarget.id}`);
      showToast(lang === 'km' ? 'បានលុបទិន្នន័យសិស្ស' : 'Student deleted', 'success');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setDeleting(false);
    }
  };

  const openAdd = () => {
    const defaultCls = filteredClassOptions[0] || meta.classes[0];
    setForm({
      student_code: `ST${defaultCls?.name || '7A'}${String(students.length + 1).padStart(2, '0')}`,
      name_kh: '', name_en: '', gender: 'M', dob: '2011-05-10',
      grade_level: defaultCls?.grade_level || 7,
      class_id: defaultCls?.id || '',
      track_id: defaultCls?.track_id || meta.tracks[0]?.id || '',
      parent_name: '', parent_phone: '', address: 'Phnom Penh',
    });
    setShowForm(true);
  };

  const openEdit = (st) => {
    setForm({
      id: st.id, student_code: st.student_code, name_kh: st.name_kh, name_en: st.name_en,
      gender: st.gender, dob: String(st.dob || '').slice(0, 10), grade_level: st.grade_level,
      class_id: st.class_id || '', track_id: st.track_id || '',
      parent_name: st.parent_name || '', parent_phone: st.parent_phone || '', address: st.address || '',
    });
    setShowForm(true);
  };

  const selectedModalClass = meta.classes.find((c) => String(c.id) === String(form.class_id));

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2">
            <Users className="w-7 h-7 text-[#1E3A8A]" />
            <span>{t('navStudents')} ({num(students.length)})</span>
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {lang === 'km' ? 'ថ្នាក់ទី៧-១២ • ៣០ ថ្នាក់ (A-E)' : 'Grades 7-12 • 30 Classes (A-E)'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAdmin && (
            <>
              <button onClick={openAdd} className="btn-primary">
                <Plus className="w-5 h-5" />
                <span>{t('addStudent')}</span>
              </button>
              <button onClick={() => setShowImport(true)} className="btn-secondary">
                <Upload className="w-5 h-5 text-[#1E3A8A]" />
                <span>{t('importFile')}</span>
              </button>
            </>
          )}
          <button
            onClick={() => api.download('/students/export/excel', 'sala-smart-students.xlsx')}
            className="btn-secondary"
          >
            <Download className="w-5 h-5 text-[#16A34A]" />
            <span>{t('exportExcel')}</span>
          </button>
          <button onClick={() => window.print()} className="btn-secondary">
            <Printer className="w-5 h-5" />
            <span>{t('exportPdf')}</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-4 flex flex-wrap gap-3 no-print">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadData()}
            placeholder={t('searchPlaceholder')}
            className="input-field pl-11"
          />
        </div>
        <select
          value={gradeFilter}
          onChange={(e) => { setGradeFilter(e.target.value); setClassFilter(''); }}
          className="input-field w-40"
        >
          <option value="">{t('allGrades')}</option>
          {[7, 8, 9, 10, 11, 12].map((g) => (
            <option key={g} value={g}>{t('gradeWord')} {num(g)}</option>
          ))}
        </select>
        <select
          value={deptFilter}
          onChange={(e) => { setDeptFilter(e.target.value); setClassFilter(''); }}
          className="input-field w-52"
        >
          <option value="">{lang === 'km' ? 'គ្រប់ផ្នែកសិក្សា' : 'All Departments'}</option>
          {['GENERAL', 'SCIENCE', 'SOCIAL'].map((d) => (
            <option key={d} value={d}>{t(`dept_${d}`)}</option>
          ))}
        </select>
        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="input-field w-44"
        >
          <option value="">{t('allClasses')}</option>
          {filteredClassOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({lang === 'km' ? c.track_name_kh : c.track_name_en})
            </option>
          ))}
        </select>
        <button onClick={loadData} className="btn-primary sm:w-auto">
          <Search className="w-4 h-4" />
          <span>{lang === 'km' ? 'ស្វែងរក' : 'Search'}</span>
        </button>
      </div>

      {/* Students List */}
      {loading ? (
        <PageSkeleton />
      ) : !students.length ? (
        <EmptyState
          icon={<Users className="w-8 h-8" />}
          title={t('noData')}
          actionLabel={isAdmin ? t('addStudent') : undefined}
          onAction={isAdmin ? openAdd : undefined}
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-sm">
                  <th className="p-3.5 font-bold">{t('studentCode')}</th>
                  <th className="p-3.5 font-bold">{t('khmerName')} / {t('englishName')}</th>
                  <th className="p-3.5 font-bold">{t('classLabel')}</th>
                  <th className="p-3.5 font-bold hidden md:table-cell">{t('department')}</th>
                  <th className="p-3.5 font-bold hidden lg:table-cell">{t('parentInfo')}</th>
                  <th className="p-3.5 font-bold text-right no-print">{lang === 'km' ? 'សកម្មភាព' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {studentsPg.pageItems.map((st) => (
                <tr key={st.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="p-3.5 font-mono text-sm font-bold text-[#1E3A8A] dark:text-blue-400">
                    {st.student_code}
                  </td>
                  <td className="p-3.5">
                    <div className="flex items-center gap-3">
                      {st.photo_url ? (
                        <img src={st.photo_url} alt={st.name_en} className="w-10 h-10 rounded-full object-cover" />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-950 text-[#1E3A8A] dark:text-blue-300 font-bold flex items-center justify-center shrink-0">
                          {st.name_en[0]}
                        </div>
                      )}
                      <div>
                        <p className="font-bold">{st.name_kh}</p>
                        <p className="text-sm text-slate-500">
                          {st.name_en} • {st.gender === 'F' ? t('female') : t('male')}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="p-3.5">
                    <Badge tone="primary">{st.class_name || `G${st.grade_level}`}</Badge>
                  </td>
                  <td className="p-3.5 hidden md:table-cell text-sm">
                    <Badge tone={st.track_code === 'SCIENCE' ? 'primary' : st.track_code === 'SOCIAL' ? 'accent' : 'slate'}>
                      {pick(st, 'track_name_kh', 'track_name_en')}
                    </Badge>
                  </td>
                  <td className="p-3.5 hidden lg:table-cell text-sm">
                    <p className="font-medium">{st.parent_name}</p>
                    <p className="text-slate-500">{st.parent_phone}</p>
                  </td>
                  <td className="p-3.5 text-right no-print">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => navigate(`/reports?type=student&class_id=${st.class_id}`)}
                        className="btn-secondary min-h-[38px] px-3 py-1.5 text-xs"
                      >
                        <Award className="w-4 h-4 text-[#F59E0B]" />
                        <span>{t('reportCard')}</span>
                      </button>
                      <button
                        onClick={() => setSelectedStudent(st)}
                        className="btn-secondary min-h-[38px] px-3 py-1.5 text-xs"
                      >
                        <FileText className="w-4 h-4" />
                        <span>{t('documents')}</span>
                      </button>
                      {canEdit && (
                        <button
                          onClick={() => openEdit(st)}
                          className="btn-secondary min-h-[38px] px-3 py-1.5 text-xs"
                        >
                          <Edit2 className="w-4 h-4" />
                          <span>{t('edit')}</span>
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          onClick={() => setDeleteTarget(st)}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-red-50 text-[#DC2626] hover:bg-red-100 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span>{t('delete')}</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={studentsPg.page}
            totalPages={studentsPg.totalPages}
            totalItems={studentsPg.totalItems}
            pageSize={studentsPg.pageSize}
            onPageChange={studentsPg.setPage}
            onPageSizeChange={studentsPg.setPageSize}
          />
        </div>
      )}

      {/* Student Profile & Document Upload Modal */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="card max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">{selectedStudent.name_kh} ({selectedStudent.name_en})</h2>
              <button onClick={() => setSelectedStudent(null)} className="p-2 rounded-xl hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl">
              <div><span className="text-slate-500">{t('studentCode')}:</span> <strong>{selectedStudent.student_code}</strong></div>
              <div><span className="text-slate-500">{t('classLabel')}:</span> <strong>{selectedStudent.class_name}</strong></div>
              <div><span className="text-slate-500">{t('department')}:</span> <strong>{pick(selectedStudent, 'track_name_kh', 'track_name_en')}</strong></div>
              <div><span className="text-slate-500">{t('dob')}:</span> <strong>{formatDate(selectedStudent.dob)}</strong></div>
              <div><span className="text-slate-500">{t('parentInfo')}:</span> <strong>{selectedStudent.parent_phone}</strong></div>
              <div className="col-span-2"><span className="text-slate-500">{t('address')}:</span> <strong>{selectedStudent.address}</strong></div>
            </div>

            <div className="space-y-2">
              <h3 className="font-bold text-base">{t('documents')}</h3>
              {(selectedStudent.documents || []).map((doc, idx) => (
                <div key={idx} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                    <span className="truncate font-medium">{doc.name}</span>
                  </div>
                  <Badge>{doc.type}</Badge>
                </div>
              ))}
            </div>

            {canEdit && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-2">
                <select value={docType} onChange={(e) => setDocType(e.target.value)} className="input-field flex-1">
                  <option value="birth_certificate">{lang === 'km' ? 'សំបុត្រកំណើត' : 'Birth Certificate'}</option>
                  <option value="previous_record">{lang === 'km' ? 'សៀវភៅតាមដានសាលាចាស់' : 'Previous School Record'}</option>
                  <option value="photo">{lang === 'km' ? 'រូបថតសិស្ស' : 'Student Photo'}</option>
                </select>
                <button type="button" onClick={() => docInputRef.current?.click()} disabled={uploadingDoc} className="btn-primary shrink-0">
                  {uploadingDoc ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  <span>{uploadingDoc ? t('loading') : t('uploadDoc')}</span>
                </button>
                <input ref={docInputRef} type="file" hidden onChange={handleUploadDoc} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Student Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form onSubmit={handleSaveStudent} className="card max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">{form.id ? t('edit') : t('addStudent')}</h2>
              <button type="button" onClick={() => setShowForm(false)} className="p-2 rounded-xl hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-bold">{t('studentCode')}</label>
                <input className="input-field mt-1" value={form.student_code} onChange={(e) => setForm({ ...form, student_code: e.target.value })} required disabled={Boolean(form.id)} />
              </div>
              <div>
                <label className="text-sm font-bold">{t('gender')}</label>
                <select className="input-field mt-1" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                  <option value="M">{t('male')}</option>
                  <option value="F">{t('female')}</option>
                </select>
              </div>
              <div>
                <label className="text-sm font-bold">{t('khmerName')}</label>
                <input className="input-field mt-1" value={form.name_kh} onChange={(e) => setForm({ ...form, name_kh: e.target.value })} required />
              </div>
              <div>
                <label className="text-sm font-bold">{t('englishName')}</label>
                <input className="input-field mt-1" value={form.name_en} onChange={(e) => setForm({ ...form, name_en: e.target.value })} required />
              </div>
              <div>
                <label className="text-sm font-bold">{t('dob')}</label>
                <input type="date" className="input-field mt-1" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} />
              </div>
              <div>
                <label className="text-sm font-bold">{t('classLabel')}</label>
                <select
                  className="input-field mt-1"
                  value={form.class_id}
                  onChange={(e) => {
                    const cls = meta.classes.find((c) => String(c.id) === e.target.value);
                    setForm({
                      ...form,
                      class_id: e.target.value,
                      grade_level: cls ? cls.grade_level : form.grade_level,
                      track_id: cls ? cls.track_id : form.track_id,
                    });
                  }}
                >
                  {[7, 8, 9, 10, 11, 12].map((g) => (
                    <optgroup key={g} label={`${t('gradeWord')} ${g}`}>
                      {meta.classes.filter((c) => c.grade_level === g).map((c) => (
                        <option key={c.id} value={c.id}>{c.name} ({pick(c, 'track_name_kh', 'track_name_en')})</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-bold">{t('department')}</label>
                <input
                  className="input-field mt-1 bg-slate-100 dark:bg-slate-800/80"
                  value={selectedModalClass ? pick(selectedModalClass, 'track_name_kh', 'track_name_en') : ''}
                  disabled
                />
              </div>
              <div>
                <label className="text-sm font-bold">{t('parentInfo')} (Phone)</label>
                <input className="input-field mt-1" value={form.parent_phone} onChange={(e) => setForm({ ...form, parent_phone: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <label className="text-sm font-bold">{t('address')}</label>
                <input className="input-field mt-1" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowForm(false)} disabled={saving} className="btn-secondary">{t('cancel')}</button>
              <button type="submit" disabled={saving} className="btn-primary">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{saving ? t('loading') : t('save')}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <FileImportModal
        open={showImport}
        onClose={() => setShowImport(false)}
        title={lang === 'km' ? 'នាំចូលទិន្នន័យសិស្ស (Excel / CSV)' : 'Import Students (Excel / CSV)'}
        subtitle={
          lang === 'km'
            ? 'ផ្ទុកឡើងបញ្ជីសិស្ស (.xlsx, .xls, .csv) — ថ្នាក់ទី៧-៩ (ទូទៅ) និងថ្នាក់ទី១០-១២ (វិទ្យាសាស្ត្រ A-C / សង្គម D-E)។'
            : 'Upload student list (.xlsx, .xls, .csv) — class_name (7A–12E) sets Grade and Department automatically.'
        }
        onDownloadTemplate={() => api.download('/students/template/excel', 'students-import-template.xlsx')}
        onPreviewFile={previewImportStudents}
        onConfirm={confirmImportStudents}
        columns={[
          { key: 'student_code', label: t('studentCode') },
          {
            key: 'name',
            label: t('khmerName'),
            render: (r) => (
              <div>
                <div className="font-bold">{r.name_kh}</div>
                <div className="text-xs text-slate-500">{r.name_en} • {r.gender}</div>
              </div>
            ),
          },
          {
            key: 'class_name',
            label: t('classLabel'),
            render: (r) => (
              <div className="flex items-center gap-1.5">
                <Badge tone="primary">{r.class_name || '-'}</Badge>
                <span className="text-xs text-slate-500">{r.track_code}</span>
              </div>
            ),
          },
        ]}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        danger
        loading={deleting}
        title={t('delete')}
        message={
          lang === 'km'
            ? `តើអ្នកប្រាកដជាចង់លុបសិស្ស ${deleteTarget?.name_kh} មែនទេ?`
            : `Are you sure you want to remove ${deleteTarget?.name_en}?`
        }
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
