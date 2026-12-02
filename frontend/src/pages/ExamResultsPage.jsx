import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BarChart3, Award, Eye, CheckCircle2, XCircle, X, ShieldAlert } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { PageSkeleton, Badge, EmptyState, useToast } from '../components/UI';
import { ScoreCircle, SimpleBarChart, SimpleLineChart } from '../components/Charts';
import { isStaff as checkStaff } from '../utils/roles';

export default function ExamResultsPage() {
  const { user } = useAuth();
  const { lang, t, pick, num, formatDate } = useI18n();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const isStaff = checkStaff(user);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState(isStaff ? 'rankings' : 'subject'); // subject | track | history | rankings
  const [reviewData, setReviewData] = useState(null);

  useEffect(() => {
    api.get('/exams/results/summary')
      .then((res) => {
        setData(res);
        const autoReviewId = searchParams.get('attempt_id');
        if (autoReviewId) {
          openReview(autoReviewId);
        }
      })
      .catch((err) => showToast(err.message, 'error'))
      .finally(() => setLoading(false));
  }, []);

  const openReview = async (attemptId) => {
    try {
      const res = await api.get(`/exams/attempts/${attemptId}/review`);
      setReviewData(res);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (loading) return <PageSkeleton />;
  if (!data || !data.attempts?.length) {
    return <EmptyState icon={<BarChart3 className="w-8 h-8" />} title={t('noData')} />;
  }

  const latest = data.latest;
  const historyTrend = [...data.attempts]
    .reverse()
    .slice(-8)
    .map((a, i) => ({
      label: `#${i + 1}`,
      value: Math.round(a.percentage || 0),
    }));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold flex items-center gap-2">
        <BarChart3 className="w-7 h-7 text-[#1E3A8A]" />
        <span>{t('navResults')}</span>
      </h1>

      {/* Big Score Circle Hero Card */}
      {latest && (
        <div className="card p-6 flex flex-col sm:flex-row items-center gap-6">
          <ScoreCircle
            score={Math.round(latest.total_score || 0)}
            maxScore={Math.round(latest.max_score || 100)}
            passed={Boolean(latest.passed)}
          />
          <div className="flex-1 text-center sm:text-left space-y-2">
            <div className="flex flex-wrap justify-center sm:justify-start gap-2">
              <Badge tone={latest.passed ? 'success' : 'danger'}>
                {latest.passed ? t('passed') : t('failed')}
              </Badge>
              <Badge tone="primary">{pick(latest, 'subject_kh', 'subject_en')}</Badge>
              {latest.is_practice && <Badge tone="accent">{t('practiceMode')}</Badge>}
            </div>
            <h2 className="text-xl font-extrabold">{pick(latest, 'title_kh', 'title_en')}</h2>
            <p className="text-sm text-slate-500">
              {latest.student_kh} ({latest.student_en}) • {formatDate(latest.submitted_at)}
            </p>
            <div className="pt-1">
              <button onClick={() => openReview(latest.id)} className="btn-primary">
                <Eye className="w-5 h-5" />
                <span>{t('reviewAnswers')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tabs: By Subject | By Track | History | Class Rankings */}
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setTab('subject')} className={tab === 'subject' ? 'btn-primary' : 'btn-secondary'}>
          {t('bySubject')}
        </button>
        <button onClick={() => setTab('track')} className={tab === 'track' ? 'btn-primary' : 'btn-secondary'}>
          {t('byTrack')}
        </button>
        <button onClick={() => setTab('history')} className={tab === 'history' ? 'btn-primary' : 'btn-secondary'}>
          {t('history')}
        </button>
        {isStaff && (
          <button onClick={() => setTab('rankings')} className={tab === 'rankings' ? 'btn-primary' : 'btn-secondary'}>
            <Award className="w-4 h-4" />
            <span>{t('classRankings')}</span>
          </button>
        )}
      </div>

      {/* Tab Content */}
      {tab === 'subject' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="card p-5 space-y-3">
            <h3 className="font-bold text-lg">{t('bySubject')}</h3>
            <SimpleBarChart
              data={data.by_subject.map((s) => ({
                label: pick(s, 'name_kh', 'name_en'),
                value: s.avg_pct,
              }))}
            />
          </div>
          <div className="card p-5 space-y-3">
            <h3 className="font-bold text-lg">{lang === 'km' ? 'ក្រាហ្វិកវឌ្ឍនភាពពិន្ទុ' : 'Score Progress Trend'}</h3>
            <SimpleLineChart data={historyTrend} color="#1E3A8A" />
          </div>
        </div>
      )}

      {tab === 'track' && (
        <div className="card p-5 space-y-3">
          <h3 className="font-bold text-lg">{t('byTrack')}</h3>
          <SimpleBarChart
            data={data.by_track.map((tr) => ({
              label: pick(tr, 'name_kh', 'name_en'),
              value: tr.avg_pct,
              color: '#F59E0B',
            }))}
          />
        </div>
      )}

      {tab === 'history' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800 text-sm">
                <th className="p-3.5 font-bold">{t('navExams')}</th>
                <th className="p-3.5 font-bold">{t('navStudents')}</th>
                <th className="p-3.5 font-bold text-center">Score</th>
                <th className="p-3.5 font-bold text-center">Status</th>
                <th className="p-3.5 font-bold text-right">{t('reviewAnswers')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.attempts.map((a) => (
                <tr key={a.id}>
                  <td className="p-3.5">
                    <div className="font-bold">{pick(a, 'title_kh', 'title_en')}</div>
                    <div className="text-xs text-slate-500">{pick(a, 'subject_kh', 'subject_en')} • {formatDate(a.submitted_at)}</div>
                  </td>
                  <td className="p-3.5 text-sm">{a.student_kh} ({a.class_name})</td>
                  <td className="p-3.5 text-center font-extrabold">
                    {num(Math.round(a.total_score))}/{num(Math.round(a.max_score))} ({num(a.percentage)}%)
                  </td>
                  <td className="p-3.5 text-center">
                    <Badge tone={a.passed ? 'success' : 'danger'}>{a.passed ? t('passed') : t('failed')}</Badge>
                  </td>
                  <td className="p-3.5 text-right">
                    <button onClick={() => openReview(a.id)} className="btn-secondary min-h-[38px] px-3 py-1.5 text-xs">
                      <Eye className="w-4 h-4" />
                      <span>{t('reviewAnswers')}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'rankings' && isStaff && (
        <div className="card overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800 text-sm">
                <th className="p-3.5 font-bold">{t('rank')}</th>
                <th className="p-3.5 font-bold">{t('navStudents')}</th>
                <th className="p-3.5 font-bold">{t('classLabel')}</th>
                <th className="p-3.5 font-bold text-center">{t('average')}</th>
                <th className="p-3.5 font-bold text-center">Tab Switches</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.rankings.map((r) => (
                <tr key={r.student_id}>
                  <td className="p-3.5 font-extrabold text-[#1E3A8A]">#{num(r.rank)}</td>
                  <td className="p-3.5">
                    <div className="font-bold">{r.name_kh}</div>
                    <div className="text-xs text-slate-500">{r.name_en} • {r.student_code}</div>
                  </td>
                  <td className="p-3.5"><Badge>{r.class_name}</Badge></td>
                  <td className="p-3.5 text-center font-extrabold text-[#16A34A]">{num(r.avg_pct)}%</td>
                  <td className="p-3.5 text-center">
                    {r.tab_switches > 0 ? (
                      <Badge tone="danger"><ShieldAlert className="w-3.5 h-3.5" /> {num(r.tab_switches)}</Badge>
                    ) : (
                      <Badge tone="success">0</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Review Answers Modal */}
      {reviewData && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="card max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold">{t('reviewAnswers')}</h2>
                <p className="text-sm text-slate-500">
                  {pick(reviewData.attempt, 'title_kh', 'title_en')} • Score: {num(reviewData.attempt.total_score)}/{num(reviewData.attempt.max_score)}
                </p>
              </div>
              <button onClick={() => setReviewData(null)} className="p-2 rounded-xl hover:bg-slate-100">
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4">
              {reviewData.items.map((item, idx) => (
                <div key={item.question_id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">Q{num(idx + 1)}. {pick(item, 'prompt_kh', 'prompt_en')}</span>
                    {item.is_correct === true ? (
                      <Badge tone="success"><CheckCircle2 className="w-3.5 h-3.5" /> +{num(item.auto_points || item.manual_points || 0)}/{num(item.points)}</Badge>
                    ) : item.is_correct === false ? (
                      <Badge tone="danger"><XCircle className="w-3.5 h-3.5" /> 0/{num(item.points)}</Badge>
                    ) : (
                      <Badge tone="warning">Pending Teacher Grade</Badge>
                    )}
                  </div>
                  {item.options?.length > 0 && (
                    <div className="space-y-1 text-sm">
                      {item.options.map((o) => {
                        const chosen = Array.isArray(item.selected_option_ids) && item.selected_option_ids.includes(o.id);
                        return (
                          <div
                            key={o.id}
                            className={`px-3 py-1.5 rounded-lg ${
                              o.is_correct
                                ? 'bg-green-50 text-[#16A34A] font-bold border border-green-300'
                                : chosen
                                ? 'bg-red-50 text-[#DC2626] border border-red-300'
                                : 'bg-slate-50 dark:bg-slate-800'
                            }`}
                          >
                            {o.option_key}. {pick(o, 'text_kh', 'text_en')}
                            {chosen ? ' (Your Answer)' : ''}
                            {o.is_correct ? ' ✓' : ''}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {item.text_answer && (
                    <p className="text-sm bg-slate-50 dark:bg-slate-800 p-2.5 rounded-lg">
                      <strong>Your answer:</strong> {item.text_answer}
                    </p>
                  )}
                  {item.teacher_feedback && (
                    <p className="text-sm text-[#1E3A8A] font-semibold">
                      Teacher feedback: {item.teacher_feedback}
                    </p>
                  )}
                  {(item.explanation_kh || item.explanation_en) && (
                    <p className="text-xs text-slate-500">
                      💡 {pick(item, 'explanation_kh', 'explanation_en')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
