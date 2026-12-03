import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FileText, Printer, Download, User, CalendarDays, GraduationCap, Trophy, BookOpen, ClipboardCheck,
  School, Building2, Landmark,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { PageSkeleton, Badge, EmptyState, StatCard, useToast } from '../components/UI';
import Pagination, { usePagination } from '../components/Pagination';

function ReportTable({ columns, rows, title, exportName, exportCsvLabel, noDataLabel }) {
  const pg = usePagination(rows, 15);
  return (
    <div className="card overflow-hidden">
      {(title || exportName) && (
        <div className="p-4 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800">
          <h3 className="font-bold text-lg">{title}</h3>
          {exportName && rows.length > 0 && (
            <button onClick={() => exportCsv(exportName, columns, rows)} className="btn-secondary min-h-[38px] px-3 py-1.5 text-xs no-print">
              <Download className="w-4 h-4" />
              <span>{exportCsvLabel}</span>
            </button>
          )}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
              {columns.map((c) => (
                <th key={c.key} className={`p-3 font-bold whitespace-nowrap ${c.center ? 'text-center' : ''}`}>{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {pg.pageItems.map((r, i) => (
              <tr key={r.student_id ?? r.class_id ?? r.subject_id ?? r.dept_code ?? (pg.startIndex + i)} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                {columns.map((c) => (
                  <td key={c.key} className={`p-3 ${c.center ? 'text-center' : ''}`}>{c.render ? c.render(r, pg.startIndex + i) : r[c.key]}</td>
                ))}
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={columns.length} className="p-6 text-center text-slate-500">{noDataLabel}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination
        page={pg.page}
        totalPages={pg.totalPages}
        totalItems={pg.totalItems}
        pageSize={pg.pageSize}
        onPageChange={pg.setPage}
        onPageSizeChange={pg.setPageSize}
      />
    </div>
  );
}

const REPORTS = [
  { id: 'student', icon: User, en: 'Individual Student Report', kh: 'របាយការណ៍សិក្សាបុគ្គល' },
  { id: 'monthly', icon: CalendarDays, en: 'Monthly Performance', kh: 'លទ្ធផលសិក្សាប្រចាំខែ' },
  { id: 'sem1', icon: GraduationCap, en: 'Semester 1 Exam Results', kh: 'លទ្ធផលប្រឡងឆមាសទី១' },
  { id: 'sem2', icon: GraduationCap, en: 'Semester 2 Exam Results', kh: 'លទ្ធផលប្រឡងឆមាសទី២' },
  { id: 'ranking', icon: Trophy, en: 'Class Ranking', kh: 'ចំណាត់ថ្នាក់ក្នុងថ្នាក់' },
  { id: 'subjects', icon: BookOpen, en: 'Subject Performance', kh: 'លទ្ធផលតាមមុខវិជ្ជា' },
  { id: 'attendance', icon: ClipboardCheck, en: 'Attendance & Absence', kh: 'វត្តមាន និងអវត្តមាន' },
  { id: 'homeroom', icon: School, en: 'Homeroom Teacher Summary', kh: 'សង្ខេបគ្រូបន្ទុកថ្នាក់' },
  { id: 'departments', icon: Building2, en: 'Science / Social Science Departments', kh: 'របាយការណ៍ផ្នែកសិក្សា', managers: true },
  { id: 'school', icon: Landmark, en: 'Overall School Performance', kh: 'លទ្ធផលសិក្សាទូទាំងសាលា', managers: true },
];

const qs = (obj) =>
  new URLSearchParams(Object.entries(obj).filter(([, v]) => v !== '' && v !== null && v !== undefined)).toString();

function exportCsv(filename, columns, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = columns.map((c) => esc(c.csvLabel || c.label)).join(',');
  const body = rows.map((r) => columns.map((c) => esc(c.text ? c.text(r) : r[c.key])).join(',')).join('\n');
  const blob = new Blob([`\uFEFF${head}\n${body}`], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function ReportsPage() {
  const { user } = useAuth();
  const { lang, t, pick, num, formatDate } = useI18n();
  const { showToast } = useToast();
  const [params] = useSearchParams();

  const role = user?.role;
  const isStudent = role === 'student';
  const isManager = ['admin', 'academic_director', 'department_head'].includes(role);

  const [meta, setMeta] = useState(null);
  const [type, setType] = useState(isStudent ? 'student' : params.get('type') || 'monthly');
  const [filters, setFilters] = useState({
    class_id: params.get('class_id') || '',
    grade_level: '',
    dept_code: '',
    month: params.get('month') || '1',
    period: 'month-1',
    att_month: '',
    student_id: '',
  });
  const [students, setStudents] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const L = (en, kh) => (lang === 'km' ? kh : en);
  const set = (patch) => setFilters((f) => ({ ...f, ...patch }));

  const visibleReports = REPORTS.filter((r) => {
    if (isStudent) return r.id === 'student';
    if (r.managers) return isManager;
    return true;
  });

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
      const preferred = sc.home_class_ids[0] || sc.dept_class_ids[0] || sc.teach_class_ids[0] || m.classes[0]?.id;
      setFilters((f) => ({ ...f, class_id: f.class_id || (['ranking', 'homeroom', 'student'].includes(type) ? String(preferred) : '') }));
    });
  }, []);

  // Student list for the individual report picker
  useEffect(() => {
    if (type !== 'student' || isStudent || !filters.class_id) return;
    api.get(`/students?class_id=${filters.class_id}`).then((r) => {
      setStudents(r.students || []);
      setFilters((f) => ({ ...f, student_id: r.students?.[0] ? String(r.students[0].id) : '' }));
    }).catch(() => {});
  }, [type, filters.class_id]);

  const needsClass = ['ranking', 'homeroom'].includes(type);

  useEffect(() => {
    if (!meta) return;
    const f = filters;
    let url = '';
    if (type === 'student') {
      const id = isStudent ? user.profile?.id : f.student_id;
      if (!id) { setData(null); setLoading(false); return; }
      url = `/grades/report-card/${id}`;
    } else if (type === 'monthly') url = `/reports/monthly?${qs({ month: f.month, class_id: f.class_id, grade_level: f.grade_level, dept_code: f.dept_code })}`;
    else if (type === 'sem1' || type === 'sem2') url = `/reports/semester?${qs({ semester: type === 'sem1' ? 1 : 2, class_id: f.class_id, grade_level: f.grade_level, dept_code: f.dept_code })}`;
    else if (type === 'ranking') url = `/reports/class-ranking?${qs({ class_id: f.class_id, period: f.period })}`;
    else if (type === 'subjects') url = `/reports/subject-performance?${qs({ period: f.period, class_id: f.class_id, grade_level: f.grade_level, dept_code: f.dept_code })}`;
    else if (type === 'attendance') url = `/reports/attendance?${qs({ class_id: f.class_id, grade_level: f.grade_level, dept_code: f.dept_code, month: f.att_month })}`;
    else if (type === 'homeroom') url = `/reports/homeroom?${qs({ class_id: f.class_id, period: f.period })}`;
    else if (type === 'departments') url = `/reports/departments?${qs({ period: f.period })}`;
    else if (type === 'school') url = `/reports/overview?${qs({ period: f.period, grade_level: f.grade_level, dept_code: f.dept_code })}`;

    if (needsClass && !f.class_id) return;
    setLoading(true);
    api.get(url)
      .then((r) => setData(r))
      .catch((err) => { setData(null); showToast(err.message, 'error'); })
      .finally(() => setLoading(false));
  }, [meta, type, filters.class_id, filters.grade_level, filters.dept_code, filters.month, filters.period, filters.att_month, filters.student_id]);

  const changeType = (id) => {
    setData(null);
    setType(id);
    if (['ranking', 'homeroom', 'student'].includes(id) && !filters.class_id && meta) {
      const sc = meta.scope;
      set({ class_id: String(sc.home_class_ids[0] || sc.dept_class_ids[0] || sc.teach_class_ids[0] || meta.classes[0]?.id) });
    }
  };

  const periodOptions = [
    ...(meta?.calendar?.months || []).map((m) => ({ v: `month-${m.index}`, l: L(`Monthly - ${m.en}`, `ប្រចាំខែ ${m.kh}`) })),
    { v: 'exam-1', l: L('Semester 1 Exam', 'ប្រឡងឆមាសទី១') },
    { v: 'exam-2', l: L('Semester 2 Exam', 'ប្រឡងឆមាសទី២') },
    { v: 'sem-1', l: L('Semester 1 Average', 'មធ្យមឆមាសទី១') },
    { v: 'sem-2', l: L('Semester 2 Average', 'មធ្យមឆមាសទី២') },
    { v: 'year', l: L('Yearly Average', 'មធ្យមប្រចាំឆ្នាំ') },
  ];

  // ----------------------------------------------------------------- shared small components
  const Mention = ({ m }) =>
    m ? (
      <Badge tone={m.grade <= 'B' ? 'success' : m.grade <= 'E' ? 'primary' : 'danger'}>
        {m.grade} • {lang === 'km' ? m.kh : m.en}
      </Badge>
    ) : <span className="text-slate-400">-</span>;

  const Pct = ({ v }) => (v === null || v === undefined ? <span className="text-slate-400">-</span> : <strong>{num(v)}</strong>);

  const Table = (props) => <ReportTable {...props} exportCsvLabel={t('exportCsv')} noDataLabel={t('noData')} />;

  const studentCol = (extra = {}) => ({
    key: 'student', label: L('Student', 'សិស្ស'), csvLabel: 'Student',
    text: (r) => `${r.student_code} ${r.name_en}`,
    render: (r) => (
      <div>
        <div className="font-bold">{r.name_kh}</div>
        <div className="text-xs text-slate-500">{r.name_en} • {r.student_code}</div>
      </div>
    ),
    ...extra,
  });
  const rankCol = (key = 'rank', label = L('Rank', 'ចំណាត់ថ្នាក់')) => ({
    key, label, center: true,
    render: (r) => (r[key] ? <span className="font-extrabold text-[#1E3A8A] dark:text-blue-300">#{num(r[key])}</span> : '-'),
    text: (r) => r[key] ?? '',
  });
  const avgCol = (key = 'average', label = L('Average', 'មធ្យមភាគ')) => ({
    key, label, center: true, render: (r) => <Pct v={r[key]} />, text: (r) => r[key] ?? '',
  });
  const mentionCol = { key: 'mention', label: L('Grade', 'និទ្ទេស'), center: true, render: (r) => <Mention m={r.mention} />, text: (r) => r.mention?.grade || '' };
  const classStatCols = [
    { key: 'class_name', label: L('Class', 'ថ្នាក់'), render: (r) => <Badge tone="primary">{r.class_name}</Badge>, text: (r) => r.class_name },
    { key: 'dept', label: t('department'), render: (r) => pick(r, 'dept_kh', 'dept_en'), text: (r) => r.dept_en },
    { key: 'homeroom', label: t('role_homeroom_teacher'), render: (r) => pick(r, 'homeroom_kh', 'homeroom_en') || '-', text: (r) => r.homeroom_en || '' },
    { key: 'students', label: t('students'), center: true, render: (r) => num(r.students), text: (r) => r.students },
    avgCol('average', L('Class Average', 'មធ្យមថ្នាក់')),
    { key: 'pass_rate', label: t('passRate'), center: true, render: (r) => (r.pass_rate === null ? '-' : `${num(r.pass_rate)}%`), text: (r) => r.pass_rate ?? '' },
    {
      key: 'top', label: L('Top Student', 'សិស្សពូកែបំផុត'),
      render: (r) => (r.top ? `${pick(r.top, 'name_kh', 'name_en')} (${num(r.top.average)})` : '-'),
      text: (r) => (r.top ? `${r.top.name_en} (${r.top.average})` : ''),
    },
  ];
  const subjectMatrixCols = (subjects) => subjects.map((s) => ({
    key: `s${s.id}`, label: pick(s, 'name_kh', 'name_en'), center: true,
    render: (r) => (r.scores?.[s.id] === null || r.scores?.[s.id] === undefined ? <span className="text-slate-300">-</span> : num(r.scores[s.id])),
    text: (r) => r.scores?.[s.id] ?? '',
  }));
  const subjectStatCols = [
    { key: 'subject', label: L('Subject', 'មុខវិជ្ជា'), render: (r) => <span className="font-bold">{pick(r, 'subject_kh', 'subject_en')}</span>, text: (r) => r.subject_en },
    { key: 'scored', label: L('Scored', 'មានពិន្ទុ'), center: true, render: (r) => num(r.scored), text: (r) => r.scored },
    avgCol('average', L('Average', 'មធ្យមភាគ')),
    { key: 'highest', label: L('Highest', 'ខ្ពស់បំផុត'), center: true, render: (r) => <Pct v={r.highest} />, text: (r) => r.highest ?? '' },
    { key: 'lowest', label: L('Lowest', 'ទាបបំផុត'), center: true, render: (r) => <Pct v={r.lowest} />, text: (r) => r.lowest ?? '' },
    { key: 'pass_rate', label: t('passRate'), center: true, render: (r) => (r.pass_rate === null ? '-' : `${num(r.pass_rate)}%`), text: (r) => r.pass_rate ?? '' },
  ];

  // ----------------------------------------------------------------- filter bar
  const sel = (label, value, onChange, options, width = 'w-44') => (
    <div>
      <label className="text-xs font-bold text-slate-500">{label}</label>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={`input-field mt-1 ${width}`}>{options}</select>
    </div>
  );
  const classOptions = (withAll) => (
    <>
      {withAll && <option value="">{t('allClasses')}</option>}
      {[7, 8, 9, 10, 11, 12].map((g) => {
        const list = myClasses.filter((c) => c.grade_level === g);
        return list.length ? (
          <optgroup key={g} label={`${t('gradeWord')} ${g}`}>
            {list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </optgroup>
        ) : null;
      })}
    </>
  );
  const gradeSelect = sel(t('gradeWord'), filters.grade_level, (v) => set({ grade_level: v }),
    <><option value="">{t('allGrades')}</option>{[7, 8, 9, 10, 11, 12].map((g) => <option key={g} value={g}>{t('gradeWord')} {g}</option>)}</>, 'w-40');
  const deptSelect = sel(t('department'), filters.dept_code, (v) => set({ dept_code: v }),
    <><option value="">{L('All', 'ទាំងអស់')}</option>{['GENERAL', 'SCIENCE', 'SOCIAL'].map((d) => <option key={d} value={d}>{t(`dept_${d}`)}</option>)}</>, 'w-52');
  const periodSelect = sel(L('Period', 'រយៈពេល'), filters.period, (v) => set({ period: v }),
    <>{periodOptions.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</>, 'w-60');
  const monthSelect = sel(L('Month', 'ខែ'), filters.month, (v) => set({ month: v }),
    <>{(meta?.calendar?.months || []).map((m) => <option key={m.index} value={m.index}>{L(`${m.en} (Month ${m.index})`, `${m.kh} (ខែទី ${m.index})`)}</option>)}</>, 'w-56');

  const filterBar = () => {
    if (isStudent) return null;
    const bits = [];
    if (type === 'student') {
      bits.push(sel(t('classLabel'), filters.class_id, (v) => set({ class_id: v }), classOptions(false), 'w-40'));
      bits.push(sel(t('navStudents'), filters.student_id, (v) => set({ student_id: v }),
        <>{students.map((s) => <option key={s.id} value={s.id}>{s.student_code} - {pick(s, 'name_kh', 'name_en')}</option>)}</>, 'w-72'));
    } else if (type === 'monthly') {
      bits.push(monthSelect, gradeSelect, deptSelect, sel(t('classLabel'), filters.class_id, (v) => set({ class_id: v }), classOptions(true), 'w-40'));
    } else if (type === 'sem1' || type === 'sem2') {
      bits.push(gradeSelect, deptSelect, sel(t('classLabel'), filters.class_id, (v) => set({ class_id: v }), classOptions(true), 'w-40'));
    } else if (type === 'ranking' || type === 'homeroom') {
      bits.push(sel(t('classLabel'), filters.class_id, (v) => set({ class_id: v }), classOptions(false), 'w-40'), periodSelect);
    } else if (type === 'subjects') {
      bits.push(periodSelect, gradeSelect, deptSelect, sel(t('classLabel'), filters.class_id, (v) => set({ class_id: v }), classOptions(true), 'w-40'));
    } else if (type === 'attendance') {
      bits.push(gradeSelect, deptSelect, sel(t('classLabel'), filters.class_id, (v) => set({ class_id: v }), classOptions(true), 'w-40'));
      bits.push(
        <div key="am">
          <label className="text-xs font-bold text-slate-500">{L('Month (optional)', 'ខែ (ស្រេចចិត្ត)')}</label>
          <input type="month" value={filters.att_month} onChange={(e) => set({ att_month: e.target.value })} className="input-field mt-1 w-44" />
        </div>
      );
    } else if (type === 'departments') bits.push(periodSelect);
    else if (type === 'school') bits.push(periodSelect, gradeSelect, deptSelect);
    return (
      <div className="card p-4 flex flex-wrap items-end gap-3 no-print">
        {bits.map((b, i) => <React.Fragment key={i}>{b}</React.Fragment>)}
        <button onClick={() => window.print()} className="btn-primary ml-auto">
          <Printer className="w-5 h-5" />
          <span>{t('print')} / PDF</span>
        </button>
      </div>
    );
  };

  // ----------------------------------------------------------------- report bodies
  const periodTitle = (d) => (d?.period_label ? L(d.period_label.en, d.period_label.kh) : '');

  const renderMonthly = (d) => (
    <div className="space-y-4">
      {d.is_november_report && (
        <div className="card p-4 border-2 border-[#F59E0B] bg-amber-50 dark:bg-amber-950/30 font-semibold">
          {L('November report - displayed every November (Month 1 of the school year).', 'របាយការណ៍ខែវិច្ឆិកា - បង្ហាញជារៀងរាល់ខែវិច្ឆិកា (ខែទី១ នៃឆ្នាំសិក្សា)។')}
        </div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard icon={<School className="w-6 h-6" />} label={L('Classes', 'ថ្នាក់')} value={num(d.summary.classes_count)} tone="primary" />
        <StatCard icon={<User className="w-6 h-6" />} label={t('students')} value={num(d.summary.scored_count)} subtext={`/ ${num(d.summary.students_count)}`} tone="accent" />
        <StatCard icon={<Trophy className="w-6 h-6" />} label={t('average')} value={d.summary.average === null ? '-' : num(d.summary.average)} tone="success" />
        <StatCard icon={<ClipboardCheck className="w-6 h-6" />} label={t('passRate')} value={d.summary.pass_rate === null ? '-' : `${num(d.summary.pass_rate)}%`} tone="warning" />
      </div>
      <Table title={L('Class performance', 'លទ្ធផលតាមថ្នាក់')} columns={classStatCols} rows={d.classes} exportName={`monthly-${d.month.en}-classes.csv`} />
      <Table
        title={L('Student ranking (all selected classes)', 'ចំណាត់ថ្នាក់សិស្ស')}
        exportName={`monthly-${d.month.en}-students.csv`}
        columns={[
          { key: 'n', label: '#', center: true, render: (_, i) => num(i + 1), text: (_, i) => i },
          studentCol(), { key: 'class_name', label: L('Class', 'ថ្នាក់'), render: (r) => <Badge>{r.class_name}</Badge>, text: (r) => r.class_name },
          { key: 'total', label: t('total'), center: true, render: (r) => num(r.total), text: (r) => r.total },
          avgCol(), rankCol('rank', L('Class Rank', 'ចំណាត់ថ្នាក់ក្នុងថ្នាក់')), mentionCol,
        ]}
        rows={d.students.filter((s) => s.average !== null)}
      />
    </div>
  );

  const renderSemester = (d) => (
    <div className="space-y-4">
      <div className="card p-4 text-sm flex flex-wrap gap-4 items-center">
        <Badge tone="accent">{L(`Semester ${d.semester} Examination`, `ការប្រឡងឆមាសទី ${d.semester}`)}</Badge>
        <span>{L('Exam window:', 'ថ្ងៃប្រឡង៖')} <strong>{formatDate(d.exam_window.start)} → {formatDate(d.exam_window.end)}</strong></span>
        <span>{L('After 5 months:', 'បន្ទាប់ពី ៥ ខែ៖')} {d.months_covered.map((m) => pick(m, 'kh', 'en')).join(', ')}</span>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard icon={<User className="w-6 h-6" />} label={t('students')} value={num(d.summary.students_count)} tone="primary" />
        <StatCard icon={<GraduationCap className="w-6 h-6" />} label={L('Exam Average', 'មធ្យមភាគប្រឡង')} value={d.summary.exam_average === null ? '-' : num(d.summary.exam_average)} tone="accent" />
        <StatCard icon={<Trophy className="w-6 h-6" />} label={L('Semester Average', 'មធ្យមភាគឆមាស')} value={d.summary.semester_average === null ? '-' : num(d.summary.semester_average)} tone="success" />
        <StatCard icon={<ClipboardCheck className="w-6 h-6" />} label={t('passRate')} value={d.summary.pass_rate === null ? '-' : `${num(d.summary.pass_rate)}%`} tone="warning" />
      </div>
      <Table title={L('Class results', 'លទ្ធផលតាមថ្នាក់')} columns={classStatCols} rows={d.classes} exportName={`semester-${d.semester}-classes.csv`} />
      <Table
        title={L('Student results', 'លទ្ធផលសិស្ស')}
        exportName={`semester-${d.semester}-students.csv`}
        columns={[
          studentCol(), { key: 'class_name', label: L('Class', 'ថ្នាក់'), render: (r) => <Badge>{r.class_name}</Badge>, text: (r) => r.class_name },
          { key: 'exam_total', label: L('Exam Total', 'ពិន្ទុប្រឡងសរុប'), center: true, render: (r) => num(r.exam_total), text: (r) => r.exam_total },
          avgCol('exam_average', L('Exam Avg', 'មធ្យមប្រឡង')), avgCol('semester_average', L('Semester Avg', 'មធ្យមឆមាស')),
          rankCol('class_rank', L('Class Rank', 'ចំណាត់ថ្នាក់')), mentionCol,
          { key: 'passed', label: L('Result', 'លទ្ធផល'), center: true, render: (r) => <Badge tone={r.passed ? 'success' : 'danger'}>{r.passed ? t('passed') : t('failed')}</Badge>, text: (r) => (r.passed ? 'Pass' : 'Fail') },
        ]}
        rows={d.students}
      />
    </div>
  );

  const renderRanking = (d) => (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard icon={<School className="w-6 h-6" />} label={L('Class', 'ថ្នាក់')} value={d.class_info.class_name} subtext={pick(d.class_info, 'dept_kh', 'dept_en')} tone="primary" />
        <StatCard icon={<User className="w-6 h-6" />} label={t('students')} value={num(d.class_info.students)} tone="accent" />
        <StatCard icon={<Trophy className="w-6 h-6" />} label={t('average')} value={d.class_info.average === null ? '-' : num(d.class_info.average)} tone="success" />
        <StatCard icon={<ClipboardCheck className="w-6 h-6" />} label={t('passRate')} value={d.class_info.pass_rate === null ? '-' : `${num(d.class_info.pass_rate)}%`} tone="warning" />
      </div>
      <Table
        title={`${L('Class Ranking', 'ចំណាត់ថ្នាក់')} - ${d.class_info.class_name} - ${periodTitle(d)}`}
        exportName={`ranking-${d.class_info.class_name}.csv`}
        columns={[rankCol(), studentCol(), ...subjectMatrixCols(d.subjects),
          { key: 'total', label: t('total'), center: true, render: (r) => num(r.total), text: (r) => r.total },
          avgCol(), mentionCol]}
        rows={d.rankings}
      />
    </div>
  );

  const renderSubjects = (d) => (
    <div className="space-y-4">
      <Table title={`${L('Subject performance (all classes in filter)', 'លទ្ធផលតាមមុខវិជ្ជា')} - ${periodTitle(d)}`} columns={subjectStatCols} rows={d.by_subject} exportName="subject-performance.csv" />
      <Table
        title={L('By class and subject teacher', 'តាមថ្នាក់ និងគ្រូបង្រៀន')}
        exportName="subject-performance-by-class.csv"
        columns={[
          { key: 'class_name', label: L('Class', 'ថ្នាក់'), render: (r) => <Badge tone="primary">{r.class_name}</Badge>, text: (r) => r.class_name },
          ...subjectStatCols.slice(0, 1),
          { key: 'teacher', label: L('Subject Teacher', 'គ្រូបង្រៀន'), render: (r) => pick(r, 'teacher_kh', 'teacher_en'), text: (r) => r.teacher_en },
          ...subjectStatCols.slice(1),
        ]}
        rows={d.by_class_subject}
      />
    </div>
  );

  const renderAttendance = (d) => (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatCard icon={<ClipboardCheck className="w-6 h-6" />} label={t('present')} value={num(d.summary.present)} tone="success" />
        <StatCard icon={<ClipboardCheck className="w-6 h-6" />} label={t('absent')} value={num(d.summary.absent)} tone="danger" />
        <StatCard icon={<ClipboardCheck className="w-6 h-6" />} label={t('late')} value={num(d.summary.late)} tone="warning" />
        <StatCard icon={<ClipboardCheck className="w-6 h-6" />} label={t('permission')} value={num(d.summary.permission)} tone="primary" />
        <StatCard icon={<Trophy className="w-6 h-6" />} label={L('Attendance Rate', 'អត្រាវត្តមាន')} value={`${num(d.summary.attendance_rate)}%`} tone="accent" />
      </div>
      <Table
        title={L('Attendance by class', 'វត្តមានតាមថ្នាក់')}
        exportName="attendance-by-class.csv"
        columns={[
          { key: 'class_name', label: L('Class', 'ថ្នាក់'), render: (r) => <Badge tone="primary">{r.class_name}</Badge>, text: (r) => r.class_name },
          { key: 'present', label: t('present'), center: true, render: (r) => num(r.present) },
          { key: 'absent', label: t('absent'), center: true, render: (r) => <Badge tone={r.absent > 0 ? 'danger' : 'slate'}>{num(r.absent)}</Badge>, text: (r) => r.absent },
          { key: 'late', label: t('late'), center: true, render: (r) => num(r.late) },
          { key: 'permission', label: t('permission'), center: true, render: (r) => num(r.permission) },
          { key: 'attendance_rate', label: L('Rate', 'អត្រា'), center: true, render: (r) => `${num(r.attendance_rate)}%`, text: (r) => r.attendance_rate },
        ]}
        rows={d.by_class}
      />
      <Table
        title={L('Student absence summary (most absences first)', 'សង្ខេបអវត្តមានសិស្ស')}
        exportName="attendance-students.csv"
        columns={[
          studentCol(), { key: 'class_name', label: L('Class', 'ថ្នាក់'), render: (r) => <Badge>{r.class_name}</Badge>, text: (r) => r.class_name },
          { key: 'present', label: t('present'), center: true, render: (r) => num(r.present) },
          { key: 'absent', label: t('absent'), center: true, render: (r) => <Badge tone={r.absent >= 2 ? 'danger' : r.absent > 0 ? 'warning' : 'slate'}>{num(r.absent)}</Badge>, text: (r) => r.absent },
          { key: 'late', label: t('late'), center: true, render: (r) => num(r.late) },
          { key: 'permission', label: t('permission'), center: true, render: (r) => num(r.permission) },
        ]}
        rows={d.students}
      />
    </div>
  );

  const renderHomeroom = (d) => (
    <div className="space-y-4">
      <div className="card p-4 flex flex-wrap items-center gap-3">
        <School className="w-6 h-6 text-[#1E3A8A]" />
        <div>
          <p className="font-extrabold text-lg">{d.class_info.class_name} • {pick(d.class_info, 'dept_kh', 'dept_en')}</p>
          <p className="text-sm text-slate-500">{t('role_homeroom_teacher')}: <strong>{pick(d.class_info, 'homeroom_kh', 'homeroom_en') || '-'}</strong> • {periodTitle(d)}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard icon={<User className="w-6 h-6" />} label={t('students')} value={num(d.class_info.students)} tone="primary" />
        <StatCard icon={<Trophy className="w-6 h-6" />} label={L('Class Average', 'មធ្យមថ្នាក់')} value={d.class_info.average === null ? '-' : num(d.class_info.average)} tone="success" />
        <StatCard icon={<ClipboardCheck className="w-6 h-6" />} label={t('passRate')} value={d.class_info.pass_rate === null ? '-' : `${num(d.class_info.pass_rate)}%`} tone="warning" />
        <StatCard icon={<Trophy className="w-6 h-6" />} label={L('Top Student', 'ពូកែបំផុត')} value={d.class_info.top ? pick(d.class_info.top, 'name_kh', 'name_en') : '-'} subtext={d.class_info.top ? num(d.class_info.top.average) : ''} tone="accent" />
      </div>
      <Table
        title={L('Subject score collection (who has entered scores)', 'ការប្រមូលពិន្ទុតាមមុខវិជ្ជា')}
        columns={[
          { key: 'subject', label: L('Subject', 'មុខវិជ្ជា'), render: (r) => <strong>{pick(r, 'name_kh', 'name_en')}</strong>, text: (r) => r.name_en },
          { key: 'teacher', label: L('Subject Teacher', 'គ្រូបង្រៀន'), render: (r) => pick(r, 'teacher_kh', 'teacher_en'), text: (r) => r.teacher_en },
          { key: 'entered', label: L('Scores entered', 'ពិន្ទុបានបញ្ចូល'), center: true, render: (r) => `${num(r.entered)} / ${num(r.total)}`, text: (r) => `${r.entered}/${r.total}` },
          { key: 'complete', label: L('Status', 'ស្ថានភាព'), center: true, render: (r) => <Badge tone={r.complete ? 'success' : 'warning'}>{r.complete ? L('Complete', 'គ្រប់គ្រាន់') : L('Pending', 'មិនទាន់គ្រប់')}</Badge>, text: (r) => (r.complete ? 'Complete' : 'Pending') },
        ]}
        rows={d.subject_progress}
      />
      <Table
        title={L('All subject scores, ranking and attendance', 'ពិន្ទុគ្រប់មុខវិជ្ជា ចំណាត់ថ្នាក់ និងវត្តមាន')}
        exportName={`homeroom-${d.class_info.class_name}.csv`}
        columns={[
          rankCol(), studentCol(), ...subjectMatrixCols(d.subjects),
          { key: 'total', label: t('total'), center: true, render: (r) => num(r.total), text: (r) => r.total },
          avgCol(), mentionCol,
          { key: 'abs', label: t('absent'), center: true, render: (r) => <Badge tone={r.attendance.absent >= 2 ? 'danger' : 'slate'}>{num(r.attendance.absent)}</Badge>, text: (r) => r.attendance.absent },
          { key: 'late', label: t('late'), center: true, render: (r) => num(r.attendance.late), text: (r) => r.attendance.late },
        ]}
        rows={d.students}
      />
    </div>
  );

  const renderDepartments = (d) => (
    <div className="space-y-6">
      {d.departments.map((dep) => (
        <div key={dep.dept_code} className="space-y-3">
          <div className="card p-4 flex flex-wrap items-center gap-4 bg-blue-50/60 dark:bg-blue-950/30">
            <Building2 className="w-7 h-7 text-[#1E3A8A]" />
            <div className="flex-1 min-w-[200px]">
              <h2 className="text-xl font-extrabold">{pick(dep, 'name_kh', 'name_en')}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">{pick(dep, 'description_kh', 'description_en')} • {t('role_department_head')}: <strong>{pick(dep, 'head_kh', 'head_en')}</strong></p>
            </div>
            <Badge tone="primary">{num(dep.class_count)} {L('classes', 'ថ្នាក់')}</Badge>
            <Badge tone="accent">{num(dep.student_count)} {t('students')}</Badge>
            <Badge>{num(dep.teacher_count)} {t('teachersWord')}</Badge>
            <Badge tone="success">{t('average')}: {dep.average === null ? '-' : num(dep.average)}</Badge>
            <Badge tone="warning">{t('passRate')}: {dep.pass_rate === null ? '-' : `${num(dep.pass_rate)}%`}</Badge>
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <Table title={L('Classes', 'ថ្នាក់')} columns={classStatCols.filter((c) => !['dept', 'top'].includes(c.key))} rows={dep.classes} exportName={`department-${dep.dept_code}-classes.csv`} />
            <Table title={L('Subjects', 'មុខវិជ្ជា')} columns={subjectStatCols} rows={dep.subjects} exportName={`department-${dep.dept_code}-subjects.csv`} />
          </div>
          <Table
            title={L('Top students of the department', 'សិស្សពូកែក្នុងផ្នែក')}
            columns={[
              { key: 'n', label: '#', center: true, render: (_, i) => num(i + 1) },
              studentCol(), { key: 'class_name', label: L('Class', 'ថ្នាក់'), render: (r) => <Badge>{r.class_name}</Badge> },
              avgCol(), mentionCol,
            ]}
            rows={dep.top_students}
          />
        </div>
      ))}
    </div>
  );

  const renderSchool = (d) => (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatCard icon={<School className="w-6 h-6" />} label={L('Classes', 'ថ្នាក់')} value={num(d.summary.total_classes)} tone="primary" />
        <StatCard icon={<User className="w-6 h-6" />} label={t('students')} value={num(d.summary.total_students)} tone="accent" />
        <StatCard icon={<Trophy className="w-6 h-6" />} label={L('School Average', 'មធ្យមភាគសាលា')} value={d.summary.school_average === null ? '-' : num(d.summary.school_average)} tone="success" />
        <StatCard icon={<ClipboardCheck className="w-6 h-6" />} label={t('passRate')} value={d.summary.pass_rate === null ? '-' : `${num(d.summary.pass_rate)}%`} subtext={`${num(d.summary.pass_count)} / ${num(d.summary.total_students)}`} tone="warning" />
        <StatCard icon={<Trophy className="w-6 h-6" />} label={L('Overall Grade', 'និទ្ទេសរួម')} value={d.summary.mention ? d.summary.mention.grade : '-'} subtext={d.summary.mention ? pick(d.summary.mention, 'kh', 'en') : ''} tone="primary" />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Table
          title={L('By grade level (7-12)', 'តាមកម្រិតថ្នាក់ (៧-១២)')}
          columns={[
            { key: 'grade_level', label: t('gradeWord'), render: (r) => <strong>{t('gradeWord')} {num(r.grade_level)}</strong>, text: (r) => r.grade_level },
            { key: 'class_count', label: L('Classes', 'ថ្នាក់'), center: true, render: (r) => num(r.class_count) },
            { key: 'students', label: t('students'), center: true, render: (r) => num(r.students) },
            avgCol(), { key: 'pass_rate', label: t('passRate'), center: true, render: (r) => (r.pass_rate === null ? '-' : `${num(r.pass_rate)}%`) },
          ]}
          rows={d.by_grade}
        />
        <Table
          title={L('By department', 'តាមផ្នែកសិក្សា')}
          columns={[
            { key: 'dept', label: t('department'), render: (r) => <strong>{pick(r, 'dept_kh', 'dept_en')}</strong>, text: (r) => r.dept_en },
            { key: 'class_count', label: L('Classes', 'ថ្នាក់'), center: true, render: (r) => num(r.class_count) },
            { key: 'students', label: t('students'), center: true, render: (r) => num(r.students) },
            avgCol(), { key: 'pass_rate', label: t('passRate'), center: true, render: (r) => (r.pass_rate === null ? '-' : `${num(r.pass_rate)}%`) },
          ]}
          rows={d.by_department}
        />
      </div>
      <Table title={`${L('All classes ranked by average', 'ថ្នាក់ទាំងអស់តាមមធ្យមភាគ')} - ${periodTitle(d)}`} columns={classStatCols} rows={d.classes} exportName="school-classes.csv" />
      <Table
        title={L('Top 15 students of the school', 'សិស្សពូកែ ១៥ នាក់ទូទាំងសាលា')}
        exportName="school-top-students.csv"
        columns={[
          { key: 'n', label: '#', center: true, render: (_, i) => num(i + 1) },
          studentCol(), { key: 'class_name', label: L('Class', 'ថ្នាក់'), render: (r) => <Badge>{r.class_name}</Badge>, text: (r) => r.class_name },
          { key: 'dept', label: t('department'), render: (r) => pick(r, 'dept_kh', 'dept_en') },
          avgCol(), mentionCol,
        ]}
        rows={d.top_students}
      />
    </div>
  );

  // ----------------------------------------------------------------- Individual student report (A4 landscape)
  const renderStudent = (d) => {
    const months = d.calendar.months;
    const s = d.student;
    const colSum = (getter) => {
      const vals = d.subjects.map(getter).filter((v) => v !== null && v !== undefined);
      return { total: vals.reduce((a, b) => a + b, 0), count: vals.length };
    };
    const cols = [
      ...months.slice(0, 5).map((m) => ({ k: `m${m.index}`, label: pick(m, 'kh', 'en'), get: (x) => x.months[m.index], sem: m.index === 1 ? 'november' : null })),
      { k: 'e1', label: L('Exam S1', 'ប្រឡង១'), get: (x) => x.exam1, strong: true },
      { k: 's1', label: L('Sem 1', 'ឆមាស១'), get: (x) => x.semester1, strong: true, sem: 'semester1' },
      ...months.slice(5).map((m) => ({ k: `m${m.index}`, label: pick(m, 'kh', 'en'), get: (x) => x.months[m.index] })),
      { k: 'e2', label: L('Exam S2', 'ប្រឡង២'), get: (x) => x.exam2, strong: true },
      { k: 's2', label: L('Sem 2', 'ឆមាស២'), get: (x) => x.semester2, strong: true, sem: 'semester2' },
      { k: 'y', label: L('Year', 'ឆ្នាំ'), get: (x) => x.yearly_avg, strong: true, sem: 'yearly' },
    ];
    return (
      <div className="card a4-report p-5 sm:p-8 bg-white text-slate-900 space-y-5">
        <div className="text-center space-y-1 border-b-2 border-[#1E3A8A] pb-3">
          <p className="font-bold">ព្រះរាជាណាចក្រកម្ពុជា • Kingdom of Cambodia</p>
          <p className="text-sm font-semibold">ជាតិ សាសនា ព្រះមហាក្សត្រ</p>
          <div className="flex items-center justify-center gap-3 pt-1">
            <img src="/images/school-logo.webp" alt="Logo" className="w-12 h-12 rounded-full object-contain" />
            <div className="text-left">
              <h2 className="text-lg font-extrabold text-[#1E3A8A]">វិទ្យាល័យ សាលាឆ្លាត (Sala Smart High School)</h2>
              <p className="text-sm font-semibold text-slate-600">
                ព្រឹត្តិបត្រពិន្ទុបុគ្គល / Individual Academic Report • {d.academic_year}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-sm bg-slate-50 p-3 rounded-xl border border-slate-200">
          <div><span className="text-slate-500">ឈ្មោះ៖</span><br /><strong>{s.name_kh}</strong></div>
          <div><span className="text-slate-500">English:</span><br /><strong>{s.name_en}</strong></div>
          <div><span className="text-slate-500">អត្តលេខ / ID:</span><br /><strong>{s.student_code}</strong></div>
          <div><span className="text-slate-500">ថ្នាក់ / Class:</span><br /><strong>{s.class_name}</strong></div>
          <div><span className="text-slate-500">ផ្នែក / Dept:</span><br /><strong>{s.track_name_kh}</strong></div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-slate-400 text-xs">
            <thead>
              <tr className="bg-blue-50 text-[#1E3A8A]">
                <th className="border border-slate-400 p-1.5 text-left">មុខវិជ្ជា / Subject</th>
                {cols.map((c) => <th key={c.k} className="border border-slate-400 p-1.5 text-center whitespace-nowrap">{c.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {d.subjects.map((sub) => (
                <tr key={sub.subject_id}>
                  <td className="border border-slate-300 p-1.5 font-semibold whitespace-nowrap">{sub.name_kh} <span className="text-slate-500 font-normal">({sub.name_en})</span></td>
                  {cols.map((c) => {
                    const v = c.get(sub);
                    return <td key={c.k} className={`border border-slate-300 p-1.5 text-center ${c.strong ? 'font-bold bg-slate-50' : ''}`}>{v === null || v === undefined ? '-' : num(v)}</td>;
                  })}
                </tr>
              ))}
              <tr className="bg-slate-100 font-bold">
                <td className="border border-slate-400 p-1.5">ពិន្ទុសរុប / Total</td>
                {cols.map((c) => { const x = colSum(c.get); return <td key={c.k} className="border border-slate-400 p-1.5 text-center">{x.count ? num(Math.round(x.total * 10) / 10) : '-'}</td>; })}
              </tr>
              <tr className="bg-slate-100 font-bold">
                <td className="border border-slate-400 p-1.5">មធ្យមភាគ / Average</td>
                {cols.map((c) => { const x = colSum(c.get); return <td key={c.k} className="border border-slate-400 p-1.5 text-center text-[#1E3A8A]">{x.count ? num(Math.round((x.total / x.count) * 100) / 100) : '-'}</td>; })}
              </tr>
              <tr className="bg-amber-50 font-bold">
                <td className="border border-slate-400 p-1.5">ចំណាត់ថ្នាក់ / Rank</td>
                {cols.map((c) => {
                  const p = c.sem ? d.periods[c.sem] : null;
                  return <td key={c.k} className="border border-slate-400 p-1.5 text-center text-[#D97706]">{p?.rank ? `${num(p.rank)}/${num(d.summary.class_size)}` : '-'}</td>;
                })}
              </tr>
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          <div className="p-2.5 rounded-xl border border-slate-300"><div className="text-xs text-slate-500">ពិន្ទុសរុប / Total</div><div className="text-lg font-extrabold">{num(d.summary.total_score)}</div></div>
          <div className="p-2.5 rounded-xl border border-slate-300"><div className="text-xs text-slate-500">មធ្យមភាគ / Average</div><div className="text-lg font-extrabold text-[#1E3A8A]">{num(d.summary.average_pct)}</div></div>
          <div className="p-2.5 rounded-xl border border-slate-300"><div className="text-xs text-slate-500">ចំណាត់ថ្នាក់ / Rank</div><div className="text-lg font-extrabold text-[#D97706]">{num(d.summary.rank)} / {num(d.summary.class_size)}</div></div>
          <div className="p-2.5 rounded-xl border border-slate-300"><div className="text-xs text-slate-500">និទ្ទេស / Grade</div><div className="text-lg font-extrabold text-[#16A34A]">{d.summary.mention.grade} ({d.summary.mention.kh})</div></div>
        </div>

        <div className="text-sm flex flex-wrap gap-6 bg-slate-50 p-3 rounded-xl border border-slate-200">
          <strong>វត្តមាន / Attendance:</strong>
          <span>មានវត្តមាន: {num(d.attendance.present)}</span>
          <span>អវត្តមាន: {num(d.attendance.absent)}</span>
          <span>មកយឺត: {num(d.attendance.late)}</span>
          <span>សុំច្បាប់: {num(d.attendance.permission)}</span>
        </div>

        <div className="grid grid-cols-3 gap-4 pt-4 text-center text-sm">
          <div className="space-y-10"><p className="font-bold">មាតាបិតា / អាណាព្យាបាល<br /><span className="font-normal text-xs">Parent Signature</span></p><p className="border-t border-slate-400 pt-1 mx-4">{s.parent_name || '..................'}</p></div>
          <div className="space-y-10"><p className="font-bold">គ្រូបន្ទុកថ្នាក់<br /><span className="font-normal text-xs">Homeroom Teacher</span></p><p className="border-t border-slate-400 pt-1 mx-4">{s.homeroom_kh || '..................'}</p></div>
          <div className="space-y-10"><p className="font-bold">នាយកវិទ្យាល័យ<br /><span className="font-normal text-xs">School Principal</span></p><p className="border-t border-slate-400 pt-1 mx-4">នាយក សុខ វណ្ណា</p></div>
        </div>
        <p className="text-right text-xs text-slate-500">{formatDate(new Date(), true)}</p>
      </div>
    );
  };

  const renderBody = () => {
    if (loading) return <PageSkeleton />;
    if (!data) return <EmptyState icon={<FileText className="w-8 h-8" />} title={t('noData')} />;
    switch (type) {
      case 'student': return renderStudent(data);
      case 'monthly': return renderMonthly(data);
      case 'sem1':
      case 'sem2': return renderSemester(data);
      case 'ranking': return renderRanking(data);
      case 'subjects': return renderSubjects(data);
      case 'attendance': return renderAttendance(data);
      case 'homeroom': return renderHomeroom(data);
      case 'departments': return renderDepartments(data);
      case 'school': return renderSchool(data);
      default: return null;
    }
  };

  const current = REPORTS.find((r) => r.id === type);

  return (
    <div className="space-y-5">
      <div className="no-print flex items-center gap-2">
        <FileText className="w-7 h-7 text-[#1E3A8A]" />
        <h1 className="text-2xl font-extrabold">{t('navReports')}</h1>
        {meta && <Badge tone="accent">{meta.academic_year}</Badge>}
      </div>

      {!isStudent && (
        <div className="flex flex-wrap gap-2 no-print">
          {visibleReports.map((r) => {
            const Icon = r.icon;
            return (
              <button key={r.id} onClick={() => changeType(r.id)} className={type === r.id ? 'btn-primary' : 'btn-secondary'}>
                <Icon className="w-4 h-4" />
                <span>{L(r.en, r.kh)}</span>
              </button>
            );
          })}
        </div>
      )}

      {filterBar()}

      {/* Print header (visible only on paper) */}
      <div className="print-only text-center">
        <p className="font-extrabold text-lg">វិទ្យាល័យ សាលាឆ្លាត • Sala Smart High School</p>
        <p className="font-semibold">{current ? `${current.kh} / ${current.en}` : ''}</p>
      </div>

      {renderBody()}
    </div>
  );
}
