import React, { useEffect, useState } from 'react';
import {
  HeartHandshake, CheckCircle2, Award, Calendar, MessageSquare, Send, Megaphone, User, Loader2,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { PageSkeleton, StatCard, Badge, useToast } from '../components/UI';
import { SimpleBarChart } from '../components/Charts';

export default function ParentPortalPage() {
  const { user } = useAuth();
  const { lang, t, pick, num, formatDate } = useI18n();
  const { showToast } = useToast();

  const [children, setChildren] = useState([]);
  const [selectedChildId, setSelectedChildId] = useState('');
  const [childData, setChildData] = useState(null);
  const [messages, setMessages] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [msgForm, setMsgForm] = useState({ recipient_id: '', subject: '', body: '' });
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const loadMessages = async () => {
    const [mRes, cRes] = await Promise.all([api.get('/portal/messages'), api.get('/portal/contacts')]);
    setMessages(mRes.messages || []);
    setContacts(cRes.contacts || []);
    if (cRes.contacts?.length) {
      setMsgForm((f) => ({ ...f, recipient_id: f.recipient_id || String(cRes.contacts[0].id) }));
    }
  };

  useEffect(() => {
    Promise.all([api.get('/portal/children'), loadMessages()])
      .then(([chRes]) => {
        const list = chRes.children || [];
        setChildren(list);
        if (list.length) setSelectedChildId(String(list[0].id));
      })
      .catch((err) => showToast(err.message, 'error'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedChildId) return;
    api.get(`/portal/child/${selectedChildId}`)
      .then((res) => {
        setChildData(res);
        if (res.student?.homeroom_user_id && user?.role === 'parent') {
          setMsgForm((f) => ({ ...f, recipient_id: String(res.student.homeroom_user_id) }));
        }
      })
      .catch((err) => showToast(err.message, 'error'));
  }, [selectedChildId]);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!msgForm.recipient_id || !msgForm.body.trim()) return;
    setSending(true);
    try {
      await api.post('/portal/messages', {
        recipient_id: Number(msgForm.recipient_id),
        student_id: selectedChildId ? Number(selectedChildId) : null,
        subject: msgForm.subject || (lang === 'km' ? 'សារពីមាតាបិតា' : 'Message from Parent'),
        body: msgForm.body.trim(),
      });
      setMsgForm((f) => ({ ...f, subject: '', body: '' }));
      showToast(lang === 'km' ? 'បានផ្ញើសារទៅគ្រូបង្រៀនជោគជ័យ!' : 'Message sent!', 'success');
      await loadMessages();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSending(false);
    }
  };

  if (loading) return <PageSkeleton />;

  const att = childData?.attendance_summary || { present: 0, absent: 0, late: 0, permission: 0 };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <HeartHandshake className="w-7 h-7 text-[#1E3A8A]" />
          <span>{t('navPortal')}</span>
        </h1>
      </div>

      {/* Multi-Child Switcher Pills at Top */}
      {children.length > 0 && (
        <div className="card p-4 space-y-2.5">
          <p className="text-sm font-bold text-slate-500">{t('selectChild')}:</p>
          <div className="flex flex-wrap gap-2.5">
            {children.map((ch) => {
              const active = String(ch.id) === String(selectedChildId);
              return (
                <button
                  key={ch.id}
                  onClick={() => setSelectedChildId(String(ch.id))}
                  className={`min-h-[52px] px-4 py-2 rounded-2xl border-2 flex items-center gap-3 text-left transition-all ${
                    active
                      ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white shadow-sm'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
                  }`}
                >
                  <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold ${active ? 'bg-[#F59E0B] text-slate-950' : 'bg-blue-100 text-[#1E3A8A]'}`}>
                    <User className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-bold text-sm">{pick(ch, 'name_kh', 'name_en')}</div>
                    <div className={`text-xs ${active ? 'text-blue-100' : 'text-slate-500'}`}>
                      {ch.class_name} • {ch.student_code}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected Child Summary */}
      {childData && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              icon={<Award className="w-6 h-6" />}
              label={`${t('navGrades')} (${t('average')})`}
              value={`${num(childData.avg_pct)}%`}
              subtext={`${childData.student.class_name} • ${pick(childData.student, 'track_kh', 'track_en')}`}
              tone="primary"
            />
            <StatCard
              icon={<CheckCircle2 className="w-6 h-6" />}
              label={t('navAttendance')}
              value={`${num(att.present)} ${t('present')}`}
              subtext={`${t('absent')}: ${num(att.absent)} • ${t('late')}: ${num(att.late)}`}
              tone={att.absent > 0 ? 'warning' : 'success'}
            />
            <StatCard
              icon={<Calendar className="w-6 h-6" />}
              label={lang === 'km' ? 'គ្រូបន្ទុកថ្នាក់' : 'Homeroom Teacher'}
              value={pick(childData.student, 'homeroom_kh', 'homeroom_en') || '-'}
              subtext={`${childData.student.room} (${childData.student.shift})`}
              tone="accent"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Child's Subject Grades */}
            <div className="card p-5 space-y-3">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Award className="w-5 h-5 text-[#1E3A8A]" />
                <span>{t('navGrades')} ({t('semester1')})</span>
              </h2>
              <SimpleBarChart
                data={(childData.scores || []).map((sc) => ({
                  label: pick(sc, 'subject_kh', 'subject_en'),
                  value: Math.round((Number(sc.score) / Number(sc.max_score || 100)) * 100),
                }))}
              />
            </div>

            {/* Child's Online Exam Results */}
            <div className="card p-5 space-y-3">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-[#16A34A]" />
                <span>{t('navResults')}</span>
              </h2>
              {!(childData.exam_attempts?.length) ? (
                <p className="text-sm text-slate-500 py-4">{t('noData')}</p>
              ) : (
                <div className="space-y-2.5">
                  {childData.exam_attempts.map((a) => (
                    <div key={a.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-bold text-sm">{pick(a, 'title_kh', 'title_en')}</p>
                        <p className="text-xs text-slate-500">{pick(a, 'subject_kh', 'subject_en')} • {formatDate(a.submitted_at)}</p>
                      </div>
                      <Badge tone={a.passed ? 'success' : 'danger'}>
                        {num(a.percentage)}%
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Child's Recent Attendance & Announcements */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card p-5 space-y-3">
              <h2 className="text-lg font-bold">{t('navAttendance')} (Recent)</h2>
              <div className="space-y-2">
                {(childData.attendance || []).slice(0, 7).map((r) => (
                  <div key={r.id} className="flex items-center justify-between text-sm py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                    <span>{formatDate(r.attendance_date, true)}</span>
                    <Badge tone={r.status === 'present' ? 'success' : r.status === 'absent' ? 'danger' : r.status === 'late' ? 'warning' : 'primary'}>
                      {t(r.status)}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>

            <div className="card p-5 space-y-3">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-[#F59E0B]" />
                <span>{t('navNews')}</span>
              </h2>
              {(childData.announcements || []).slice(0, 3).map((a) => (
                <div key={a.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="font-bold text-sm">{pick(a, 'title_kh', 'title_en')}</p>
                  <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{pick(a, 'content_kh', 'content_en')}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Message Teacher Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSendMessage} className="card p-5 space-y-3">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-[#1E3A8A]" />
            <span>{t('messageTeacher')}</span>
          </h2>
          <div>
            <label className="text-xs font-bold text-slate-500">{lang === 'km' ? 'ផ្ញើទៅកាន់' : 'Recipient'}</label>
            <select
              className="input-field mt-1"
              value={msgForm.recipient_id}
              onChange={(e) => setMsgForm({ ...msgForm, recipient_id: e.target.value })}
              required
            >
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {pick(c, 'full_name_kh', 'full_name_en')} ({t(`role_${c.role}`)})
                </option>
              ))}
            </select>
          </div>
          <input
            className="input-field"
            placeholder={lang === 'km' ? 'ប្រធានបទ (ស្រេចចិត្ត)' : 'Subject (optional)'}
            value={msgForm.subject}
            onChange={(e) => setMsgForm({ ...msgForm, subject: e.target.value })}
          />
          <textarea
            rows={4}
            className="input-field"
            placeholder={lang === 'km' ? 'សរសេរសាររបស់អ្នកនៅទីនេះ...' : 'Write your message to the teacher...'}
            value={msgForm.body}
            onChange={(e) => setMsgForm({ ...msgForm, body: e.target.value })}
            required
          />
          <button type="submit" disabled={sending} className="btn-primary w-full">
            {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
            <span>{sending ? t('loading') : t('sendMessage')}</span>
          </button>
        </form>

        <div className="card p-5 space-y-3">
          <h2 className="text-lg font-bold">{lang === 'km' ? 'ប្រអប់សារ' : 'Conversation History'}</h2>
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {messages.map((m) => {
              const isMine = m.sender_id === user?.id;
              return (
                <div
                  key={m.id}
                  className={`p-3.5 rounded-2xl text-sm ${
                    isMine
                      ? 'bg-[#1E3A8A] text-white ml-6'
                      : 'bg-slate-100 dark:bg-slate-800 mr-6'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs opacity-80 mb-1">
                    <strong>{isMine ? (lang === 'km' ? 'អ្នក' : 'You') : pick(m, 'sender_kh', 'sender_en')}</strong>
                    <span>{formatDate(m.created_at)}</span>
                  </div>
                  {m.subject && <p className="font-bold mb-1">{m.subject}</p>}
                  <p className="leading-relaxed">{m.body}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
