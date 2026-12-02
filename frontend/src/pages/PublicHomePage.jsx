import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Globe, Sun, Moon, LogIn, ArrowRight, BookOpen, Menu, X, User, Lock,
  Eye, EyeOff, AlertCircle, Loader2, MapPin, ExternalLink, Check,
  GraduationCap, Handshake, TrendingUp,
} from 'lucide-react';
import { useAuth, dashboardPathForUser } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { useTheme } from '../context/ThemeContext';
import { setToken } from '../api/client';
import { PORTAL_CONFIG, SCHOOL_SUBJECTS, SAMPLE_NEWS } from '../config/portalConfig';

function AngkorLineArt({ className = '' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 800 240"
      className={`pointer-events-none select-none ${className}`}
      fill="none"
    >
      <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M40 220 L760 220" />
        <path d="M75 220 L75 186 L160 186 L160 174 L215 174" />
        <path d="M725 220 L725 186 L640 186 L640 174 L585 174" />
        <path d="M165 174 L172 140 L180 112 L188 92 L195 112 L203 140 L210 174" />
        <path d="M590 174 L597 140 L605 112 L612 92 L619 112 L627 140 L634 174" />
        <path d="M215 220 L215 160 L585 160 L585 220" />
        <path d="M235 190 L565 190" />
        <path d="M268 160 L276 122 L286 88 L296 66 L306 88 L316 122 L324 160" />
        <path d="M476 160 L484 122 L494 88 L504 66 L514 88 L524 122 L532 160" />
        <path d="M358 160 L368 112 L380 70 L392 36 L400 20 L408 36 L420 70 L432 112 L442 160" fill="currentColor" fillOpacity="0.06" />
        <path d="M364 136 L436 136 M370 115 L430 115 M376 94 L424 94 M383 74 L417 74 M390 54 L410 54" />
        <path d="M372 220 L372 180 L400 163 L428 180 L428 220" />
      </g>
    </svg>
  );
}

export default function PublicHomePage() {
  const { user, refreshMe } = useAuth();
  const { lang, toggleLang } = useI18n();
  const { dark, toggleDark } = useTheme();
  const navigate = useNavigate();

  const [mobileMenu, setMobileMenu] = useState(false);

  // Portal login card state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loginError, setLoginError] = useState('');

  const km = lang === 'km';
  const T = (khText, enText) => (km ? khText : enText);

  const buildDashboardUrl = (path) => {
    const sep = path.includes('?') ? '&' : '?';
    const base = PORTAL_CONFIG.DASHBOARD_URL.replace(/\/$/, '');
    return `${base}${path}${sep}lang=${lang}`;
  };

  const goToPortalLogin = () => {
    if (user) {
      const target = dashboardPathForUser(user);
      if (PORTAL_CONFIG.DASHBOARD_URL) {
        window.location.assign(buildDashboardUrl(target));
      } else {
        navigate(`${target}?lang=${lang}`);
      }
      return;
    }
    if (PORTAL_CONFIG.DASHBOARD_URL) {
      window.location.assign(buildDashboardUrl('/login'));
    } else {
      navigate(`/login?lang=${lang}`);
    }
  };

  const handlePortalSubmit = async (e) => {
    e.preventDefault();
    setLoginError('');

    // If no Login API is configured yet, redirect cleanly to the dashboard login page (no fake login)
    if (!PORTAL_CONFIG.LOGIN_API_URL || PORTAL_CONFIG.LOGIN_API_URL === 'none') {
      goToPortalLogin();
      return;
    }

    if (!username.trim()) {
      setLoginError('សូមបញ្ចូលឈ្មោះអ្នកប្រើប្រាស់ / Please enter your username');
      return;
    }
    if (!password) {
      setLoginError('សូមបញ្ចូលពាក្យសម្ងាត់ / Please enter your password');
      return;
    }

    setSubmitting(true);
    try {
      const resp = await fetch(PORTAL_CONFIG.LOGIN_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: username.trim(), password }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.token || !data.user) {
        setLoginError('ឈ្មោះអ្នកប្រើប្រាស់ ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ / Wrong username or password');
        return;
      }

      // Store JWT securely in session/local storage (never in the URL)
      setToken(data.token);
      try {
        localStorage.setItem('salasmart_user', JSON.stringify(data.user));
      } catch {
        // Ignore storage errors
      }
      await refreshMe();

      const roleTarget = dashboardPathForUser(data.user);
      if (PORTAL_CONFIG.DASHBOARD_URL) {
        window.location.assign(buildDashboardUrl(roleTarget));
      } else {
        navigate(`${roleTarget}?lang=${lang}`);
      }
    } catch {
      setLoginError('មិនអាចភ្ជាប់ទៅប្រព័ន្ធបានទេ / Unable to connect to login service');
    } finally {
      setSubmitting(false);
    }
  };

  const navLinks = [
    { href: '#about', kh: 'អំពីសាលា', en: 'About' },
    { href: '#academics', kh: 'កម្មវិធីសិក្សា', en: 'Academics' },
    { href: '#school-year', kh: 'ឆ្នាំសិក្សា', en: 'School year' },
    { href: '#news', kh: 'ដំណឹង', en: 'News' },
    { href: '#contact', kh: 'ទំនាក់ទំនង', en: 'Contact' },
  ];

  const semester1Months = ['ខែទី១ / M1', 'ខែទី២ / M2', 'ខែទី៣ / M3', 'ខែទី៤ / M4', 'ខែទី៥ / M5'];
  const semester2Months = ['ខែទី៦ / M6', 'ខែទី៧ / M7', 'ខែទី៨ / M8', 'ខែទី៩ / M9', 'ខែទី១០ / M10'];

  return (
    <div className="min-h-screen bg-[#F7FAFF] dark:bg-slate-950 text-[#0F172A] dark:text-slate-100 overflow-x-clip">
      {/* =================================================================== */}
      {/* 1. STICKY HEADER                                                    */}
      {/* =================================================================== */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-2.5 sm:px-6 h-16 sm:h-[72px] flex items-center justify-between gap-1.5 sm:gap-2">
          {/* Logo + Khmer School Name (always Khmer) */}
          <a href="#top" className="flex items-center gap-2 min-w-0 shrink rounded-xl focus-visible:ring-2 focus-visible:ring-[#1E3A8A]">
            <img
              src={PORTAL_CONFIG.logoSrc}
              alt="វិទ្យាល័យដំដែក - DamDek High School"
              width="44"
              height="44"
              className="w-9 h-9 sm:w-11 sm:h-11 rounded-full object-contain shrink-0"
            />
            <div className="min-w-0 leading-tight">
              <span className="block font-moul text-[13px] sm:text-base text-[#1E3A8A] dark:text-blue-300 leading-[1.7] truncate">
                {PORTAL_CONFIG.khmerName}
              </span>
              <span className="hidden sm:block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                {PORTAL_CONFIG.englishName}
              </span>
            </div>
          </a>

          {/* Desktop Anchor Menu */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="min-h-[44px] px-3 inline-flex items-center rounded-xl text-sm font-semibold text-[#0F172A] dark:text-slate-200 hover:text-[#1E3A8A] dark:hover:text-blue-300 leading-[1.7] focus-visible:ring-2 focus-visible:ring-[#1E3A8A]"
              >
                {T(item.kh, item.en)}
              </a>
            ))}
          </nav>

          {/* Right Controls: Dark/Light (sm+, or in mobile drawer), EN / ខ្មែរ, Blue Login Button */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleDark}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="hidden sm:inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-[#1E3A8A] dark:text-amber-300"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={toggleLang}
              aria-label="Toggle language between Khmer and English"
              className="inline-flex items-center gap-1 min-w-[44px] min-h-[44px] px-2 sm:px-3 rounded-xl border border-[#D4A017]/60 bg-amber-50/70 dark:bg-amber-950/40 text-[#0B1F66] dark:text-amber-200 text-xs sm:text-sm font-bold"
            >
              <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#D4A017] shrink-0" aria-hidden="true" />
              <span>{km ? 'EN' : 'ខ្មែរ'}</span>
            </button>

            <button
              type="button"
              onClick={goToPortalLogin}
              className="inline-flex items-center gap-1 sm:gap-1.5 min-h-[44px] px-2.5 sm:px-4 rounded-xl bg-[#1E3A8A] hover:bg-[#2563EB] text-white font-bold text-[11px] sm:text-sm shadow-sm transition-colors whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
              <span className="leading-[1.7]">{user ? T('ផ្ទាំងគ្រប់គ្រង', 'Dashboard') : T('ចូលប្រើប្រាស់', 'Login')}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenu((v) => !v)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenu}
              className="lg:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700"
            >
              {mobileMenu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenu && (
          <nav
            aria-label="Mobile navigation"
            className="lg:hidden px-4 pb-4 pt-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1"
          >
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenu(false)}
                className="flex items-center min-h-[44px] px-3 rounded-xl font-semibold text-[#0F172A] dark:text-slate-100 leading-[1.7]"
              >
                {T(item.kh, item.en)}
              </a>
            ))}
            <button
              type="button"
              onClick={() => { toggleDark(); setMobileMenu(false); }}
              className="w-full flex items-center gap-2 min-h-[44px] px-3 rounded-xl font-semibold text-[#1E3A8A] dark:text-amber-300"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{dark ? T('ផ្ទៃភ្លឺ (Light Mode)', 'Light Mode') : T('ផ្ទៃងងឹត (Dark Mode)', 'Dark Mode')}</span>
            </button>
          </nav>
        )}
      </header>

      {/* =================================================================== */}
      {/* 2. HERO SECTION                                                     */}
      {/* =================================================================== */}
      <section
        id="top"
        className="relative overflow-hidden py-12 sm:py-20 px-4 border-b border-[#D4A017]/40"
      >
        {/* Campus Assembly Photo Background */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-cover bg-center bg-[url('/images/school-bg-mobile.webp')] md:bg-[url('/images/school-bg-desktop.webp')]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-white/60 via-[#F7FAFF]/82 to-[#F7FAFF] dark:from-slate-950/75 dark:via-slate-950/85 dark:to-slate-950"
        />

        {/* Soft Angkor Wat Line-Art Silhouette */}
        <AngkorLineArt className="absolute left-1/2 -translate-x-1/2 top-4 w-[350px] sm:w-[680px] text-white dark:text-blue-200/30 opacity-90" />

        <div className="relative z-10 max-w-4xl mx-auto text-center space-y-4 animate-hero-once">
          <img
            src={PORTAL_CONFIG.logoSrc}
            alt="វិទ្យាល័យដំដែក Logo"
            width="120"
            height="120"
            className="w-[96px] h-[96px] sm:w-[120px] sm:h-[120px] mx-auto rounded-full object-contain drop-shadow-[0_8px_20px_rgba(11,31,102,0.3)]"
          />

          {/* Always shown in Khmer */}
          <h1 className="font-moul text-3xl sm:text-5xl font-bold text-[#1E3A8A] dark:text-blue-300 leading-[1.75] py-1 drop-shadow-[0_2px_10px_rgba(255,255,255,0.9)] dark:drop-shadow-none">
            {PORTAL_CONFIG.khmerName}
          </h1>

          {/* English Name between gold diamond lines */}
          <div className="flex items-center justify-center gap-3 max-w-lg mx-auto px-2">
            <div className="flex items-center flex-1">
              <span className="w-2 h-2 rotate-45 bg-[#D4A017] shrink-0" />
              <span className="h-[1.5px] flex-1 bg-[#D4A017]" />
            </div>
            <p className="font-serifDisplay font-bold text-base sm:text-2xl text-[#0B1F66] dark:text-amber-200 whitespace-nowrap">
              {PORTAL_CONFIG.englishName}
            </p>
            <div className="flex items-center flex-1">
              <span className="h-[1.5px] flex-1 bg-[#D4A017]" />
              <span className="w-2 h-2 rotate-45 bg-[#D4A017] shrink-0" />
            </div>
          </div>

          <div className="flex items-center justify-center gap-3 w-48 mx-auto">
            <span className="h-[1.5px] flex-1 bg-[#D4A017]" />
            <BookOpen className="w-5 h-5 text-[#D4A017]" aria-hidden="true" />
            <span className="h-[1.5px] flex-1 bg-[#D4A017]" />
          </div>

          <p className="font-khmer font-bold text-base sm:text-xl text-[#0B1F66] dark:text-slate-100 leading-[1.85]">
            {PORTAL_CONFIG.motto}
          </p>

          <p className="font-khmer text-sm sm:text-base text-slate-700 dark:text-slate-300 max-w-2xl mx-auto leading-[1.85]">
            {T(
              'គ្រឹះស្ថានមធ្យមសិក្សាសាធារណៈផ្តល់ការអប់រំចាប់ពីថ្នាក់ទី៧ ដល់ថ្នាក់ទី១២ (ថ្នាក់ A–E) ក្នុងស្រុកសូទ្រនិគម ខេត្តសៀមរាប។',
              'Public secondary & high school serving Grades 7 to 12 (Classes A–E) in Sot Nikum District, Siem Reap Province.'
            )}
          </p>

          <div className="pt-3 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={goToPortalLogin}
              className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-2xl bg-gradient-to-r from-[#1E3A8A] to-[#2563EB] text-white font-bold shadow-md hover:brightness-110 transition-all inline-flex items-center justify-center gap-2 leading-[1.7]"
            >
              <span>{T('បើកប្រព័ន្ធគ្រប់គ្រងសាលា', 'Open the school portal')}</span>
              <ArrowRight className="w-5 h-5" aria-hidden="true" />
            </button>

            <a
              href="#about"
              className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-2xl bg-white/90 dark:bg-slate-900/90 border-2 border-[#D4A017] text-[#0B1F66] dark:text-amber-200 font-bold inline-flex items-center justify-center gap-2 leading-[1.7]"
            >
              <span>{T('ស្វែងយល់អំពីសាលា', 'Learn about the school')}</span>
            </a>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 3. ABOUT SECTION & THREE PILLARS                                    */}
      {/* =================================================================== */}
      <section id="about" className="py-14 sm:py-20 px-4 max-w-6xl mx-auto space-y-10">
        <div className="max-w-3xl mx-auto text-center space-y-3">
          <p className="text-xs font-extrabold uppercase tracking-widest text-[#C2410C] dark:text-amber-400">
            {T('អំពីសាលា', 'About the School')}
          </p>
          <h2 className="font-khmer text-2xl sm:text-3xl font-extrabold text-[#1E3A8A] dark:text-blue-300 leading-[1.75]">
            {T('បេសកកម្មអប់រំនៅវិទ្យាល័យដំដែក', 'Education Mission at DamDek High School')}
          </h2>
          <p className="font-khmer text-base text-slate-700 dark:text-slate-300 leading-[1.9]">
            {T(
              'វិទ្យាល័យដំដែក មានការប្តេជ្ញាចិត្តខ្ពស់ក្នុងការកសាងមូលដ្ឋានចំណេះដឹង សីលធម៌ និងសមត្ថភាពឌីជីថលសម្រាប់សិស្សានុសិស្សថ្នាក់ទី៧ ដល់ទី១២ ដោយភ្ជាប់ទំនាក់ទំនងយ៉ាងជិតស្និទ្ធរវាងគណៈគ្រប់គ្រង លោកគ្រូ អ្នកគ្រូ សិស្ស និងមាតាបិតា។',
              'DamDek High School is committed to nurturing strong academic foundations, civic values, and digital readiness for students across Grades 7 to 12, connecting administrators, teachers, students, and families together.'
            )}
          </p>
        </div>

        {/* Three Pillars (Editorial 3-column band with gold top rules, not boxy cards) */}
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
          <div className="py-6 md:px-6 space-y-2">
            <div className="w-10 h-1 bg-[#D4A017] rounded-full" />
            <div className="flex items-center gap-2.5 text-[#1E3A8A] dark:text-blue-300 pt-1">
              <GraduationCap className="w-6 h-6 shrink-0" aria-hidden="true" />
              <h3 className="font-khmer font-extrabold text-lg leading-[1.7]">គុណភាពអប់រំ</h3>
            </div>
            <p className="text-sm font-bold text-[#C2410C] dark:text-amber-300">Quality Education</p>
            <p className="font-khmer text-sm text-slate-600 dark:text-slate-300 leading-[1.85]">
              {T(
                'កម្មវិធីសិក្សាស្តង់ដារជាតិ ១៤ មុខវិជ្ជា ជាមួយការតាមដានពិន្ទុប្រចាំខែ និងប្រឡងឆមាសយ៉ាងច្បាស់លាស់។',
                'National 14-subject curriculum supported by structured monthly evaluations and semester examinations.'
              )}
            </p>
          </div>

          <div className="py-6 md:px-6 space-y-2">
            <div className="w-10 h-1 bg-[#D4A017] rounded-full" />
            <div className="flex items-center gap-2.5 text-[#1E3A8A] dark:text-blue-300 pt-1">
              <Handshake className="w-6 h-6 shrink-0" aria-hidden="true" />
              <h3 className="font-khmer font-extrabold text-lg leading-[1.7]">សហគមន៍ជាមួយគ្នា</h3>
            </div>
            <p className="text-sm font-bold text-[#C2410C] dark:text-amber-300">Together</p>
            <p className="font-khmer text-sm text-slate-600 dark:text-slate-300 leading-[1.85]">
              {T(
                'កិច្ចសហការរវាងគ្រូបន្ទុកថ្នាក់ គ្រូមុខវិជ្ជា និងអាណាព្យាបាល ដើម្បីគាំទ្រសិស្សម្នាក់ៗឱ្យរីកចម្រើន។',
                'Close collaboration among homeroom teachers, subject teachers, and parents to support every learner.'
              )}
            </p>
          </div>

          <div className="py-6 md:px-6 space-y-2">
            <div className="w-10 h-1 bg-[#D4A017] rounded-full" />
            <div className="flex items-center gap-2.5 text-[#1E3A8A] dark:text-blue-300 pt-1">
              <TrendingUp className="w-6 h-6 shrink-0" aria-hidden="true" />
              <h3 className="font-khmer font-extrabold text-lg leading-[1.7]">អភិវឌ្ឍន៍អនាគត</h3>
            </div>
            <p className="text-sm font-bold text-[#C2410C] dark:text-amber-300">Bright Future</p>
            <p className="font-khmer text-sm text-slate-600 dark:text-slate-300 leading-[1.85]">
              {T(
                'ការតម្រង់ទិសផ្នែកវិទ្យាសាស្ត្រ និងវិទ្យាសាស្ត្រសង្គមចាប់ពីថ្នាក់ទី១០ សម្រាប់ការសិក្សាថ្នាក់ឧត្តម និងអាជីព។',
                'Clear Science and Social Science pathways starting in Grade 10 to prepare for national exams and future careers.'
              )}
            </p>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 4. ACADEMICS SECTION (Grades 7-12, Classes A-E, 14 Subjects)        */}
      {/* =================================================================== */}
      <section id="academics" className="py-14 sm:py-20 px-4 bg-white dark:bg-slate-900 border-y border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left Column: Grade Structure & Departments */}
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-widest text-[#C2410C] dark:text-amber-400">
                {T('រចនាសម្ព័ន្ធការសិក្សា', 'Academic Structure')}
              </p>
              <h2 className="font-khmer text-2xl sm:text-3xl font-extrabold text-[#1E3A8A] dark:text-blue-300 leading-[1.75]">
                {T('កម្រិតថ្នាក់ទី៧–១២ និងផ្នែកសិក្សា', 'Grades 7–12 & Departments')}
              </h2>
              <p className="font-khmer text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-[1.85]">
                {T(
                  'កម្រិតថ្នាក់នីមួយៗ (ទី៧ ដល់ ទី១២) ចែកចេញជា ៥ ថ្នាក់ គឺ A, B, C, D និង E។',
                  'Each grade level (Grades 7 through 12) is organized into five classes: A, B, C, D, and E.'
                )}
              </p>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
              <div className="py-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-khmer font-extrabold text-[#0B1F66] dark:text-white leading-[1.7]">
                    {T('ថ្នាក់ទី៧ – ទី៩ (មធ្យមសិក្សាបឋមភូមិ)', 'Grades 7 – 9 (Lower Secondary)')}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    A – E
                  </span>
                </div>
                <p className="font-khmer text-sm text-slate-600 dark:text-slate-300 leading-[1.8]">
                  {T(
                    'កម្មវិធីសិក្សាទូទៅ៖ មិនមានការបែងចែកផ្នែកទេ គ្រប់ថ្នាក់សិក្សាកម្មវិធីរួមដូចគ្នា។',
                    'General curriculum — no department classification; all classes A–E follow the unified foundation curriculum.'
                  )}
                </p>
              </div>

              <div className="py-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-khmer font-extrabold text-[#1E3A8A] dark:text-blue-300 leading-[1.7]">
                    {T('ថ្នាក់ទី១០ – ទី១២៖ ផ្នែកវិទ្យាសាស្ត្រ', 'Grades 10 – 12: Science Department')}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-[#1E3A8A] dark:bg-blue-950 dark:text-blue-200">
                    A, B, C
                  </span>
                </div>
                <p className="font-khmer text-sm text-slate-600 dark:text-slate-300 leading-[1.8]">
                  {T(
                    'ថ្នាក់ A, B និង C ផ្តោតលើមុខវិជ្ជាវិទ្យាសាស្ត្រ (គណិតវិទ្យា រូបវិទ្យា គីមីវិទ្យា ជីវវិទ្យា...)។',
                    'Classes A, B, and C follow the Science track focusing on Mathematics, Physics, Chemistry, and Biology.'
                  )}
                </p>
              </div>

              <div className="py-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-khmer font-extrabold text-[#C2410C] dark:text-amber-300 leading-[1.7]">
                    {T('ថ្នាក់ទី១០ – ទី១២៖ ផ្នែកវិទ្យាសាស្ត្រសង្គម', 'Grades 10 – 12: Social Science Department')}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-[#92400E] dark:bg-amber-950 dark:text-amber-200">
                    D, E
                  </span>
                </div>
                <p className="font-khmer text-sm text-slate-600 dark:text-slate-300 leading-[1.8]">
                  {T(
                    'ថ្នាក់ D និង E ផ្តោតលើមុខវិជ្ជាវិទ្យាសាស្ត្រសង្គម (ភាសាខ្មែរ ប្រវត្តិវិទ្យា ភូមិវិទ្យា សេដ្ឋកិច្ច...)។',
                    'Classes D and E follow the Social Science track focusing on Khmer Literature, History, Geography, and Economics.'
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: 14 Subjects Lined Directory */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-baseline justify-between gap-2 border-b-2 border-[#D4A017] pb-2">
              <h3 className="font-khmer text-xl font-extrabold text-[#0B1F66] dark:text-white leading-[1.75]">
                {T('មុខវិជ្ជាសិក្សាទាំង ១៤', 'All 14 Subjects Offered')}
              </h3>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                1 – 14
              </span>
            </div>

            <ol className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 divide-y sm:divide-y-0">
              {SCHOOL_SUBJECTS.map((subj) => (
                <li
                  key={subj.no}
                  className="py-2.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="flex items-baseline gap-2.5 min-w-0">
                    <span className="font-sans text-xs font-bold text-[#D4A017] w-5 shrink-0">
                      {String(subj.no).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <p className="font-khmer font-bold text-sm text-[#0F172A] dark:text-slate-100 leading-[1.75] truncate">
                        {subj.kh}
                      </p>
                      <p className="font-sans text-xs text-slate-500 dark:text-slate-400 truncate">
                        {subj.en}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {subj.dept === 'SCI_GEN'
                      ? T('វិទ្យាសាស្ត្រ / ៧-៩', 'Science / 7–9')
                      : subj.dept === 'SOC'
                      ? T('សង្គម', 'Social')
                      : T('ទូទៅ', 'All')}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 5. SCHOOL YEAR SECTION (Semester 1 & Semester 2 Rows of Pills)      */}
      {/* =================================================================== */}
      <section id="school-year" className="py-14 sm:py-20 px-4 max-w-5xl mx-auto space-y-8">
        <div className="text-center space-y-2 max-w-2xl mx-auto">
          <p className="text-xs font-extrabold uppercase tracking-widest text-[#C2410C] dark:text-amber-400">
            {T('ប្រតិទិនសិក្សា', 'Academic Calendar')}
          </p>
          <h2 className="font-khmer text-2xl sm:text-3xl font-extrabold text-[#1E3A8A] dark:text-blue-300 leading-[1.75]">
            {T('រចនាសម្ព័ន្ធឆ្នាំសិក្សា (៥ ខែ ក្នុងមួយឆមាស)', 'School Year Cycle (Two 5-Month Semesters)')}
          </h2>
          <p className="font-khmer text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-[1.85]">
            {T(
              'ឆ្នាំសិក្សាចែកចេញជា ២ ឆមាស ដែលឆមាសនីមួយៗមាន ៥ ខែសិក្សា និងការប្រឡងឆមាសធំមួយ។',
              'Each academic year runs across two five-month semesters, each concluding with a major semester examination.'
            )}
          </p>
        </div>

        <div className="space-y-6">
          {/* Semester 1 Pill Row */}
          <div className="space-y-2.5">
            <h3 className="font-khmer font-extrabold text-base sm:text-lg text-[#0B1F66] dark:text-blue-200 leading-[1.75]">
              {T('ឆមាសទី១ (ខែទី១ – ខែទី៥ + ប្រឡងឆមាសទី១)', 'Semester 1 (Months 1–5 + Semester 1 Exam)')}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              {semester1Months.map((label, idx) => (
                <span
                  key={label}
                  className="inline-flex items-center min-h-[44px] px-4 rounded-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm font-bold text-[#1E3A8A] dark:text-blue-200 leading-[1.7]"
                >
                  {km ? label.split(' / ')[0] : `Month ${idx + 1}`}
                </span>
              ))}
              <span className="inline-flex items-center min-h-[44px] px-5 rounded-full bg-[#D4A017] text-[#0B1F66] text-sm font-extrabold shadow-xs leading-[1.7]">
                ★ {T('ប្រឡងឆមាសទី១', 'Semester 1 Exam')}
              </span>
            </div>
          </div>

          {/* Semester 2 Pill Row */}
          <div className="space-y-2.5">
            <h3 className="font-khmer font-extrabold text-base sm:text-lg text-[#0B1F66] dark:text-blue-200 leading-[1.75]">
              {T('ឆមាសទី២ (ខែទី៦ – ខែទី១០ + ប្រឡងឆមាសទី២)', 'Semester 2 (Months 6–10 + Semester 2 Exam)')}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              {semester2Months.map((label, idx) => (
                <span
                  key={label}
                  className="inline-flex items-center min-h-[44px] px-4 rounded-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm font-bold text-[#1E3A8A] dark:text-blue-200 leading-[1.7]"
                >
                  {km ? label.split(' / ')[0] : `Month ${idx + 6}`}
                </span>
              ))}
              <span className="inline-flex items-center min-h-[44px] px-5 rounded-full bg-[#C2410C] text-white text-sm font-extrabold shadow-xs leading-[1.7]">
                ★ {T('ប្រឡងឆមាសទី២', 'Semester 2 Exam')}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 6. PORTAL SECTION (Deep Navy #0B1F66 + Benefits + Live Login Card)  */}
      {/* =================================================================== */}
      <section id="portal" className="relative bg-[#0B1F66] text-white py-14 sm:py-20 px-4 border-y-4 border-[#D4A017]">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Left: Benefits */}
          <div className="lg:col-span-6 space-y-5">
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#D4A017]">
              Sala Smart • សាលាឆ្លាត
            </p>
            <h2 className="font-khmer text-2xl sm:text-4xl font-extrabold leading-[1.75]">
              {T('ចូលប្រើប្រាស់ប្រព័ន្ធសាលា Sala Smart', 'Sign In to the Sala Smart School Portal')}
            </h2>
            <p className="font-khmer text-blue-100 leading-[1.85]">
              {T(
                'ប្រព័ន្ធតែមួយសម្រាប់គណៈគ្រប់គ្រង គ្រូបង្រៀន គ្រូបន្ទុកថ្នាក់ សិស្ស និងមាតាបិតា ដើម្បីភ្ជាប់ទំនាក់ទំនងទៅផ្ទាំងគ្រប់គ្រងតាមតួនាទីនីមួយៗ។',
                'One connected portal for Administrators, Subject Teachers, Homeroom Teachers, Students, and Parents—routing each role directly to its dashboard.'
              )}
            </p>

            <ul className="space-y-3 pt-1">
              {[
                {
                  kh: 'កត់ត្រាវត្តមានប្រចាំថ្ងៃ និងជូនដំណឹងអវត្តមាន',
                  en: 'Daily attendance sheets and absence notifications',
                },
                {
                  kh: 'បញ្ចូលពិន្ទុប្រចាំខែ ប្រឡងឆមាសទី១-២ និងចំណាត់ថ្នាក់',
                  en: 'Monthly scores, Semester 1 & 2 exam results, and class rankings',
                },
                {
                  kh: 'ប្រឡងអនឡាញ និងកាលវិភាគបង្រៀនគ្មានជាន់ម៉ោង',
                  en: 'Online examinations and conflict-free class timetables',
                },
                {
                  kh: 'ច្រកមាតាបិតា និងរបាយការណ៍សិក្សាបុគ្គល',
                  en: 'Parent portal and printable individual academic reports',
                },
              ].map((b, idx) => (
                <li key={idx} className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#D4A017] text-[#0B1F66] flex items-center justify-center shrink-0 mt-0.5">
                    <Check className="w-4 h-4 stroke-[3]" aria-hidden="true" />
                  </span>
                  <span className="font-khmer text-sm sm:text-base text-blue-50 leading-[1.8]">
                    {T(b.kh, b.en)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Right: Login Card wired to existing Login API */}
          <div className="lg:col-span-6">
            <div className="rounded-3xl bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100 p-6 sm:p-8 shadow-2xl border border-white/20 space-y-5">
              <div className="space-y-1">
                <h3 className="font-khmer text-xl font-extrabold text-[#1E3A8A] dark:text-blue-300 leading-[1.7]">
                  {T('ចូលប្រព័ន្ធសាលា', 'Portal Login')}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-[1.7]">
                  {T(
                    'បញ្ចូលឈ្មោះអ្នកប្រើប្រាស់ និងពាក្យសម្ងាត់របស់អ្នក',
                    'Enter your school account username and password'
                  )}
                </p>
              </div>

              {loginError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-[#B91C1C] dark:text-red-300 text-sm font-semibold"
                >
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="leading-[1.7]">{loginError}</span>
                </div>
              )}

              <form onSubmit={handlePortalSubmit} className="space-y-4">
                <div>
                  <label htmlFor="portal-username" className="block mb-1.5">
                    <span className="font-khmer font-bold text-sm text-[#1E3A8A] dark:text-blue-300 leading-[1.7]">
                      ឈ្មោះអ្នកប្រើប្រាស់
                    </span>{' '}
                    <span className="text-xs text-slate-600 dark:text-slate-400">• Username</span>
                  </label>
                  <div className="relative flex items-center h-[56px] rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus-within:border-[#1E3A8A] focus-within:ring-2 focus-within:ring-[#1E3A8A]/25">
                    <User className="w-5 h-5 text-[#1E3A8A] dark:text-blue-300 ml-3.5 shrink-0" aria-hidden="true" />
                    <input
                      id="portal-username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      autoComplete="username"
                      placeholder="Username / Phone / ID"
                      className="w-full h-full bg-transparent px-3 text-base font-semibold focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="portal-password" className="block mb-1.5">
                    <span className="font-khmer font-bold text-sm text-[#1E3A8A] dark:text-blue-300 leading-[1.7]">
                      ពាក្យសម្ងាត់
                    </span>{' '}
                    <span className="text-xs text-slate-600 dark:text-slate-400">• Password</span>
                  </label>
                  <div className="relative flex items-center h-[56px] rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus-within:border-[#1E3A8A] focus-within:ring-2 focus-within:ring-[#1E3A8A]/25">
                    <Lock className="w-5 h-5 text-[#1E3A8A] dark:text-blue-300 ml-3.5 shrink-0" aria-hidden="true" />
                    <input
                      id="portal-password"
                      type={showPw ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      placeholder="••••••••"
                      className="w-full h-full bg-transparent px-3 text-base font-semibold focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label="Toggle password visibility"
                      aria-pressed={showPw}
                      className="min-w-[48px] h-full px-3 border-l border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center"
                    >
                      {showPw ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[56px] rounded-2xl bg-gradient-to-r from-[#1E3A8A] to-[#2563EB] text-white font-bold text-base shadow-md hover:brightness-110 transition-all flex items-center justify-center gap-2.5 disabled:opacity-60"
                >
                  {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <LogIn className="w-5 h-5" />}
                  <span className="leading-[1.7]">
                    ចូលប្រើប្រាស់ / Login
                  </span>
                </button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <a
                  href={`/login?lang=${lang}`}
                  onClick={(e) => {
                    if (!PORTAL_CONFIG.DASHBOARD_URL) {
                      e.preventDefault();
                      navigate(`/login?lang=${lang}`);
                    }
                  }}
                  className="min-h-[44px] inline-flex items-center font-semibold text-[#1E3A8A] dark:text-blue-300 hover:underline"
                >
                  {T('បើកទំព័រចូលប្រើពេញ', 'Open full login page')} →
                </a>
                {user && (
                  <button
                    type="button"
                    onClick={goToPortalLogin}
                    className="min-h-[44px] inline-flex items-center font-bold text-[#16A34A] hover:underline"
                  >
                    {T('បន្តទៅផ្ទាំងគ្រប់គ្រង', 'Continue to Dashboard')} →
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 7. NEWS SECTION (3 Sample Items + Lazy-Loaded Campus Photo)         */}
      {/* =================================================================== */}
      <section id="news" className="py-14 sm:py-20 px-4 max-w-6xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#C2410C] dark:text-amber-400">
              {T('ដំណឹង និងព្រឹត្តិការណ៍', 'News & Notices')}
            </p>
            <h2 className="font-khmer text-2xl sm:text-3xl font-extrabold text-[#1E3A8A] dark:text-blue-300 leading-[1.75]">
              {T('សេចក្តីជូនដំណឹងគំរូ', 'School Announcements (Sample)')}
            </h2>
          </div>
          <span className="inline-flex items-center px-3 py-1 rounded-full bg-orange-100 text-[#C2410C] dark:bg-orange-950/60 dark:text-orange-300 text-xs font-extrabold self-start sm:self-auto">
            {T('ទិន្នន័យគំរូ — អាចកែប្រែបានងាយស្រួល', 'Sample Items — Easy to Replace')}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Editorial list of 3 Sample news items */}
          <div className="lg:col-span-7 divide-y divide-slate-200 dark:divide-slate-800 border-b border-slate-200 dark:border-slate-800">
            {SAMPLE_NEWS.map((item) => (
              <article key={item.id} className="py-5 first:pt-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#C2410C] text-white font-bold">
                    {T(item.tagKh, item.tagEn)}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 font-medium">
                    {item.datePlaceholder}
                  </span>
                </div>
                <h3 className="font-khmer font-extrabold text-lg text-[#0B1F66] dark:text-white leading-[1.75]">
                  {T(item.titleKh, item.titleEn)}
                </h3>
                <p className="font-khmer text-sm text-slate-600 dark:text-slate-300 leading-[1.85]">
                  {T(item.summaryKh, item.summaryEn)}
                </p>
              </article>
            ))}
          </div>

          {/* Below-the-fold Lazy-Loaded Compressed Campus WebP */}
          <div className="lg:col-span-5 space-y-3">
            <img
              src="/images/school-bg-desktop.webp"
              alt="ទិដ្ឋភាពគោរពទង់ជាតិនៅវិទ្យាល័យដំដែក - DamDek High School Morning Assembly"
              loading="lazy"
              width="1600"
              height="900"
              className="w-full h-72 sm:h-80 object-cover object-center rounded-3xl border border-[#D4A017]/60 shadow-md"
            />
            <p className="font-khmer text-xs text-slate-500 dark:text-slate-400 text-center leading-[1.7]">
              {PORTAL_CONFIG.khmerName} — {PORTAL_CONFIG.englishName}
            </p>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 8. FOOTER (Address, Open in Maps, Contact Placeholders, Quick Links)*/}
      {/* =================================================================== */}
      <footer id="contact" className="bg-[#0B1F66] text-white border-t-4 border-[#D4A017] py-12 px-4">
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* School Identity & Address */}
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <img
                src={PORTAL_CONFIG.logoSrc}
                alt="វិទ្យាល័យដំដែក Logo"
                loading="lazy"
                width="52"
                height="52"
                className="w-12 h-12 rounded-full object-contain shrink-0"
              />
              <div>
                <p className="font-moul text-lg text-white leading-[1.7]">{PORTAL_CONFIG.khmerName}</p>
                <p className="font-serifDisplay text-sm text-amber-200">{PORTAL_CONFIG.englishName}</p>
              </div>
            </div>
            <div className="flex items-start gap-2 text-sm text-blue-100">
              <MapPin className="w-5 h-5 text-[#D4A017] shrink-0 mt-1" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-khmer leading-[1.75] text-white">{PORTAL_CONFIG.addressKh}</p>
                <p className="text-xs text-blue-200">{PORTAL_CONFIG.addressEn}</p>
              </div>
            </div>
            <a
              href={PORTAL_CONFIG.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/20 border border-[#D4A017]/60 text-sm font-bold text-amber-200 transition-colors"
            >
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
              <span>{T('បើកក្នុងផែនទី (Open in Maps)', 'Open in Maps')}</span>
            </a>
          </div>

          {/* Contact Placeholders (No invented numbers/emails) */}
          <div className="space-y-2.5 text-sm">
            <h3 className="font-khmer font-extrabold text-base text-[#D4A017] leading-[1.7]">
              {T('ព័ត៌មានទំនាក់ទំនង (ទិន្នន័យបំពេញបន្ថែម)', 'Contact Information (Placeholders)')}
            </h3>
            <p className="font-khmer text-blue-100 leading-[1.75]">
              {PORTAL_CONFIG.contactPlaceholders.phone}
            </p>
            <p className="font-khmer text-blue-100 leading-[1.75]">
              {PORTAL_CONFIG.contactPlaceholders.email}
            </p>
            <p className="font-khmer text-blue-100 leading-[1.75]">
              {T(PORTAL_CONFIG.contactPlaceholders.hoursKh, PORTAL_CONFIG.contactPlaceholders.hoursEn)}
            </p>
          </div>

          {/* Quick Links */}
          <div className="space-y-2">
            <h3 className="font-khmer font-extrabold text-base text-[#D4A017] leading-[1.7]">
              {T('តំណភ្ជាប់រហ័ស', 'Quick Links')}
            </h3>
            <ul className="space-y-1 text-sm">
              {navLinks.map((l) => (
                <li key={l.href}>
                  <a href={l.href} className="inline-flex items-center min-h-[44px] text-blue-100 hover:text-[#D4A017] font-semibold">
                    {T(l.kh, l.en)}
                  </a>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={goToPortalLogin}
                  className="inline-flex items-center min-h-[44px] text-amber-300 hover:text-white font-bold"
                >
                  {T('ប្រព័ន្ធសាលា (Portal Login)', 'School Portal Login')} →
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="max-w-6xl mx-auto mt-8 pt-6 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-blue-200">
          <p>© 2026 {PORTAL_CONFIG.khmerName} • {PORTAL_CONFIG.englishName}</p>
          <p>Sala Smart (សាលាឆ្លាត)</p>
        </div>
      </footer>
    </div>
  );
}
