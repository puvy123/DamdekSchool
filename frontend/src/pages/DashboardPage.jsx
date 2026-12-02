import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users, CheckCircle2, XCircle, ClipboardList, Wallet, Clock, BookOpen, Megaphone, Award,
  AlertCircle, ArrowRight, Calendar, FileText, GraduationCap, Building2, School,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { PageSkeleton, StatCard, Badge } from '../components/UI';
import { SimpleBarChart, SimpleLineChart } from '../components/Charts';
import { roleBadges } from '../utils/roles';

export default function DashboardPage() {
  const { user } = useAuth();
  const { lang, t, pick, num, formatDate } = useI18n();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/dashboard/summary')
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) return <PageSkeleton />;

  const role = user?.role || 'student';
  const isManager = ['admin', 'academic_director', 'department_head'].includes(role);
  const isTeaching = ['teacher', 'department_head'].includes(role);
  const { stats, charts } = data;
  const profile = user?.profile;
  const novemberMonth = data.calendar?.months?.[0];
  const isNovemberNow = new Date().getMonth() === 10;

  const attendanceTrendData = (charts.attendance_trend || []).map((d) => ({
    label: String(d.date).slice(5),
    value: d.total > 0 ? Math.round(((d.present + d.late) / d.total) * 100) : 0,
  }));
  const subjectChartData = (charts.avg_by_subject || []).map((s) => ({
    label: pick(s, 'name_kh', 'name_en'), value: s.avg_pct || 0,
  }));
  const gradeChartData = (charts.avg_by_class || []).map((c) => ({
    label: `${t('gradeWord')} ${c.grade_level}`, value: c.avg_pct || 0, color: '#F59E0B',
  }));
  const deptChartData = (charts.avg_by_track || []).map((tr) => ({
    label: pick(tr, 'name_kh', 'name_en'), value: tr.avg_pct || 0, color: '#16A34A',
  }));

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] dark:text-white">
            {t('welcome')}, {pick(user, 'full_name_kh', 'full_name_en')}
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            {roleBadges(user, t).map((b) => <Badge key={b} tone="primary">{b}</Badge>)}
            <span className="text-slate-500 dark:text-slate-400 text-sm">{formatDate(new Date(), true)} • {data.academic_year}</span>
          </div>
        </div>
        {(role === 'admin' || isTeaching) && (
          <div className="flex flex-wrap gap-2">
            <button onClick={() => navigate('/attendance')} className="btn-primary">
              <CheckCircle2 className="w-5 h-5" />
              <span>{t('takeAttendance')}</span>
            </button>
            <button onClick={() => navigate('/grades')} className="btn-accent">
              <FileText className="w-5 h-5" />
              <span>{t('navGrades')}</span>
            </button>
          </div>
        )}
      </div>

      {/* November monthly report banner (shown to all staff; highlighted every November) */}
      {role !== 'student' && role !== 'parent' && (
        <div className={`card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${isNovemberNow ? 'border-2 border-[#F59E0B] bg-amber-50 dark:bg-amber-950/30' : ''}`}>
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-100 text-[#D97706] flex items-center justify-center shrink-0">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <p className="font-bold">
                {t('novemberReport')} {novemberMonth ? `(${num(novemberMonth.calendar_year)})` : ''}
                {isNovemberNow && <Badge tone="accent"> NEW</Badge>}
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {lang === 'km'
                  ? 'របាយការណ៍លទ្ធផលសិក្សាប្រចាំខែ ត្រូវបានបង្ហាញជារៀងរាល់ខែវិច្ឆិកា (ខែទី១ នៃឆ្នាំសិក្សា)។'
                  : 'The monthly academic performance report is displayed every November (Month 1 of the school year).'}
              </p>
            </div>
          </div>
          <button onClick={() => navigate('/reports?type=monthly&month=1')} className="btn-primary shrink-0">
            <span>{t('viewReport')}</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* ======================== STUDENT ======================== */}
      {role === 'student' && data.student && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <StatCard icon={<ClipboardList className="w-6 h-6" />} label={t('upcomingExams')} value={num(data.upcoming_exams.length)} tone="primary" onClick={() => navigate('/exams')} />
            <StatCard icon={<Award className="w-6 h-6" />} label={t('navResults')}
              value={data.student.recent_attempts[0] ? `${num(data.student.recent_attempts[0].percentage)}%` : '--'}
              subtext={t('bySubject')} tone="success" onClick={() => navigate('/results')} />
            <StatCard icon={<FileText className="w-6 h-6" />} label={t('navReports')}
              value={user.profile?.class_name || ''} subtext={t('reportCard')} tone="accent" onClick={() => navigate('/reports')} />
            <StatCard icon={<CheckCircle2 className="w-6 h-6" />} label={t('navAttendance')}
              value={`${num(data.student.attendance_summary.present)} ${t('present')}`}
              subtext={`${t('absent')}: ${num(data.student.attendance_summary.absent)} • ${t('late')}: ${num(data.student.attendance_summary.late)}`}
              tone={data.student.attendance_summary.absent > 0 ? 'warning' : 'success'} onClick={() => navigate('/reports')} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card p-5 space-y-3">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-[#1E3A8A]" />
                <span>{t('upcomingExams')}</span>
              </h2>
              {data.upcoming_exams.map((ex) => (
                <div key={ex.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold truncate">{pick(ex, 'title_kh', 'title_en')}</p>
                    <p className="text-sm text-slate-500">{pick(ex, 'subject_kh', 'subject_en')} • {num(ex.duration_minutes)} min</p>
                  </div>
                  <button onClick={() => navigate(`/exam/${ex.id}`)} className="btn-primary text-sm shrink-0">
                    {ex.exam_mode === 'practice' ? t('practiceMode') : t('startExam')}
                  </button>
                </div>
              ))}
            </div>

            <div className="card p-5 space-y-3">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Clock className="w-5 h-5 text-[#F59E0B]" />
                <span>{t('todayClasses')}</span>
              </h2>
              {data.student.today_timetable.map((slot) => (
                <div key={slot.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <p className="font-bold">{pick(slot, 'subject_kh', 'subject_en')}</p>
                    <p className="text-sm text-slate-500">{pick(slot, 'teacher_kh', 'teacher_en')}</p>
                  </div>
                  <Badge tone="primary">{slot.start_time} - {slot.end_time}</Badge>
                </div>
              ))}
            </div>
          </div>

          <div className="card p-5 space-y-3">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#16A34A]" />
              <span>{t('navGrades')} ({lang === 'km' ? 'ខែវិច្ឆិកា' : 'November'})</span>
            </h2>
            <SimpleBarChart
              data={data.student.latest_scores.map((sc) => ({
                label: pick(sc, 'subject_kh', 'subject_en'),
                value: Math.round((Number(sc.score) / Number(sc.max_score || 100)) * 100),
              }))}
            />
          </div>
        </div>
      )}

      {/* ======================== TEACHER / DEPT HEAD: roles + assignments ======================== */}
      {isTeaching && profile && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard icon={<School className="w-6 h-6" />} label={t('role_homeroom_teacher')}
              value={profile.is_homeroom ? profile.homeroom_classes.map((c) => c.name).join(', ') : '—'}
              subtext={profile.is_homeroom ? `${num(data.teacher?.homeroom_classes?.[0]?.student_count || 0)} ${t('students')}` : (lang === 'km' ? 'មិនមែនគ្រូបន្ទុកថ្នាក់' : 'Not a homeroom teacher')}
              tone="primary" onClick={() => navigate('/reports?type=homeroom')} />
            <StatCard icon={<BookOpen className="w-6 h-6" />} label={t('role_subject_teacher')}
              value={`${num(data.teacher?.assignments?.length || 0)} ${lang === 'km' ? 'ថ្នាក់-មុខវិជ្ជា' : 'class-subjects'}`}
              subtext={`${num(new Set((data.teacher?.assignments || []).map((a) => a.class_id)).size)} ${lang === 'km' ? 'ថ្នាក់' : 'classes'}`}
              tone="accent" onClick={() => navigate('/grades')} />
            <StatCard icon={<Building2 className="w-6 h-6" />} label={t('department')}
              value={pick(profile, 'dept_kh', 'dept_en')}
              subtext={role === 'department_head' ? t('role_department_head') : ''} tone="success" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card p-5 space-y-3">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Calendar className="w-5 h-5 text-[#1E3A8A]" />
                <span>{t('todayClasses')}</span>
              </h2>
              {!(data.teacher?.today_classes?.length) && <p className="text-sm text-slate-500 py-3">{t('noData')}</p>}
              {(data.teacher?.today_classes || []).map((cls) => (
                <div key={cls.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-base">{cls.class_name} • {pick(cls, 'subject_kh', 'subject_en')}</p>
                    <p className="text-sm text-slate-500">{cls.start_time} - {cls.end_time} • {cls.room}</p>
                  </div>
                  <button onClick={() => navigate(`/attendance?class_id=${cls.class_id}`)} className="btn-primary text-sm shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{t('takeAttendance')}</span>
                  </button>
                </div>
              ))}
            </div>

            <div className="card p-5 space-y-3">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-[#F59E0B]" />
                <span>{t('assignments')}</span>
              </h2>
              <div className="flex flex-wrap gap-2 max-h-52 overflow-y-auto">
                {(data.teacher?.assignments || []).map((a) => (
                  <button key={a.id} onClick={() => navigate(`/grades?class_id=${a.class_id}&subject_id=${a.subject_id}`)}
                    className="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-[#1E3A8A] dark:text-blue-200 text-sm font-semibold hover:bg-blue-100">
                    {a.class_name} • {pick(a, 'subject_kh', 'subject_en')}
                  </button>
                ))}
              </div>
              {(data.teacher?.pending_essays?.length > 0) && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                  <p className="font-bold text-sm flex items-center gap-2 text-[#EA580C]">
                    <AlertCircle className="w-4 h-4" />
                    {t('pendingEssays')} ({num(data.teacher.pending_essays.length)})
                  </p>
                  <button onClick={() => navigate('/exams?tab=grading')} className="btn-accent text-sm mt-2">{t('gradeNow')}</button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ======================== ADMIN / ACADEMIC DIRECTOR / DEPT HEAD ======================== */}
      {isManager && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard icon={<Users className="w-6 h-6" />} label={t('totalStudents')} value={num(stats.total_students)}
              subtext={`${num(stats.total_classes)} ${lang === 'km' ? 'ថ្នាក់' : 'classes'} • ${num(stats.total_teachers)} ${t('teachersWord')}`}
              tone="primary" onClick={() => navigate('/students')} />
            <StatCard icon={<CheckCircle2 className="w-6 h-6" />} label={t('attendanceRate')} value={`${num(stats.attendance_rate)}%`}
              subtext={`${t('present')}: ${num(stats.present_today)} • ${t('absent')}: ${num(stats.absent_today)}`}
              tone="success" onClick={() => navigate('/reports?type=attendance')} />
            <StatCard icon={<ClipboardList className="w-6 h-6" />} label={t('upcomingExams')} value={num(stats.upcoming_exams_count)}
              subtext={`${num(stats.total_subjects)} ${t('subjectsWord')}`} tone="accent" onClick={() => navigate('/exams')} />
            {role === 'admin' ? (
              <StatCard icon={<Wallet className="w-6 h-6" />} label={t('feesCollected')} value={`$${num(stats.fees_collected)}`}
                subtext={`/ $${num(stats.fees_billed)} (${num(stats.fees_paid_count)} paid)`} tone="warning" onClick={() => navigate('/fees')} />
            ) : (
              <StatCard icon={<FileText className="w-6 h-6" />} label={t('navReports')} value="10" subtext={lang === 'km' ? 'ប្រភេទរបាយការណ៍' : 'report types'}
                tone="warning" onClick={() => navigate('/reports')} />
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card p-5 space-y-3">
              <h2 className="text-lg font-bold">{t('attendanceTrend')}</h2>
              <SimpleLineChart data={attendanceTrendData} color="#16A34A" />
            </div>
            <div className="card p-5 space-y-3">
              <h2 className="text-lg font-bold">{t('avgBySubject')} ({lang === 'km' ? 'ខែវិច្ឆិកា' : 'Nov'})</h2>
              <SimpleBarChart data={subjectChartData} color="#1E3A8A" />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card p-5 space-y-3">
              <h2 className="text-lg font-bold">{lang === 'km' ? 'មធ្យមភាគតាមកម្រិតថ្នាក់' : 'Average Score by Grade'}</h2>
              <SimpleBarChart data={gradeChartData} color="#F59E0B" />
            </div>
            <div className="card p-5 space-y-3">
              <h2 className="text-lg font-bold">{lang === 'km' ? 'មធ្យមភាគតាមផ្នែកសិក្សា' : 'Average Score by Department'}</h2>
              <SimpleBarChart data={deptChartData} color="#16A34A" />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card p-5 space-y-3">
              <h2 className="text-lg font-bold flex items-center gap-2 text-[#16A34A]">
                <Award className="w-5 h-5" />
                <span>{t('topPerformers')}</span>
              </h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.top_performers.map((st, idx) => (
                  <div key={st.id} className="py-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="w-7 h-7 rounded-full bg-green-100 text-[#16A34A] font-bold text-sm flex items-center justify-center">{num(idx + 1)}</span>
                      <div>
                        <p className="font-bold">{pick(st, 'name_kh', 'name_en')}</p>
                        <p className="text-xs text-slate-500">{st.student_code} • {st.class_name}</p>
                      </div>
                    </div>
                    <Badge tone="success">{num(st.avg_pct)}%</Badge>
                  </div>
                ))}
              </div>
            </div>

            <div className="card p-5 space-y-3">
              <h2 className="text-lg font-bold flex items-center gap-2 text-[#EA580C]">
                <AlertCircle className="w-5 h-5" />
                <span>{t('lowPerformers')}</span>
              </h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.low_performers.map((st) => (
                  <div key={st.id} className="py-2.5 flex items-center justify-between">
                    <div>
                      <p className="font-bold">{pick(st, 'name_kh', 'name_en')}</p>
                      <p className="text-xs text-slate-500">{st.student_code} • {st.class_name}</p>
                    </div>
                    <Badge tone="warning">{num(st.avg_pct)}%</Badge>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================== PARENT ======================== */}
      {role === 'parent' && (
        <div className="card p-6 bg-gradient-to-r from-[#1E3A8A] to-blue-800 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold">{t('navPortal')}</h2>
            <p className="text-blue-100 mt-1">
              {lang === 'km'
                ? 'តាមដានពិន្ទុ វត្តមាន លទ្ធផលប្រឡង កាលវិភាគ និងផ្ញើសារទៅគ្រូបង្រៀនរបស់កូនអ្នក។'
                : "View your children's grades, attendance, exam results, timetable, and message teachers."}
            </p>
          </div>
          <button onClick={() => navigate('/portal')} className="btn-accent shrink-0">
            <span>{t('navPortal')}</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Announcements */}
      <div className="card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-[#F59E0B]" />
            <span>{t('navNews')}</span>
          </h2>
          <button onClick={() => navigate('/announcements')} className="text-sm font-semibold text-[#1E3A8A]">
            {lang === 'km' ? 'មើលទាំងអស់' : 'View all'} →
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(data.announcements || []).slice(0, 4).map((a) => (
            <div key={a.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <Badge tone={a.category === 'holiday' ? 'accent' : a.category === 'exam' ? 'danger' : 'primary'}>{a.category}</Badge>
                {a.event_date && <span className="text-xs text-slate-500">{formatDate(a.event_date)}</span>}
              </div>
              <h3 className="font-bold text-base">{pick(a, 'title_kh', 'title_en')}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2">{pick(a, 'content_kh', 'content_en')}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
