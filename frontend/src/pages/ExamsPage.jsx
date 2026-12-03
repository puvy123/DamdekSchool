import React, { useEffect, useState, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ClipboardList, Plus, Upload, Download, Play, Shuffle, CheckCircle2,
  AlertTriangle, FileText, Edit3, BookOpen, Lock, Eye, Sparkles, Loader2,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { PageSkeleton, Badge, EmptyState, useToast } from '../components/UI';
import Pagination, { usePagination } from '../components/Pagination';
import { isStaff as checkStaff, canWriteExams } from '../utils/roles';

const QUESTION_TYPES = [
  { id: 'single_choice', kh: 'ជ្រើសរើសមួយ (Single Choice)', en: 'Single Choice' },
  { id: 'multiple_choice', kh: 'ជ្រើសរើសច្រើន (Multiple Choice)', en: 'Multiple Choice' },
  { id: 'true_false', kh: 'ត្រូវ / ខុស (True/False)', en: 'True / False' },
  { id: 'fill_blank', kh: 'បំពេញចន្លោះ (Fill in Blank)', en: 'Fill in the Blank' },
  { id: 'short_answer', kh: 'ចម្លើយខ្លី (Short Answer)', en: 'Short Answer' },
  { id: 'essay', kh: 'សំណួរសរសេរ (Essay)', en: 'Essay (Manual Grade)' },
  { id: 'image_question', kh: 'សំណួរមានរូបភាព (Image)', en: 'Question with Image' },
];

export default function ExamsPage() {
  const { user } = useAuth();
  const { lang, t, pick, num } = useI18n();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const importFileRef = useRef(null);
  const qImageRef = useRef(null);

  const isStaff = checkStaff(user);
  const canWrite = canWriteExams(user);
  const [tab, setTab] = useState(searchParams.get('tab') || 'list'); // list | builder | bank | import | grading | paper
  const [exams, setExams] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [essays, setEssays] = useState([]);
  const [meta, setMeta] = useState({ classes: [], subjects: [], tracks: [] });
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState('');
  const questionsPg = usePagination(questions, 10);

  // Access code modal for students
  const [accessPromptExam, setAccessPromptExam] = useState(null);
  const [accessCodeInput, setAccessCodeInput] = useState('');

  // 5-step Exam Builder Wizard state
  const [step, setStep] = useState(1);
  const [builder, setBuilder] = useState({
    title_kh: '', title_en: '', description_kh: '', description_en: '',
    subject_id: '', grade_level: 12, track_id: '', class_id: '',
    exam_mode: 'online', duration_minutes: 45, max_attempts: 1,
    shuffle_questions: true, shuffle_answers: true, passing_score: 50,
    show_result: true, access_code: '', status: 'published',
    start_time: '', end_time: '', question_ids: [],
  });
  const [randomFilter, setRandomFilter] = useState({ chapter: '', difficulty: '', count: 5 });

  // Question Bank new question form
  const [showNewQ, setShowNewQ] = useState(false);
  const [newQ, setNewQ] = useState({
    subject_id: '', grade_level: 12, chapter: 'Chapter 1', difficulty: 'medium',
    question_type: 'single_choice', prompt_kh: '', prompt_en: '', image_url: '',
    correct_answer: '', explanation_en: '', points: 10,
    options: [
      { option_key: 'A', text_kh: '', text_en: '', is_correct: true },
      { option_key: 'B', text_kh: '', text_en: '', is_correct: false },
      { option_key: 'C', text_kh: '', text_en: '', is_correct: false },
      { option_key: 'D', text_kh: '', text_en: '', is_correct: false },
    ],
  });

  // Importer state
  const [importSubjectId, setImportSubjectId] = useState('');
  const [importGrade, setImportGrade] = useState(12);
  const [pasteText, setPasteText] = useState(
    `Q: Solve 4x - 8 = 12\nA) x = 3\nB) x = 5\nC) x = 6\nD) x = 8\nAnswer: B\nChapter: Chapter 1\nDifficulty: easy\nPoints: 10\n\nQ: What is the capital of Cambodia?\nA) Siem Reap\nB) Battambang\nAnswer: \nPoints: 10`
  );
  const [importPreview, setImportPreview] = useState(null);

  // Essay grading state
  const [essayGrades, setEssayGrades] = useState({});

  // Paper exam entry state
  const [paperExamId, setPaperExamId] = useState('');
  const [paperClassId, setPaperClassId] = useState('');
  const [paperStudents, setPaperStudents] = useState([]);
  const [paperScores, setPaperScores] = useState({});

  const loadAll = async () => {
    setLoading(true);
    try {
      const [exRes, metaRes] = await Promise.all([api.get('/exams'), api.get('/dashboard/meta')]);
      setExams(exRes.exams || []);
      setMeta(metaRes);

      if (metaRes.subjects?.length) {
        const c12A = metaRes.classes?.find((c) => c.name === '12A') || metaRes.classes?.[0];
        setBuilder((b) => ({
          ...b,
          subject_id: b.subject_id || String(metaRes.subjects[0].id),
          class_id: b.class_id || String(c12A?.id || ''),
          grade_level: c12A?.grade_level || 12,
          track_id: b.track_id || String(c12A?.track_id || metaRes.tracks?.[1]?.id || ''),
        }));
        setImportSubjectId((s) => s || String(metaRes.subjects[0].id));
        setNewQ((q) => ({ ...q, subject_id: q.subject_id || String(metaRes.subjects[0].id) }));
      }
      if (metaRes.classes?.length) {
        const c12A = metaRes.classes.find((c) => c.name === '12A') || metaRes.classes[0];
        setPaperClassId((c) => c || String(c12A.id));
      }
      if (exRes.exams?.length) {
        setPaperExamId((id) => id || String(exRes.exams[0].id));
      }

      if (isStaff) {
        const [qRes, gRes] = await Promise.all([
          api.get('/exams/questions'),
          api.get('/exams/grading/pending'),
        ]);
        setQuestions(qRes.questions || []);
        setEssays(gRes.essays || []);
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (tab === 'paper' && paperClassId) {
      api.get(`/students?class_id=${paperClassId}`).then((r) => setPaperStudents(r.students || []));
    }
  }, [tab, paperClassId]);

  const handleStartExam = (exam) => {
    if (exam.requires_access_code && user?.role === 'student') {
      setAccessPromptExam(exam);
      setAccessCodeInput('');
      return;
    }
    navigate(`/exam/${exam.id}`);
  };

  const confirmAccessCode = (e) => {
    e.preventDefault();
    if (!accessPromptExam) return;
    navigate(`/exam/${accessPromptExam.id}?code=${encodeURIComponent(accessCodeInput.trim())}`);
    setAccessPromptExam(null);
  };

  const toggleQuestionInBuilder = (qId) => {
    setBuilder((prev) => {
      const exists = prev.question_ids.includes(qId);
      return {
        ...prev,
        question_ids: exists ? prev.question_ids.filter((id) => id !== qId) : [...prev.question_ids, qId],
      };
    });
  };

  const pickRandomQuestions = async () => {
    setBusyAction('random');
    try {
      const res = await api.post('/exams/questions/random', {
        subject_id: builder.subject_id,
        chapter: randomFilter.chapter || undefined,
        difficulty: randomFilter.difficulty || undefined,
        count: randomFilter.count,
      });
      const ids = (res.questions || []).map((q) => q.id);
      setBuilder((prev) => ({ ...prev, question_ids: Array.from(new Set([...prev.question_ids, ...ids])) }));
      showToast(
        lang === 'km' ? `បានជ្រើសសំណួរចៃដន្យ ${num(ids.length)} សំណួរ!` : `Added ${ids.length} random questions!`,
        'success'
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handlePublishExam = async () => {
    setBusyAction('publish');
    try {
      await api.post('/exams', builder);
      showToast(lang === 'km' ? 'បានបង្កើត និងផ្សព្វផ្សាយវិញ្ញាសាប្រឡងជោគជ័យ!' : 'Exam published successfully!', 'success');
      setStep(1);
      setTab('list');
      loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleUploadQImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    setBusyAction('qImage');
    try {
      const res = await api.upload('/exams/questions/upload-image', fd);
      setNewQ((q) => ({ ...q, image_url: res.image_url }));
      showToast('Image uploaded!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleCreateQuestion = async (e) => {
    e.preventDefault();
    setBusyAction('newQ');
    try {
      const payload = {
        ...newQ,
        options: ['single_choice', 'multiple_choice', 'true_false', 'image_question'].includes(newQ.question_type)
          ? newQ.options.filter((o) => o.text_en || o.text_kh)
          : [],
      };
      await api.post('/exams/questions', payload);
      showToast(lang === 'km' ? 'បានបន្ថែមសំណួរចូលឃ្លាំង!' : 'Question saved to bank!', 'success');
      setShowNewQ(false);
      loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handlePreviewFile = async (file) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    setBusyAction('preview');
    try {
      const res = await api.upload('/exams/questions/import-preview', fd);
      setImportPreview(res);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handlePreviewText = async () => {
    setBusyAction('preview');
    try {
      const res = await api.post('/exams/questions/import-preview', { text: pasteText });
      setImportPreview(res);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleCommitImport = async () => {
    if (!importPreview) return;
    setBusyAction('commitImport');
    try {
      const res = await api.post('/exams/questions/import-commit', {
        subject_id: importSubjectId,
        grade_level: importGrade,
        rows: importPreview.rows,
      });
      showToast(
        lang === 'km'
          ? `បានរក្សាទុកសំណួរត្រឹមត្រូវ ${num(res.saved_count)} សំណួរ!`
          : `Saved ${res.saved_count} valid questions to bank!`,
        'success'
      );
      setImportPreview(null);
      loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleGradeEssay = async (es) => {
    const val = essayGrades[es.answer_id] || {};
    setBusyAction(`essay-${es.answer_id}`);
    try {
      await api.post(`/exams/grading/${es.answer_id}`, {
        manual_points: Number(val.points ?? es.manual_points ?? 0),
        teacher_feedback: val.feedback ?? es.teacher_feedback ?? '',
      });
      showToast(lang === 'km' ? 'បានរក្សាទុកពិន្ទុសំណួរសរសេរ!' : 'Essay grade saved!', 'success');
      loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleSavePaperScores = async () => {
    const entries = paperStudents
      .filter((st) => paperScores[st.id] !== undefined && paperScores[st.id] !== '')
      .map((st) => ({ student_id: st.id, score: Number(paperScores[st.id]) }));
    if (!entries.length) return;
    setBusyAction('paper');
    try {
      await api.post(`/exams/${paperExamId}/paper-scores`, { entries, max_score: 100 });
      showToast(lang === 'km' ? 'បានបញ្ចូលពិន្ទុប្រឡងក្រដាសជោគជ័យ!' : 'Paper exam scores saved into reports!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyAction('');
    }
  };

  if (loading) return <PageSkeleton />;

  const selectedQuestionsObj = questions.filter((q) => builder.question_ids.includes(q.id));

  return (
    <div className="space-y-5">
      {/* Header & Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <ClipboardList className="w-7 h-7 text-[#1E3A8A]" />
          <span>{t('navExams')}</span>
        </h1>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setTab('list')} className={tab === 'list' ? 'btn-primary' : 'btn-secondary'}>
            <ClipboardList className="w-4 h-4" />
            <span>{t('examList')}</span>
          </button>
          {isStaff && (
            <>
              <button onClick={() => setTab('bank')} className={tab === 'bank' ? 'btn-primary' : 'btn-secondary'}>
                <BookOpen className="w-4 h-4" />
                <span>{t('questionBank')} ({num(questions.length)})</span>
              </button>
              {canWrite && (
                <>
                  <button onClick={() => { setTab('builder'); setStep(1); }} className={tab === 'builder' ? 'btn-primary' : 'btn-secondary'}>
                    <Plus className="w-4 h-4" />
                    <span>{t('examBuilder')}</span>
                  </button>
                  <button onClick={() => setTab('import')} className={tab === 'import' ? 'btn-primary' : 'btn-secondary'}>
                    <Upload className="w-4 h-4" />
                    <span>{t('importQuestions')}</span>
                  </button>
                </>
              )}
              <button onClick={() => setTab('grading')} className={tab === 'grading' ? 'btn-primary' : 'btn-secondary'}>
                <Edit3 className="w-4 h-4" />
                <span>{t('essayGrading')}</span>
              </button>
              {canWrite && (
                <button onClick={() => setTab('paper')} className={tab === 'paper' ? 'btn-primary' : 'btn-secondary'}>
                  <FileText className="w-4 h-4" />
                  <span>{t('paperExam')}</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* ================================================================ */}
      {/* TAB 1: EXAM LIST (Online, Practice, Paper)                       */}
      {/* ================================================================ */}
      {tab === 'list' && (
        !exams.length ? (
          <EmptyState
            icon={<ClipboardList className="w-8 h-8" />}
            title={lang === 'km' ? 'មិនទាន់មានវិញ្ញាសាប្រឡងទេ' : 'No exams yet. Create one'}
            actionLabel={isStaff ? t('examBuilder') : undefined}
            onAction={isStaff ? () => setTab('builder') : undefined}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {exams.map((ex) => (
              <div key={ex.id} className="card p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={ex.exam_mode === 'practice' ? 'accent' : ex.exam_mode === 'paper' ? 'slate' : 'primary'}>
                      {ex.exam_mode === 'practice' ? t('practiceMode') : ex.exam_mode === 'paper' ? t('paperMode') : t('onlineMode')}
                    </Badge>
                    <Badge tone="success">{pick(ex, 'subject_kh', 'subject_en')}</Badge>
                    {ex.class_name && <Badge>{ex.class_name}</Badge>}
                    {ex.requires_access_code && (
                      <Badge tone="warning">
                        <Lock className="w-3 h-3" /> {lang === 'km' ? 'មានលេខកូដ' : 'Code'}
                      </Badge>
                    )}
                  </div>
                  <h2 className="text-lg font-extrabold">{pick(ex, 'title_kh', 'title_en')}</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    {pick(ex, 'description_kh', 'description_en')}
                  </p>
                  <div className="flex flex-wrap gap-4 text-sm text-slate-500 pt-1">
                    <span>⏱ {num(ex.duration_minutes)} min</span>
                    <span>📝 {num(ex.question_count)} Qs ({num(ex.total_points)} pts)</span>
                    <span>🎯 Pass: {num(ex.passing_score)}%</span>
                    {isStaff && ex.access_code && <span>🔑 Code: <strong>{ex.access_code}</strong></span>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  {ex.my_attempts?.length > 0 && (
                    <span className="text-sm font-semibold text-[#16A34A]">
                      {lang === 'km' ? 'ពិន្ទុចុងក្រោយ៖' : 'Last score:'} {num(ex.my_attempts[0].percentage)}%
                    </span>
                  )}
                  <div className="flex gap-2 ml-auto">
                    {ex.exam_mode !== 'paper' && (
                      <button onClick={() => handleStartExam(ex)} className="btn-primary">
                        <Play className="w-4 h-4" />
                        <span>{ex.exam_mode === 'practice' ? t('practiceMode') : t('startExam')}</span>
                      </button>
                    )}
                    <button onClick={() => navigate('/results')} className="btn-secondary">
                      <Eye className="w-4 h-4" />
                      <span>{t('navResults')}</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* ================================================================ */}
      {/* TAB 2: 5-STEP TEACHER EXAM BUILDER WIZARD                        */}
      {/* ================================================================ */}
      {tab === 'builder' && isStaff && (
        <div className="card p-6 space-y-6">
          {/* Stepper Indicator */}
          <div className="grid grid-cols-5 gap-2">
            {[
              { n: 1, kh: '១. ព័ត៌មាន', en: '1. Info' },
              { n: 2, kh: '២. សំណួរ', en: '2. Questions' },
              { n: 3, kh: '៣. ការកំណត់', en: '3. Settings' },
              { n: 4, kh: '៤. មើលជាមុន', en: '4. Preview' },
              { n: 5, kh: '៥. ផ្សព្វផ្សាយ', en: '5. Publish' },
            ].map((s) => (
              <button
                key={s.n}
                onClick={() => setStep(s.n)}
                className={`min-h-[44px] px-2 py-2 rounded-xl text-xs sm:text-sm font-bold text-center transition-colors ${
                  step === s.n
                    ? 'bg-[#1E3A8A] text-white'
                    : step > s.n
                    ? 'bg-green-100 text-[#16A34A]'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                }`}
              >
                {lang === 'km' ? s.kh : s.en}
              </button>
            ))}
          </div>

          {/* Step 1: Info */}
          {step === 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-bold">{lang === 'km' ? 'ចំណងជើងវិញ្ញាសា (ខ្មែរ)' : 'Exam Title (Khmer)'}</label>
                <input className="input-field mt-1" value={builder.title_kh} onChange={(e) => setBuilder({ ...builder, title_kh: e.target.value })} placeholder="ឧ. ប្រឡងប្រចាំខែ គណិតវិទ្យា" />
              </div>
              <div>
                <label className="text-sm font-bold">{lang === 'km' ? 'ចំណងជើងវិញ្ញាសា (English)' : 'Exam Title (English)'}</label>
                <input className="input-field mt-1" value={builder.title_en} onChange={(e) => setBuilder({ ...builder, title_en: e.target.value })} placeholder="e.g. Monthly Math Quiz" />
              </div>
              <div>
                <label className="text-sm font-bold">{lang === 'km' ? 'មុខវិជ្ជា' : 'Subject'}</label>
                <select className="input-field mt-1" value={builder.subject_id} onChange={(e) => setBuilder({ ...builder, subject_id: e.target.value })}>
                  {meta.subjects.map((s) => <option key={s.id} value={s.id}>{pick(s, 'name_kh', 'name_en')}</option>)}
                </select>
              </div>
              <div>
                <label className="text-sm font-bold">{t('classLabel')}</label>
                <select
                  className="input-field mt-1"
                  value={builder.class_id}
                  onChange={(e) => {
                    const cls = meta.classes.find((c) => String(c.id) === e.target.value);
                    setBuilder({
                      ...builder,
                      class_id: e.target.value,
                      grade_level: cls ? cls.grade_level : builder.grade_level,
                      track_id: cls ? cls.track_id : builder.track_id,
                    });
                  }}
                >
                  <option value="">All Classes</option>
                  {[7, 8, 9, 10, 11, 12].map((g) => (
                    <optgroup key={g} label={`Grade ${g}`}>
                      {meta.classes.filter((c) => c.grade_level === g).map((c) => (
                        <option key={c.id} value={c.id}>{c.name} ({pick(c, 'track_name_kh', 'track_name_en')})</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-bold">{lang === 'km' ? 'ប្រភេទប្រឡង' : 'Exam Mode'}</label>
                <select className="input-field mt-1" value={builder.exam_mode} onChange={(e) => setBuilder({ ...builder, exam_mode: e.target.value })}>
                  <option value="online">{t('onlineMode')}</option>
                  <option value="practice">{t('practiceMode')} (Ungraded)</option>
                  <option value="paper">{t('paperMode')} (Manual Scores)</option>
                </select>
              </div>
              <div>
                <label className="text-sm font-bold">{t('track')}</label>
                <select className="input-field mt-1" value={builder.track_id} onChange={(e) => setBuilder({ ...builder, track_id: e.target.value })}>
                  <option value="">All Tracks</option>
                  {meta.tracks.map((tr) => <option key={tr.id} value={tr.id}>{pick(tr, 'name_kh', 'name_en')}</option>)}
                </select>
              </div>
            </div>
          )}

          {/* Step 2: Questions (Manual Pick, Random Pick, or Import shortcut) */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 flex flex-wrap items-end gap-3">
                <div className="flex-1 min-w-[140px]">
                  <label className="text-xs font-bold">{lang === 'km' ? 'ជំពូក (Chapter)' : 'Chapter'}</label>
                  <input className="input-field mt-1" placeholder="Chapter 1..." value={randomFilter.chapter} onChange={(e) => setRandomFilter({ ...randomFilter, chapter: e.target.value })} />
                </div>
                <div className="w-36">
                  <label className="text-xs font-bold">{lang === 'km' ? 'កម្រិតលំបាក' : 'Difficulty'}</label>
                  <select className="input-field mt-1" value={randomFilter.difficulty} onChange={(e) => setRandomFilter({ ...randomFilter, difficulty: e.target.value })}>
                    <option value="">Any</option>
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>
                <div className="w-24">
                  <label className="text-xs font-bold">{lang === 'km' ? 'ចំនួន' : 'Count'}</label>
                  <input type="number" min="1" max="50" className="input-field mt-1" value={randomFilter.count} onChange={(e) => setRandomFilter({ ...randomFilter, count: Number(e.target.value) })} />
                </div>
                <button type="button" onClick={pickRandomQuestions} disabled={busyAction === 'random'} className="btn-accent">
                  {busyAction === 'random' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shuffle className="w-4 h-4" />}
                  <span>{busyAction === 'random' ? t('loading') : (lang === 'km' ? 'ជ្រើសដោយចៃដន្យ' : 'Random Pick')}</span>
                </button>
                <button type="button" onClick={() => setTab('import')} className="btn-secondary">
                  <Upload className="w-4 h-4" />
                  <span>{t('importQuestions')}</span>
                </button>
              </div>

              <p className="text-sm font-bold text-[#1E3A8A]">
                {lang === 'km' ? 'សំណួរដែលបានជ្រើស៖' : 'Selected Questions:'} {num(builder.question_ids.length)}
              </p>

              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {questions.map((q) => {
                  const checked = builder.question_ids.includes(q.id);
                  return (
                    <label
                      key={q.id}
                      className={`p-3.5 rounded-xl border flex items-start gap-3 cursor-pointer transition-colors ${
                        checked ? 'border-[#1E3A8A] bg-blue-50/50 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <input type="checkbox" checked={checked} onChange={() => toggleQuestionInBuilder(q.id)} className="mt-1 w-5 h-5" />
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap gap-1.5 mb-1">
                          <Badge tone="primary">{q.question_type}</Badge>
                          <Badge>{q.chapter}</Badge>
                          <Badge tone={q.difficulty === 'hard' ? 'danger' : q.difficulty === 'easy' ? 'success' : 'warning'}>{q.difficulty}</Badge>
                          <Badge tone="accent">{num(q.points)} pts</Badge>
                        </div>
                        <p className="font-semibold text-sm">{pick(q, 'prompt_kh', 'prompt_en')}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Step 3: Exam Settings */}
          {step === 3 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="text-sm font-bold">{lang === 'km' ? 'រយៈពេល (នាទី)' : 'Duration (minutes)'}</label>
                <input type="number" className="input-field mt-1" value={builder.duration_minutes} onChange={(e) => setBuilder({ ...builder, duration_minutes: Number(e.target.value) })} />
              </div>
              <div>
                <label className="text-sm font-bold">{lang === 'km' ? 'ចំនួនដងប្រឡងអតិបរមា' : 'Max Attempts'}</label>
                <input type="number" className="input-field mt-1" value={builder.max_attempts} onChange={(e) => setBuilder({ ...builder, max_attempts: Number(e.target.value) })} />
              </div>
              <div>
                <label className="text-sm font-bold">{lang === 'km' ? 'ពិន្ទុជាប់ (%)' : 'Passing Score (%)'}</label>
                <input type="number" className="input-field mt-1" value={builder.passing_score} onChange={(e) => setBuilder({ ...builder, passing_score: Number(e.target.value) })} />
              </div>
              <div>
                <label className="text-sm font-bold">{lang === 'km' ? 'ម៉ោងចាប់ផ្តើម' : 'Start Time'}</label>
                <input type="datetime-local" className="input-field mt-1" value={builder.start_time} onChange={(e) => setBuilder({ ...builder, start_time: e.target.value })} />
              </div>
              <div>
                <label className="text-sm font-bold">{lang === 'km' ? 'ម៉ោងបញ្ចប់' : 'End Time'}</label>
                <input type="datetime-local" className="input-field mt-1" value={builder.end_time} onChange={(e) => setBuilder({ ...builder, end_time: e.target.value })} />
              </div>
              <div>
                <label className="text-sm font-bold">{lang === 'km' ? 'លេខកូដចូលប្រឡង (ស្រេចចិត្ត)' : 'Access Code (Optional)'}</label>
                <input className="input-field mt-1" placeholder="e.g. KH2026" value={builder.access_code} onChange={(e) => setBuilder({ ...builder, access_code: e.target.value })} />
              </div>
              <label className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input type="checkbox" className="w-5 h-5" checked={builder.shuffle_questions} onChange={(e) => setBuilder({ ...builder, shuffle_questions: e.target.checked })} />
                <span className="font-semibold text-sm">{lang === 'km' ? 'ច្របល់លំដាប់សំណួរ' : 'Shuffle Questions'}</span>
              </label>
              <label className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input type="checkbox" className="w-5 h-5" checked={builder.shuffle_answers} onChange={(e) => setBuilder({ ...builder, shuffle_answers: e.target.checked })} />
                <span className="font-semibold text-sm">{lang === 'km' ? 'ច្របល់ជម្រើសចម្លើយ' : 'Shuffle Answers'}</span>
              </label>
              <label className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input type="checkbox" className="w-5 h-5" checked={builder.show_result} onChange={(e) => setBuilder({ ...builder, show_result: e.target.checked })} />
                <span className="font-semibold text-sm">{lang === 'km' ? 'បង្ហាញលទ្ធផលភ្លាមៗ' : 'Show Result After Submit'}</span>
              </label>
            </div>
          )}

          {/* Step 4: Preview */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 space-y-1">
                <h3 className="text-xl font-bold">{builder.title_kh || builder.title_en || '(Untitled Exam)'}</h3>
                <p className="text-sm text-slate-500">
                  Mode: <strong>{builder.exam_mode}</strong> • Duration: <strong>{num(builder.duration_minutes)} min</strong> • Questions: <strong>{num(selectedQuestionsObj.length)}</strong> • Passing: <strong>{num(builder.passing_score)}%</strong>
                </p>
              </div>
              {selectedQuestionsObj.map((q, idx) => (
                <div key={q.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                  <p className="font-bold">Q{num(idx + 1)}. {pick(q, 'prompt_kh', 'prompt_en')} ({num(q.points)} pts)</p>
                  {q.options?.length > 0 && (
                    <ul className="pl-5 list-disc text-sm text-slate-600 dark:text-slate-300">
                      {q.options.map((o) => (
                        <li key={o.id} className={o.is_correct ? 'text-[#16A34A] font-bold' : ''}>
                          {o.option_key}. {pick(o, 'text_kh', 'text_en')} {o.is_correct ? '✓' : ''}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Step 5: Publish */}
          {step === 5 && (
            <div className="text-center py-6 space-y-4">
              <div className="w-16 h-16 mx-auto rounded-full bg-green-100 text-[#16A34A] flex items-center justify-center">
                <Sparkles className="w-8 h-8" />
              </div>
              <h3 className="text-2xl font-extrabold">
                {lang === 'km' ? 'ត្រៀមរួចរាល់សម្រាប់ផ្សព្វផ្សាយ!' : 'Ready to Publish Exam!'}
              </h3>
              <p className="text-slate-600 dark:text-slate-400">
                {builder.title_kh || builder.title_en} • {num(builder.question_ids.length)} questions • {num(builder.duration_minutes)} min
              </p>
              <button onClick={handlePublishExam} disabled={busyAction === 'publish'} className="btn-primary text-lg px-8 py-3.5">
                {busyAction === 'publish' ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
                <span>{busyAction === 'publish' ? t('loading') : (lang === 'km' ? 'ផ្សព្វផ្សាយវិញ្ញាសាឥឡូវ' : 'Publish Exam Now')}</span>
              </button>
            </div>
          )}

          {/* Wizard Navigation Footer */}
          <div className="flex justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
            <button onClick={() => setStep((s) => Math.max(1, s - 1))} disabled={step === 1} className="btn-secondary">
              ← {t('previous')}
            </button>
            {step < 5 && (
              <button onClick={() => setStep((s) => Math.min(5, s + 1))} className="btn-primary">
                {t('next')} →
              </button>
            )}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 3: QUESTION BANK (All 7 Types + Image Upload)                */}
      {/* ================================================================ */}
      {tab === 'bank' && isStaff && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-sm text-slate-500">{num(questions.length)} questions in bank</p>
            {canWrite && (
              <button onClick={() => setShowNewQ((v) => !v)} className="btn-primary">
                <Plus className="w-4 h-4" />
                <span>{lang === 'km' ? 'បន្ថែមសំណួរថ្មី' : 'Add Question'}</span>
              </button>
            )}
          </div>

          {showNewQ && (
            <form onSubmit={handleCreateQuestion} className="card p-5 space-y-4 border-2 border-[#1E3A8A]">
              <h3 className="font-bold text-lg">{lang === 'km' ? 'បង្កើតសំណួរថ្មី' : 'Create New Question'}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <select className="input-field" value={newQ.subject_id} onChange={(e) => setNewQ({ ...newQ, subject_id: e.target.value })}>
                  {meta.subjects.map((s) => <option key={s.id} value={s.id}>{pick(s, 'name_kh', 'name_en')}</option>)}
                </select>
                <select className="input-field" value={newQ.question_type} onChange={(e) => setNewQ({ ...newQ, question_type: e.target.value })}>
                  {QUESTION_TYPES.map((qt) => <option key={qt.id} value={qt.id}>{lang === 'km' ? qt.kh : qt.en}</option>)}
                </select>
                <input className="input-field" placeholder="Chapter" value={newQ.chapter} onChange={(e) => setNewQ({ ...newQ, chapter: e.target.value })} />
                <select className="input-field" value={newQ.difficulty} onChange={(e) => setNewQ({ ...newQ, difficulty: e.target.value })}>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <textarea className="input-field min-h-[80px]" placeholder="Question in Khmer" value={newQ.prompt_kh} onChange={(e) => setNewQ({ ...newQ, prompt_kh: e.target.value })} required />
                <textarea className="input-field min-h-[80px]" placeholder="Question in English" value={newQ.prompt_en} onChange={(e) => setNewQ({ ...newQ, prompt_en: e.target.value })} />
              </div>

              {newQ.question_type === 'image_question' && (
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => qImageRef.current?.click()} disabled={busyAction === 'qImage'} className="btn-secondary">
                    {busyAction === 'qImage' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                    <span>{busyAction === 'qImage' ? t('loading') : (lang === 'km' ? 'ផ្ទុកឡើងរូបភាពសំណួរ' : 'Upload Question Image')}</span>
                  </button>
                  <input ref={qImageRef} type="file" accept="image/*" hidden onChange={handleUploadQImage} />
                  {newQ.image_url && <img src={newQ.image_url} alt="Preview" className="h-16 rounded-lg border" />}
                </div>
              )}

              {['single_choice', 'multiple_choice', 'true_false', 'image_question'].includes(newQ.question_type) ? (
                <div className="space-y-2">
                  <p className="text-sm font-bold">{lang === 'km' ? 'ជម្រើសចម្លើយ (គូសធីកចម្លើយត្រូវ)' : 'Options (check correct answers)'}</p>
                  {newQ.options.slice(0, newQ.question_type === 'true_false' ? 2 : 4).map((opt, idx) => (
                    <div key={opt.option_key} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        className="w-5 h-5"
                        checked={opt.is_correct}
                        onChange={(e) => {
                          const next = [...newQ.options];
                          next[idx] = { ...opt, is_correct: e.target.checked };
                          setNewQ({ ...newQ, options: next });
                        }}
                      />
                      <span className="font-bold w-6">{opt.option_key}.</span>
                      <input
                        className="input-field flex-1"
                        placeholder={`Option ${opt.option_key}`}
                        value={opt.text_en}
                        onChange={(e) => {
                          const next = [...newQ.options];
                          next[idx] = { ...opt, text_en: e.target.value, text_kh: e.target.value };
                          setNewQ({ ...newQ, options: next });
                        }}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <input
                  className="input-field"
                  placeholder={newQ.question_type === 'essay' ? 'Grading rubric / key points' : 'Exact correct answer'}
                  value={newQ.correct_answer}
                  onChange={(e) => setNewQ({ ...newQ, correct_answer: e.target.value })}
                />
              )}

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowNewQ(false)} disabled={busyAction === 'newQ'} className="btn-secondary">{t('cancel')}</button>
                <button type="submit" disabled={busyAction === 'newQ'} className="btn-primary">
                  {busyAction === 'newQ' && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{busyAction === 'newQ' ? t('loading') : t('save')}</span>
                </button>
              </div>
            </form>
          )}

          <div className="space-y-3">
            {questionsPg.pageItems.map((q) => (
              <div key={q.id} className="card p-4 space-y-2">
                <div className="flex flex-wrap gap-2">
                  <Badge tone="primary">{pick(q, 'subject_kh', 'subject_en')}</Badge>
                  <Badge tone="accent">{q.question_type}</Badge>
                  <Badge>{q.chapter}</Badge>
                  <Badge tone={q.difficulty === 'hard' ? 'danger' : q.difficulty === 'easy' ? 'success' : 'warning'}>{q.difficulty}</Badge>
                  <Badge>{num(q.points)} pts</Badge>
                </div>
                <p className="font-bold">{pick(q, 'prompt_kh', 'prompt_en')}</p>
                {q.image_url && <img src={q.image_url} alt="Question diagram" className="max-h-40 rounded-xl border" />}
                {q.options?.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-sm pt-1">
                    {q.options.map((o) => (
                      <div key={o.id} className={`px-3 py-1.5 rounded-lg ${o.is_correct ? 'bg-green-50 text-[#16A34A] font-bold border border-green-200' : 'bg-slate-50 dark:bg-slate-800'}`}>
                        {o.option_key}. {pick(o, 'text_kh', 'text_en')} {o.is_correct ? '✓' : ''}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {questionsPg.totalItems > 10 && (
              <div className="card overflow-hidden">
                <Pagination
                  page={questionsPg.page}
                  totalPages={questionsPg.totalPages}
                  totalItems={questionsPg.totalItems}
                  pageSize={questionsPg.pageSize}
                  onPageChange={questionsPg.setPage}
                  onPageSizeChange={questionsPg.setPageSize}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 4: TEACHER IMPORT (Excel/CSV, Word .docx, Copy-Paste Text)   */}
      {/* ================================================================ */}
      {tab === 'import' && isStaff && (
        <div className="space-y-5">
          <div className="card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">{t('importQuestions')}</h2>
                <p className="text-sm text-slate-500">
                  {lang === 'km'
                    ? 'គាំទ្រឯកសារ Excel (.xlsx/.csv), Word (.docx) ឬចម្លងអត្ថបទ។ បង្ហាញតារាងពិនិត្យកំហុសពណ៌ក្រហមមុនរក្សាទុក។'
                    : 'Supports Excel (.xlsx/.csv), Word (.docx), or pasted text. Preview highlights error rows in red before saving.'}
                </p>
              </div>
              <button
                onClick={() => api.download('/exams/questions/template', 'sala-smart-questions-template.xlsx')}
                className="btn-secondary"
              >
                <Download className="w-4 h-4 text-[#16A34A]" />
                <span>{lang === 'km' ? 'ទាញយកគំរូ Excel' : 'Download Template'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-500">{lang === 'km' ? 'មុខវិជ្ជាគោលដៅ' : 'Target Subject'}</label>
                <select className="input-field mt-1" value={importSubjectId} onChange={(e) => setImportSubjectId(e.target.value)}>
                  {meta.subjects.map((s) => <option key={s.id} value={s.id}>{pick(s, 'name_kh', 'name_en')}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-500">{t('grade')}</label>
                <select className="input-field mt-1" value={importGrade} onChange={(e) => setImportGrade(Number(e.target.value))}>
                  {[7, 8, 9, 10, 11, 12].map((g) => (
                    <option key={g} value={g}>Grade {g}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Drag and Drop Box */}
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); handlePreviewFile(e.dataTransfer.files?.[0]); }}
              onClick={() => importFileRef.current?.click()}
              className="border-2 border-dashed border-[#1E3A8A]/40 hover:border-[#1E3A8A] rounded-2xl p-8 text-center cursor-pointer bg-blue-50/30 dark:bg-blue-950/20 space-y-2"
            >
              <Upload className="w-10 h-10 mx-auto text-[#1E3A8A]" />
              <p className="font-bold text-base">
                {lang === 'km' ? 'អូសទម្លាក់ឯកសារ (.xlsx, .csv, .docx) ឬចុចជ្រើសរើស' : 'Drag & drop Excel (.xlsx/.csv) or Word (.docx), or click to browse'}
              </p>
              <input
                ref={importFileRef}
                type="file"
                accept=".xlsx,.xls,.csv,.docx,.txt"
                hidden
                onChange={(e) => handlePreviewFile(e.target.files?.[0])}
              />
            </div>

            {/* Copy-Paste Text Importer */}
            <div className="space-y-2">
              <label className="text-sm font-bold">{lang === 'km' ? 'ឬ ចម្លងដាក់អត្ថបទសំណួរទីនេះ (Copy-Paste Text)' : 'Or Paste Questions Text Here'}</label>
              <textarea
                rows={7}
                className="input-field font-mono text-sm"
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
              />
              <button onClick={handlePreviewText} disabled={busyAction === 'preview'} className="btn-primary">
                {busyAction === 'preview' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
                <span>{busyAction === 'preview' ? t('loading') : (lang === 'km' ? 'ពិនិត្យមើលសំណួរជាមុន (Preview)' : 'Parse & Preview Questions')}</span>
              </button>
            </div>
          </div>

          {/* Preview Table with Red Error Rows Highlighted */}
          {importPreview && (
            <div className="card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Badge tone="success">✓ Valid: {num(importPreview.valid_count)}</Badge>
                  <Badge tone="danger">✖ Errors: {num(importPreview.error_count)}</Badge>
                </div>
                <button
                  onClick={handleCommitImport}
                  disabled={importPreview.valid_count === 0 || busyAction === 'commitImport'}
                  className="btn-primary"
                >
                  {busyAction === 'commitImport' ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
                  <span>
                    {lang === 'km'
                      ? `រក្សាទុកសំណួរត្រឹមត្រូវ (${num(importPreview.valid_count)})`
                      : `Save ${importPreview.valid_count} Valid Questions`}
                  </span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800">
                      <th className="p-3 font-bold">#</th>
                      <th className="p-3 font-bold">Question</th>
                      <th className="p-3 font-bold">Type</th>
                      <th className="p-3 font-bold">Answer</th>
                      <th className="p-3 font-bold">Status / Errors</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {importPreview.rows.map((row, idx) => (
                      <tr
                        key={idx}
                        className={row.valid ? 'bg-green-50/30 dark:bg-green-950/10' : 'bg-red-100/80 dark:bg-red-950/50 text-red-900 dark:text-red-200'}
                      >
                        <td className="p-3 font-bold">{num(row.row_number)}</td>
                        <td className="p-3 font-semibold">{row.prompt_en || '(Empty)'}</td>
                        <td className="p-3">{row.question_type}</td>
                        <td className="p-3 font-mono">{row.correct_answer || '-'}</td>
                        <td className="p-3">
                          {row.valid ? (
                            <Badge tone="success">✓ Ready</Badge>
                          ) : (
                            <div className="flex items-start gap-1.5 text-[#DC2626] dark:text-red-300 font-bold">
                              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                              <span>{row.errors.join('; ')}</span>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 5: MANUAL ESSAY GRADING                                      */}
      {/* ================================================================ */}
      {tab === 'grading' && isStaff && (
        <div className="space-y-4">
          {!essays.length ? (
            <EmptyState icon={<CheckCircle2 className="w-8 h-8" />} title={lang === 'km' ? 'មិនមានសំណួរសរសេរត្រូវកែទេ' : 'No essays submitted yet'} />
          ) : (
            essays.map((es) => {
              const draft = essayGrades[es.answer_id] || {
                points: es.manual_points ?? '',
                feedback: es.teacher_feedback ?? '',
              };
              return (
                <div key={es.answer_id} className="card p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-lg">{es.student_kh} ({es.student_en}) • {es.class_name}</h3>
                      <p className="text-sm text-slate-500">{pick(es, 'exam_kh', 'exam_en')}</p>
                    </div>
                    <div className="flex gap-2">
                      {es.tab_switches > 0 && (
                        <Badge tone="danger">⚠ Tab switches: {num(es.tab_switches)}</Badge>
                      )}
                      <Badge tone={es.manual_points === null ? 'warning' : 'success'}>
                        {es.manual_points === null ? 'Pending Grade' : `Graded: ${num(es.manual_points)}/${num(es.max_points)}`}
                      </Badge>
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-sm">
                    <p className="font-bold text-[#1E3A8A]">{pick(es, 'prompt_kh', 'prompt_en')}</p>
                    <p className="mt-2 whitespace-pre-wrap">{es.text_answer || '(No answer written)'}</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                    <div>
                      <label className="text-xs font-bold">Score (max {num(es.max_points)})</label>
                      <input
                        type="number"
                        min="0"
                        max={es.max_points}
                        className="input-field mt-1"
                        value={draft.points}
                        onChange={(e) => setEssayGrades({ ...essayGrades, [es.answer_id]: { ...draft, points: e.target.value } })}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-xs font-bold">{lang === 'km' ? 'មតិយោបល់គ្រូ' : 'Teacher Feedback'}</label>
                      <input
                        className="input-field mt-1"
                        value={draft.feedback}
                        onChange={(e) => setEssayGrades({ ...essayGrades, [es.answer_id]: { ...draft, feedback: e.target.value } })}
                      />
                    </div>
                    <button onClick={() => handleGradeEssay(es)} disabled={busyAction === `essay-${es.answer_id}`} className="btn-primary">
                      {busyAction === `essay-${es.answer_id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                      <span>{busyAction === `essay-${es.answer_id}` ? t('loading') : t('save')}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 6: PAPER-EXAM MANUAL SCORE ENTRY                             */}
      {/* ================================================================ */}
      {tab === 'paper' && isStaff && (
        <div className="card p-5 space-y-4">
          <h2 className="text-lg font-bold">{t('paperExam')}</h2>
          <p className="text-sm text-slate-500">
            {lang === 'km'
              ? 'បញ្ចូលពិន្ទុប្រឡងលើក្រដាស ដើម្បីឱ្យបង្ហាញក្នុងរបាយការណ៍ និងក្រាហ្វិកដូចប្រឡងអនឡាញ។'
              : 'Enter paper-exam scores manually so they flow into the exact same Results & Analytics reports.'}
          </p>
          <div className="flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-[200px]">
              <label className="text-xs font-bold">{t('navExams')}</label>
              <select className="input-field mt-1" value={paperExamId} onChange={(e) => setPaperExamId(e.target.value)}>
                {exams.map((ex) => <option key={ex.id} value={ex.id}>{pick(ex, 'title_kh', 'title_en')}</option>)}
              </select>
            </div>
            <div className="w-40">
              <label className="text-xs font-bold">{t('classLabel')}</label>
              <select className="input-field mt-1" value={paperClassId} onChange={(e) => setPaperClassId(e.target.value)}>
                {meta.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <button onClick={handleSavePaperScores} disabled={busyAction === 'paper'} className="btn-primary">
              {busyAction === 'paper' ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>{busyAction === 'paper' ? t('loading') : t('saveScores')}</span>
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {paperStudents.map((st) => (
              <div key={st.id} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <p className="font-bold">{st.name_kh} ({st.name_en})</p>
                  <p className="text-xs text-slate-500">{st.student_code}</p>
                </div>
                <input
                  type="number"
                  min="0"
                  max="100"
                  placeholder="0 - 100"
                  className="input-field w-32 text-center font-bold"
                  value={paperScores[st.id] ?? ''}
                  onChange={(e) => setPaperScores({ ...paperScores, [st.id]: e.target.value })}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Access Code Modal */}
      {accessPromptExam && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form onSubmit={confirmAccessCode} className="card max-w-sm w-full p-6 space-y-4">
            <h3 className="text-xl font-bold flex items-center gap-2">
              <Lock className="w-5 h-5 text-[#F59E0B]" />
              <span>{lang === 'km' ? 'បញ្ចូលលេខកូដចូលប្រឡង' : 'Enter Exam Access Code'}</span>
            </h3>
            <p className="text-sm text-slate-500">{pick(accessPromptExam, 'title_kh', 'title_en')}</p>
            <input
              className="input-field text-center font-mono text-lg uppercase"
              placeholder="e.g. MATH12"
              value={accessCodeInput}
              onChange={(e) => setAccessCodeInput(e.target.value)}
              required
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAccessPromptExam(null)} className="btn-secondary">{t('cancel')}</button>
              <button type="submit" className="btn-primary">{t('startExam')}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
