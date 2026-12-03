import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import {
  Clock, Flag, CheckCircle2, ArrowLeft, ArrowRight, AlertTriangle, ShieldAlert, Send,
} from 'lucide-react';
import { api } from '../api/client';
import { useI18n } from '../i18n';
import { ConfirmModal, PageSkeleton, Badge, useToast } from '../components/UI';

export default function StudentExamPage() {
  const { examId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { lang, t, pick, num } = useI18n();
  const { showToast } = useToast();

  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState({}); // { [question_id]: { selected_option_ids: [], text_answer: '', is_flagged: false } }
  const [remainingSec, setRemainingSec] = useState(0);
  const [saveState, setSaveState] = useState('saved'); // 'saved' | 'saving' | 'offline'
  const [tabSwitches, setTabSwitches] = useState(0);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const submittedRef = useRef(false);

  const draftKey = `salasmart_exam_draft_${examId}`;

  // Start or resume attempt
  useEffect(() => {
    const code = searchParams.get('code') || '';
    api.post(`/exams/${examId}/start`, { access_code: code })
      .then((data) => {
        setSession(data);
        setRemainingSec(data.remaining_seconds);
        setTabSwitches(data.attempt.tab_switches || 0);

        const initial = {};
        (data.saved_answers || []).forEach((a) => {
          initial[a.question_id] = {
            selected_option_ids: Array.isArray(a.selected_option_ids) ? a.selected_option_ids : [],
            text_answer: a.text_answer || '',
            is_flagged: Boolean(a.is_flagged),
          };
        });
        // Merge any local offline draft
        try {
          const localDraft = JSON.parse(localStorage.getItem(draftKey) || 'null');
          if (localDraft && localDraft.attemptId === data.attempt.id) {
            Object.assign(initial, localDraft.answers);
          }
        } catch {}
        setAnswers(initial);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [examId]);

  const buildAnswerList = useCallback(() => {
    return Object.entries(answersRef.current).map(([qId, a]) => ({
      question_id: Number(qId),
      selected_option_ids: a.selected_option_ids || [],
      text_answer: a.text_answer || '',
      is_flagged: Boolean(a.is_flagged),
    }));
  }, []);

  // Auto-save every 10 seconds
  const persistAnswers = useCallback(async () => {
    if (!session || submittedRef.current) return;
    const list = buildAnswerList();
    localStorage.setItem(draftKey, JSON.stringify({ attemptId: session.attempt.id, answers: answersRef.current }));
    if (!list.length) return;

    setSaveState('saving');
    try {
      await api.post(`/exams/attempts/${session.attempt.id}/answer`, { answers: list }, { silent: true });
      setSaveState('saved');
    } catch {
      setSaveState('offline');
    }
  }, [session, buildAnswerList, draftKey]);

  useEffect(() => {
    if (!session) return;
    const interval = setInterval(persistAnswers, 10000);
    return () => clearInterval(interval);
  }, [session, persistAnswers]);

  // Submit handler (manual or auto-submit when timer ends)
  const submitExam = useCallback(async (isAuto = false) => {
    if (!session || submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    setConfirmSubmit(false);
    try {
      const res = await api.post(`/exams/attempts/${session.attempt.id}/submit`, {
        answers: buildAnswerList(),
      });
      localStorage.removeItem(draftKey);
      showToast(
        isAuto
          ? (lang === 'km' ? 'អស់ម៉ោង! ប្រព័ន្ធបានបញ្ជូនវិញ្ញាសាដោយស្វ័យប្រវត្តិ។' : "Time's up! Exam auto-submitted.")
          : (lang === 'km' ? 'បានបញ្ជូនវិញ្ញាសាប្រឡងជោគជ័យ!' : 'Exam submitted successfully!'),
        'success'
      );
      navigate(`/results?attempt_id=${res.attempt.id}`);
    } catch (err) {
      submittedRef.current = false;
      setSubmitting(false);
      showToast(err.message, 'error');
    }
  }, [session, buildAnswerList, draftKey, lang, navigate, showToast]);

  // Countdown timer (auto-submit at 0)
  useEffect(() => {
    if (!session || submittedRef.current) return;
    if (remainingSec <= 0) {
      submitExam(true);
      return;
    }
    const timer = setInterval(() => {
      setRemainingSec((sec) => {
        if (sec <= 1) {
          clearInterval(timer);
          submitExam(true);
          return 0;
        }
        return sec - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [session, remainingSec <= 0, submitExam]);

  // Anti-cheating: Tab-switch detection log
  useEffect(() => {
    if (!session || session.exam.exam_mode === 'practice') return;
    const onVisibility = () => {
      if (document.hidden && !submittedRef.current) {
        api.post(`/exams/attempts/${session.attempt.id}/tab-switch`, { event: 'tab_hidden' })
          .then((r) => {
            setTabSwitches(r.tab_switches);
            showToast(
              lang === 'km'
                ? `ព្រមាន៖ ប្រព័ន្ធបានកត់ត្រាការប្តូរផ្ទាំង (លើកទី ${num(r.tab_switches)})!`
                : `Warning: Tab switch detected & logged (#${r.tab_switches})!`,
              'warning'
            );
          })
          .catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [session, lang, num, showToast]);

  if (loading) return <PageSkeleton />;
  if (error || !session) {
    return (
      <div className="card p-8 max-w-md mx-auto text-center space-y-4">
        <AlertTriangle className="w-12 h-12 mx-auto text-[#DC2626]" />
        <h2 className="text-xl font-bold">{error || 'Unable to load exam'}</h2>
        <button onClick={() => navigate('/exams')} className="btn-primary">← {t('examList')}</button>
      </div>
    );
  }

  const { exam, questions } = session;
  const currentQ = questions[currentIdx];
  const currentAns = answers[currentQ?.id] || { selected_option_ids: [], text_answer: '', is_flagged: false };

  const updateCurrentAns = (patch) => {
    setAnswers((prev) => ({
      ...prev,
      [currentQ.id]: {
        selected_option_ids: prev[currentQ.id]?.selected_option_ids || [],
        text_answer: prev[currentQ.id]?.text_answer || '',
        is_flagged: prev[currentQ.id]?.is_flagged || false,
        ...patch,
      },
    }));
  };

  const toggleOption = (optionId, isMulti) => {
    if (isMulti) {
      const exists = currentAns.selected_option_ids.includes(optionId);
      const next = exists
        ? currentAns.selected_option_ids.filter((id) => id !== optionId)
        : [...currentAns.selected_option_ids, optionId];
      updateCurrentAns({ selected_option_ids: next });
    } else {
      updateCurrentAns({ selected_option_ids: [optionId] });
    }
  };

  const isAnswered = (qId) => {
    const a = answers[qId];
    if (!a) return false;
    return (a.selected_option_ids && a.selected_option_ids.length > 0) || Boolean(a.text_answer && a.text_answer.trim());
  };

  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  const timerStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const isDangerTime = remainingSec <= 300; // Last 5 minutes -> RED timer!

  const answeredCount = questions.filter((q) => isAnswered(q.id)).length;

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Sticky Exam Header with Always-Visible Timer + Submit */}
      <div className="sticky top-16 z-20 card p-4 flex flex-wrap items-center justify-between gap-3 border-2 border-[#1E3A8A]/20">
        <div className="min-w-0">
          <h1 className="font-extrabold text-lg truncate">{pick(exam, 'title_kh', 'title_en')}</h1>
          <div className="flex items-center gap-3 text-xs mt-0.5">
            <span className={`font-semibold ${saveState === 'saved' ? 'text-[#16A34A]' : saveState === 'offline' ? 'text-[#EA580C]' : 'text-slate-500'}`}>
              {saveState === 'saved' ? t('savedIndicator') : saveState === 'offline' ? 'Saved Offline' : 'Saving...'}
            </span>
            {exam.exam_mode === 'practice' && <Badge tone="accent">{t('practiceMode')}</Badge>}
            {tabSwitches > 0 && (
              <span className="text-[#DC2626] font-bold inline-flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5" /> Tab switches: {num(tabSwitches)}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl font-mono text-lg font-extrabold ${
              isDangerTime
                ? 'bg-[#DC2626] text-white animate-pulse'
                : 'bg-blue-50 dark:bg-blue-950 text-[#1E3A8A] dark:text-blue-200'
            }`}
          >
            <Clock className="w-5 h-5" />
            <span>{num(timerStr)}</span>
          </div>
          <button onClick={() => setConfirmSubmit(true)} disabled={submitting} className="btn-primary">
            <Send className="w-4 h-4" />
            <span>{t('submitExam')}</span>
          </button>
        </div>
      </div>

      {/* Question Card */}
      {currentQ && (
        <div className="card p-6 space-y-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <span className="font-bold text-slate-600 dark:text-slate-300">
              {lang === 'km'
                ? `សំណួរទី ${num(currentIdx + 1)} នៃ ${num(questions.length)}`
                : `Question ${currentIdx + 1} of ${questions.length}`}
              {' '}• <span className="text-[#1E3A8A] dark:text-blue-300">{num(currentQ.points)} pts</span>
            </span>
            <button
              type="button"
              onClick={() => updateCurrentAns({ is_flagged: !currentAns.is_flagged })}
              className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl font-bold text-sm border transition-colors ${
                currentAns.is_flagged
                  ? 'bg-[#F59E0B] text-slate-950 border-[#D97706]'
                  : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700'
              }`}
            >
              <Flag className="w-4 h-4" />
              <span>{t('flagQuestion')}</span>
            </button>
          </div>

          {/* Prompt + optional diagram image */}
          <div className="space-y-3">
            {currentQ.image_url && (
              <img
                src={currentQ.image_url}
                alt="Question visual"
                className="max-h-64 rounded-xl border border-slate-200 mx-auto"
              />
            )}
            <p className="text-lg sm:text-xl font-bold leading-relaxed">
              {pick(currentQ, 'prompt_kh', 'prompt_en')}
            </p>
            {currentQ.question_type === 'multiple_choice' && (
              <p className="text-sm font-semibold text-[#1E3A8A]">
                {lang === 'km' ? '(អាចជ្រើសរើសចម្លើយច្រើនជាងមួយ)' : '(Select all that apply)'}
              </p>
            )}
          </div>

          {/* Answer Input Area */}
          {['single_choice', 'multiple_choice', 'true_false', 'image_question'].includes(currentQ.question_type) ? (
            <div className="space-y-3">
              {(currentQ.options || []).map((opt) => {
                const selected = currentAns.selected_option_ids.includes(opt.id);
                const isMulti = currentQ.question_type === 'multiple_choice';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleOption(opt.id, isMulti)}
                    className={`w-full text-left min-h-[54px] p-4 rounded-2xl border-2 flex items-center gap-3.5 transition-all ${
                      selected
                        ? 'border-[#1E3A8A] bg-blue-50 dark:bg-blue-950/60 font-bold'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-full flex items-center justify-center font-bold shrink-0 ${
                        selected ? 'bg-[#1E3A8A] text-white' : 'bg-slate-100 dark:bg-slate-800'
                      }`}
                    >
                      {opt.option_key}
                    </span>
                    <span className="text-base">{pick(opt, 'text_kh', 'text_en')}</span>
                    {selected && <CheckCircle2 className="w-5 h-5 text-[#1E3A8A] ml-auto shrink-0" />}
                  </button>
                );
              })}
            </div>
          ) : currentQ.question_type === 'essay' ? (
            <textarea
              rows={7}
              value={currentAns.text_answer}
              onChange={(e) => updateCurrentAns({ text_answer: e.target.value })}
              placeholder={lang === 'km' ? 'សរសេរចម្លើយរបស់អ្នកនៅទីនេះ...' : 'Write your essay answer here...'}
              className="input-field min-h-[180px]"
            />
          ) : (
            <input
              type="text"
              value={currentAns.text_answer}
              onChange={(e) => updateCurrentAns({ text_answer: e.target.value })}
              placeholder={lang === 'km' ? 'បញ្ចូលចម្លើយរបស់អ្នក...' : 'Type your answer...'}
              className="input-field text-lg font-semibold"
            />
          )}

          {/* Previous / Next Navigation */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              onClick={() => { persistAnswers(); setCurrentIdx((i) => Math.max(0, i - 1)); }}
              disabled={currentIdx === 0}
              className="btn-secondary"
            >
              <ArrowLeft className="w-5 h-5" />
              <span>{t('previous')}</span>
            </button>
            {currentIdx < questions.length - 1 ? (
              <button
                onClick={() => { persistAnswers(); setCurrentIdx((i) => Math.min(questions.length - 1, i + 1)); }}
                className="btn-primary"
              >
                <span>{t('next')}</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            ) : (
              <button onClick={() => setConfirmSubmit(true)} className="btn-accent">
                <Send className="w-5 h-5" />
                <span>{t('submitExam')}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Question Navigator Panel (Green = Answered, Yellow = Flagged, Gray = Unanswered) */}
      <div className="card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
          <span>
            {lang === 'km'
              ? `បានឆ្លើយ ${num(answeredCount)}/${num(questions.length)}`
              : `Answered ${answeredCount}/${questions.length}`}
          </span>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-[#16A34A]" /> {lang === 'km' ? 'បានឆ្លើយ' : 'Answered'}</span>
            <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-[#F59E0B]" /> {lang === 'km' ? 'ដាក់ទង់' : 'Flagged'}</span>
            <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-slate-200 dark:bg-slate-700" /> {lang === 'km' ? 'មិនទាន់ឆ្លើយ' : 'Unanswered'}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {questions.map((q, idx) => {
            const flagged = answers[q.id]?.is_flagged;
            const done = isAnswered(q.id);
            const active = idx === currentIdx;
            const bg = flagged
              ? 'bg-[#F59E0B] text-slate-950'
              : done
              ? 'bg-[#16A34A] text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300';
            return (
              <button
                key={q.id}
                onClick={() => setCurrentIdx(idx)}
                className={`w-11 h-11 rounded-xl font-bold text-sm transition-all ${bg} ${
                  active ? 'ring-4 ring-[#1E3A8A]' : ''
                }`}
              >
                {num(idx + 1)}
              </button>
            );
          })}
        </div>
      </div>

      <ConfirmModal
        open={confirmSubmit}
        title={t('submitExam')}
        message={
          lang === 'km'
            ? `អ្នកបានឆ្លើយ ${num(answeredCount)} ក្នុងចំណោម ${num(questions.length)} សំណួរ។ តើអ្នកប្រាកដជាចង់បញ្ជូនវិញ្ញាសាឥឡូវមែនទេ?`
            : `You have answered ${answeredCount} of ${questions.length} questions. Are you sure you want to submit now?`
        }
        confirmLabel={t('submitExam')}
        cancelLabel={t('cancel')}
        onConfirm={() => submitExam(false)}
        onCancel={() => setConfirmSubmit(false)}
      />
    </div>
  );
}
