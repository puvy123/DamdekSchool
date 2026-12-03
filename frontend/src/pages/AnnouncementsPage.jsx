import React, { useEffect, useState } from 'react';
import { Megaphone, Plus, Calendar, Send, Trash2, Loader2 } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { PageSkeleton, Badge, useToast } from '../components/UI';

export default function AnnouncementsPage() {
  const { user } = useAuth();
  const { lang, t, pick, formatDate } = useI18n();
  const { showToast } = useToast();
  const canCreate = user?.role === 'admin' || user?.role === 'teacher';

  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [form, setForm] = useState({
    title_kh: '', title_en: '', content_kh: '', content_en: '',
    category: 'general', event_date: '', push_telegram: true,
  });

  const loadItems = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/announcements${filter ? `?category=${filter}` : ''}`);
      setItems(res.announcements || []);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadItems();
  }, [filter]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/announcements', form);
      showToast(
        form.push_telegram
          ? (lang === 'km' ? 'បានបង្ហោះ និងផ្ញើទៅ Telegram ជោគជ័យ!' : 'Published and pushed to Telegram!')
          : (lang === 'km' ? 'បានបង្ហោះសេចក្តីជូនដំណឹង!' : 'Announcement published!'),
        'success'
      );
      setShowForm(false);
      setForm({ title_kh: '', title_en: '', content_kh: '', content_en: '', category: 'general', event_date: '', push_telegram: true });
      loadItems();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    setDeletingId(id);
    try {
      await api.del(`/announcements/${id}`);
      loadItems();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setDeletingId(null);
    }
  };

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <Megaphone className="w-7 h-7 text-[#F59E0B]" />
          <span>{t('navNews')} & {lang === 'km' ? 'ប្រតិទិនសាលា' : 'School Calendar'}</span>
        </h1>
        {canCreate && (
          <button onClick={() => setShowForm(true)} className="btn-primary">
            <Plus className="w-5 h-5" />
            <span>{t('createAnnouncement')}</span>
          </button>
        )}
      </div>

      {/* Category Pills */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: '', kh: 'ទាំងអស់', en: 'All' },
          { id: 'holiday', kh: 'ថ្ងៃឈប់សម្រាកខ្មែរ', en: 'Khmer Holidays' },
          { id: 'exam', kh: 'កាលបរិច្ឆេទប្រឡង', en: 'Exam Dates' },
          { id: 'event', kh: 'ព្រឹត្តិការណ៍', en: 'Events' },
          { id: 'general', kh: 'ទូទៅ', en: 'General' },
        ].map((c) => (
          <button
            key={c.id}
            onClick={() => setFilter(c.id)}
            className={filter === c.id ? 'btn-primary' : 'btn-secondary'}
          >
            {lang === 'km' ? c.kh : c.en}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {items.map((a) => (
          <div key={a.id} className="card p-5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={a.category === 'holiday' ? 'accent' : a.category === 'exam' ? 'danger' : 'primary'}>
                  {a.category.toUpperCase()}
                </Badge>
                {a.event_date && (
                  <Badge tone="slate">
                    <Calendar className="w-3.5 h-3.5" /> {formatDate(a.event_date, true)}
                  </Badge>
                )}
                {a.push_telegram && (
                  <Badge tone="success">
                    <Send className="w-3 h-3" /> Telegram
                  </Badge>
                )}
              </div>
              {user?.role === 'admin' && (
                <button onClick={() => handleDelete(a.id)} disabled={deletingId === a.id} className="text-slate-400 hover:text-[#DC2626] p-1 disabled:opacity-50">
                  {deletingId === a.id ? <Loader2 className="w-4 h-4 animate-spin text-[#DC2626]" /> : <Trash2 className="w-4 h-4" />}
                </button>
              )}
            </div>
            <h2 className="text-xl font-bold">{pick(a, 'title_kh', 'title_en')}</h2>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{pick(a, 'content_kh', 'content_en')}</p>
          </div>
        ))}
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="card max-w-lg w-full p-6 space-y-4">
            <h3 className="text-xl font-bold">{t('createAnnouncement')}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select className="input-field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <option value="general">General</option>
                <option value="exam">Exam Date</option>
                <option value="holiday">Khmer Holiday</option>
                <option value="event">School Event</option>
              </select>
              <input type="date" className="input-field" value={form.event_date} onChange={(e) => setForm({ ...form, event_date: e.target.value })} />
            </div>
            <input className="input-field" placeholder="Title (Khmer)" value={form.title_kh} onChange={(e) => setForm({ ...form, title_kh: e.target.value })} required />
            <input className="input-field" placeholder="Title (English)" value={form.title_en} onChange={(e) => setForm({ ...form, title_en: e.target.value })} />
            <textarea className="input-field min-h-[80px]" placeholder="Details (Khmer)" value={form.content_kh} onChange={(e) => setForm({ ...form, content_kh: e.target.value })} required />
            <textarea className="input-field min-h-[80px]" placeholder="Details (English)" value={form.content_en} onChange={(e) => setForm({ ...form, content_en: e.target.value })} />
            <label className="flex items-center gap-3 p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 cursor-pointer">
              <input type="checkbox" className="w-5 h-5" checked={form.push_telegram} onChange={(e) => setForm({ ...form, push_telegram: e.target.checked })} />
              <span className="font-bold text-sm">{t('pushTelegram')}</span>
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowForm(false)} disabled={saving} className="btn-secondary">{t('cancel')}</button>
              <button type="submit" disabled={saving} className="btn-primary">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{saving ? t('loading') : t('save')}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
