import React, { useState } from 'react';
import { Settings, Globe, Moon, Hash, Send, Wifi, RefreshCw, Loader2 } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { useTheme } from '../context/ThemeContext';
import { useOffline } from '../context/OfflineContext';
import { Badge, useToast } from '../components/UI';

export default function SettingsPage() {
  const { user } = useAuth();
  const { lang, setLang, useKhmerNumerals, setUseKhmerNumerals, t, num, formatDate } = useI18n();
  const { dark, toggleDark } = useTheme();
  const { isOnline, queue, syncing, syncQueue } = useOffline();
  const { showToast } = useToast();
  const [chatId, setChatId] = useState(user?.telegram_chat_id || '');
  const [testing, setTesting] = useState(false);

  const handleTestTelegram = async () => {
    setTesting(true);
    try {
      await api.post('/notifications/test-telegram', { chat_id: chatId });
      showToast(
        lang === 'km' ? 'បានសាកល្បងផ្ញើសារ Telegram ជោគជ័យ!' : 'Telegram test notification logged/sent!',
        'success'
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <h1 className="text-2xl font-extrabold flex items-center gap-2">
        <Settings className="w-7 h-7 text-[#1E3A8A]" />
        <span>{t('navSettings')}</span>
      </h1>

      {/* Language & Khmer Numerals */}
      <div className="card p-5 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Globe className="w-6 h-6 text-[#1E3A8A]" />
            <div>
              <p className="font-bold">{t('language')}</p>
              <p className="text-sm text-slate-500">{formatDate(new Date(), true)}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setLang('km')} className={lang === 'km' ? 'btn-primary' : 'btn-secondary'}>
              ខ្មែរ
            </button>
            <button onClick={() => setLang('en')} className={lang === 'en' ? 'btn-primary' : 'btn-secondary'}>
              English
            </button>
          </div>
        </div>

        <hr className="border-slate-200 dark:border-slate-800" />

        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Hash className="w-6 h-6 text-[#F59E0B]" />
            <div>
              <p className="font-bold">{t('khmerNumerals')}</p>
              <p className="text-sm text-slate-500">Preview: {num('2026 • 85/100 • 12A')}</p>
            </div>
          </div>
          <button
            onClick={() => setUseKhmerNumerals((v) => !v)}
            className={useKhmerNumerals ? 'btn-primary' : 'btn-secondary'}
          >
            {useKhmerNumerals ? 'ON (១២៣)' : 'OFF (123)'}
          </button>
        </div>

        <hr className="border-slate-200 dark:border-slate-800" />

        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Moon className="w-6 h-6 text-[#1E3A8A]" />
            <div>
              <p className="font-bold">{t('darkMode')}</p>
              <p className="text-sm text-slate-500">
                {dark ? 'Dark theme enabled' : 'Light theme enabled'}
              </p>
            </div>
          </div>
          <button onClick={toggleDark} className={dark ? 'btn-accent' : 'btn-secondary'}>
            {dark ? 'Dark' : 'Light'}
          </button>
        </div>
      </div>

      {/* Offline Draft Sync Status */}
      <div className="card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Wifi className={`w-6 h-6 ${isOnline ? 'text-[#16A34A]' : 'text-[#EA580C]'}`} />
            <div>
              <p className="font-bold">{isOnline ? t('online') : t('offline')}</p>
              <p className="text-sm text-slate-500">
                {t('syncPending')}: {num(queue.length)}
              </p>
            </div>
          </div>
          <button onClick={syncQueue} disabled={!isOnline || !queue.length || syncing} className="btn-secondary">
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            <span>{t('syncNow')}</span>
          </button>
        </div>
      </div>

      {/* Telegram Bot Integration */}
      <div className="card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-lg flex items-center gap-2">
            <Send className="w-5 h-5 text-[#1E3A8A]" />
            <span>Telegram Bot & SMS Notifications</span>
          </h2>
          <Badge tone="success">Ready</Badge>
        </div>
        <p className="text-sm text-slate-500">
          {lang === 'km'
            ? 'បញ្ចូល Telegram Chat ID ដើម្បីទទួលដំណឹងអវត្តមាន និងសេចក្តីជូនដំណឹងសាលា។'
            : 'Enter your Telegram Chat ID to test absence alerts and school announcements.'}
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            className="input-field flex-1"
            placeholder="Telegram Chat ID (e.g. 123456789)"
            value={chatId}
            onChange={(e) => setChatId(e.target.value)}
          />
          <button onClick={handleTestTelegram} disabled={testing} className="btn-primary shrink-0">
            {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{testing ? t('loading') : t('testTelegram')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
