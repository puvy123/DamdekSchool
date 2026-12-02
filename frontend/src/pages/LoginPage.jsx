import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Globe, User, Lock, Eye, EyeOff, LogIn, GraduationCap, Handshake, TrendingUp,
  MapPin, BookOpen, AlertCircle, Loader2, HelpCircle, X, CheckCircle2, ChevronDown, ArrowLeft,
} from 'lucide-react';
import { useAuth, dashboardPathForUser } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { useToast } from '../components/UI';
import { api } from '../api/client';

const DEMO_ACCOUNTS = [
  { labelKh: 'អ្នកគ្រប់គ្រងសាលា', labelEn: 'Admin', id: '012100001' },
  { labelKh: 'នាយករងបច្ចេកទេស', labelEn: 'Academic Director', id: '012100002' },
  { labelKh: 'ប្រធានផ្នែកវិទ្យាសាស្ត្រ', labelEn: 'Dept Head', id: '012110002' },
  { labelKh: 'គ្រូបន្ទុក 12A + គណិត', labelEn: 'Homeroom 12A', id: '012200001' },
  { labelKh: 'គ្រូមុខវិជ្ជាគីមី', labelEn: 'Subject Teacher', id: 'dara' },
  { labelKh: 'សិស្ស 12A', labelEn: 'Student (12A)', id: 'ST12A01' },
  { labelKh: 'មាតាបិតា (២កូន)', labelEn: 'Parent (2 Kids)', id: '012300001' },
];

/** Soft white Angkor Wat-inspired line-art temple silhouette behind the school logo */
function AngkorSilhouette() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 800 260"
      className="pointer-events-none select-none absolute left-1/2 -translate-x-1/2 top-2 w-[340px] sm:w-[620px] md:w-[740px] opacity-85"
      fill="none"
    >
      <g stroke="rgba(255,255,255,0.85)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        {/* Outer left & right galleries */}
        <path d="M40 235 L760 235" />
        <path d="M75 235 L75 198 L160 198 L160 185 L215 185" />
        <path d="M725 235 L725 198 L640 198 L640 185 L585 185" />
        {/* Left outer prang */}
        <path d="M165 185 L172 150 L180 120 L188 100 L195 120 L203 150 L210 185" />
        <path d="M174 148 L201 148 M178 132 L197 132 M182 116 L193 116" />
        {/* Right outer prang */}
        <path d="M590 185 L597 150 L605 120 L612 100 L619 120 L627 150 L634 185" />
        <path d="M599 148 L626 148 M603 132 L622 132 M607 116 L618 116" />
        {/* Main terrace */}
        <path d="M215 235 L215 170 L585 170 L585 235" />
        <path d="M235 202 L565 202" />
        {/* Left inner tower */}
        <path d="M268 170 L276 130 L286 95 L296 72 L306 95 L316 130 L324 170" />
        <path d="M277 142 L315 142 M282 122 L310 122 M287 104 L305 104 M291 88 L301 88" />
        {/* Right inner tower */}
        <path d="M476 170 L484 130 L494 95 L504 72 L514 95 L524 130 L532 170" />
        <path d="M485 142 L523 142 M490 122 L518 122 M495 104 L513 104 M499 88 L509 88" />
        {/* Central highest Angkor lotus tower */}
        <path d="M358 170 L368 120 L380 78 L392 42 L400 24 L408 42 L420 78 L432 120 L442 170" fill="rgba(255,255,255,0.14)" />
        <path d="M364 146 L436 146 M370 124 L430 124 M376 102 L424 102 M382 82 L418 82 M388 62 L412 62 M393 45 L407 45" />
        {/* Entrance portico */}
        <path d="M372 235 L372 192 L400 174 L428 192 L428 235" />
        {/* Colonnade pillars */}
        <path d="M250 202 V235 M285 202 V235 M320 202 V235 M480 202 V235 M515 202 V235 M550 202 V235" />
      </g>
    </svg>
  );
}

/** Official DamDek High School Round Emblem */
function SchoolLogoBadge() {
  return (
    <div className="relative w-[90px] h-[90px] sm:w-[120px] sm:h-[120px] mx-auto drop-shadow-[0_6px_18px_rgba(11,31,102,0.35)]">
      <img
        src="/images/school-logo.webp"
        alt="វិទ្យាល័យដំដែក - DamDek High School Logo"
        width="120"
        height="120"
        className="w-full h-full object-contain rounded-full select-none"
      />
    </div>
  );
}

/** Floating Bilingual Input Field (64px tall, label sits inside and floats cleanly on focus/value) */
function FloatingBilingualField({
  id, type = 'text', value, onChange, icon: Icon, labelKh, labelEn,
  autoComplete, error, rightElement,
}) {
  const [focused, setFocused] = useState(false);
  const floated = focused || Boolean(value);

  return (
    <div className="relative">
      <div
        className={`relative flex items-center h-[64px] rounded-2xl bg-[#F8FAFC]/95 border transition-all ${
          error
            ? 'border-[#DC2626] ring-2 ring-[#DC2626]/20'
            : focused
            ? 'border-[#1E3A8A] ring-2 ring-[#1E3A8A]/25 bg-white'
            : 'border-slate-300/90 hover:border-slate-400'
        }`}
      >
        {/* Left Dark Blue Icon */}
        <div className="pl-4 pr-3 text-[#1E3A8A] shrink-0 flex items-center justify-center">
          <Icon className="w-6 h-6" aria-hidden="true" />
        </div>

        {/* Input & Floating Bilingual Label */}
        <div className="relative flex-1 h-full min-w-0">
          <label
            htmlFor={id}
            className={`pointer-events-none absolute left-0 right-2 transition-all duration-200 select-none ${
              floated
                ? 'top-2 flex items-baseline gap-1.5 truncate'
                : 'top-1/2 -translate-y-1/2 flex flex-col justify-center'
            }`}
          >
            <span
              className={`font-khmer font-bold text-[#1E3A8A] transition-all duration-200 ${
                floated ? 'text-[11px] leading-[1.35]' : 'text-[15px] leading-[1.45]'
              }`}
            >
              {labelKh}
            </span>
            <span
              className={`font-sans font-medium text-slate-600 transition-all duration-200 ${
                floated ? 'text-[10px] leading-tight' : 'text-[12px] leading-tight'
              }`}
            >
              {labelEn}
            </span>
          </label>

          <input
            id={id}
            type={type}
            value={value}
            onChange={onChange}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            autoComplete={autoComplete}
            aria-invalid={Boolean(error)}
            className="w-full h-full bg-transparent border-0 outline-none pt-6 pb-1 pr-2 text-base font-semibold text-[#0F172A] focus:outline-none focus:ring-0 focus-visible:ring-0 focus-visible:ring-offset-0"
          />
        </div>

        {/* Optional right action (Show/Hide password toggle with thin vertical divider) */}
        {rightElement}
      </div>
    </div>
  );
}

export default function LoginPage() {
  const { user, login, idleLoggedOut, clearIdleNotice } = useAuth();
  const { lang, toggleLang } = useI18n();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({ username: '', password: '' });
  const [bannerError, setBannerError] = useState('');

  // Forgot password modal state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotId, setForgotId] = useState('');
  const [forgotSending, setForgotSending] = useState(false);
  const [forgotDoneMsg, setForgotDoneMsg] = useState('');
  const [showDemos, setShowDemos] = useState(false);

  // Redirect already-logged-in users to their role-specific dashboard
  useEffect(() => {
    if (user) {
      navigate(dashboardPathForUser(user), { replace: true });
    }
  }, [user, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    clearIdleNotice();
    setBannerError('');

    const nextErr = { username: '', password: '' };
    if (!username.trim()) {
      nextErr.username = 'សូមបញ្ចូលឈ្មោះអ្នកប្រើប្រាស់ / Please enter your username';
    }
    if (!password) {
      nextErr.password = 'សូមបញ្ចូលពាក្យសម្ងាត់ / Please enter your password';
    }
    if (nextErr.username || nextErr.password) {
      setFieldErrors(nextErr);
      setBannerError(nextErr.username || nextErr.password);
      return;
    }
    setFieldErrors({ username: '', password: '' });

    setSubmitting(true);
    try {
      const loggedIn = await login(username.trim(), password);
      showToast(
        lang === 'km'
          ? `សូមស្វាគមន៍ ${loggedIn.full_name_kh}!`
          : `Welcome, ${loggedIn.full_name_en}!`,
        'success'
      );
      navigate(dashboardPathForUser(loggedIn), { replace: true });
    } catch (err) {
      setBannerError(
        err.status === 401
          ? 'ឈ្មោះអ្នកប្រើប្រាស់ ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ / Wrong username or password'
          : err.message
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    if (!forgotId.trim()) return;
    setForgotSending(true);
    try {
      const res = await api.post('/auth/forgot-password', { identifier: forgotId.trim() });
      setForgotDoneMsg(lang === 'km' ? res.message_kh : res.message_en);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setForgotSending(false);
    }
  };

  const fillDemo = (id) => {
    setUsername(id);
    setPassword('password123');
    setFieldErrors({ username: '', password: '' });
    setBannerError('');
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-between overflow-x-hidden bg-[#DBEAFE] text-[#0F172A]">
      {/* Responsive WebP Background: centered flag assembly photo */}
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-cover bg-no-repeat bg-center bg-[url('/images/school-bg-mobile.webp')] md:bg-[url('/images/school-bg-desktop.webp')]"
      />

      {/* Light white gradient overlay in the middle so text stays crisp & readable */}
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-gradient-to-b from-white/45 via-white/75 to-white/50 pointer-events-none"
      />

      {/* Top Bar: Back to Website (left) & Language Switcher (right) */}
      <div className="fixed top-3 inset-x-3 sm:top-4 sm:inset-x-5 z-20 flex items-center justify-between gap-2 pointer-events-none">
        <Link
          to="/"
          aria-label={lang === 'km' ? 'ត្រឡប់ទៅគេហទំព័រសាលា' : 'Exit to school website'}
          className="pointer-events-auto inline-flex items-center gap-2 min-h-[48px] px-3.5 sm:px-4 rounded-full bg-white/85 backdrop-blur-md border border-white shadow-sm text-[#0B1F66] font-bold text-xs sm:text-sm hover:bg-white transition-all focus-visible:ring-2 focus-visible:ring-[#1E3A8A]"
        >
          <ArrowLeft className="w-4 h-4 text-[#1E3A8A] shrink-0" aria-hidden="true" />
          <span>{lang === 'km' ? 'ត្រឡប់ទៅគេហទំព័រ' : 'Back to Website'}</span>
        </Link>

        <button
          type="button"
          onClick={toggleLang}
          aria-label="Switch language between Khmer and English"
          className="pointer-events-auto inline-flex items-center gap-2 min-h-[48px] px-3.5 sm:px-4 rounded-full bg-white/85 backdrop-blur-md border border-white shadow-sm text-[#0B1F66] font-bold text-xs sm:text-sm hover:bg-white transition-all focus-visible:ring-2 focus-visible:ring-[#1E3A8A]"
        >
          <Globe className="w-4 h-4 text-[#D4A017] shrink-0" aria-hidden="true" />
          <span>{lang === 'km' ? 'ខ្មែរ / EN' : 'EN / ខ្មែរ'}</span>
        </button>
      </div>

      {/* Main Centered Content */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-3 sm:px-6 pt-16 sm:pt-5 pb-3">
        {/* Centered Header with Soft White Angkor Wat Line-Art Silhouette behind logo */}
        <header className="relative w-full max-w-[760px] text-center pt-1 pb-3 sm:pb-4">
          <AngkorSilhouette />

          <div className="relative z-10 flex flex-col items-center">
            {/* 1. Round School Logo (90px mobile / 112px desktop) */}
            <SchoolLogoBadge />

            {/* 2. Khmer School Name */}
            <h1 className="mt-1.5 sm:mt-2 font-moul text-3xl sm:text-[42px] font-bold text-[#1E3A8A] leading-[1.55] py-0.5 drop-shadow-[0_2px_10px_rgba(255,255,255,0.95)]">
              វិទ្យាល័យដំដែក
            </h1>

            {/* 3. English Name between two gold horizontal lines with diamond ends */}
            <div className="flex items-center justify-center gap-2.5 sm:gap-3.5 w-full max-w-[540px] px-2">
              <div className="flex items-center flex-1">
                <span className="w-2 h-2 rotate-45 bg-[#D4A017] shrink-0" />
                <span className="h-[1.5px] flex-1 bg-[#D4A017]" />
              </div>
              <p className="font-serifDisplay font-bold text-base sm:text-xl text-[#0B1F66] tracking-wide whitespace-nowrap drop-shadow-[0_1px_6px_rgba(255,255,255,0.95)]">
                DamDek High School
              </p>
              <div className="flex items-center flex-1">
                <span className="h-[1.5px] flex-1 bg-[#D4A017]" />
                <span className="w-2 h-2 rotate-45 bg-[#D4A017] shrink-0" />
              </div>
            </div>

            {/* 4. Centered Gold Open-Book Icon with thin gold lines on both sides */}
            <div className="flex items-center justify-center gap-3 w-44 sm:w-56 my-1.5">
              <span className="h-[1.5px] flex-1 bg-[#D4A017]" />
              <BookOpen className="w-5 h-5 sm:w-6 sm:h-6 text-[#D4A017] shrink-0 drop-shadow-[0_1px_3px_rgba(255,255,255,0.9)]" aria-hidden="true" />
              <span className="h-[1.5px] flex-1 bg-[#D4A017]" />
            </div>

            {/* 5. Khmer Motto */}
            <p className="font-khmer font-bold text-sm sm:text-base text-[#0B1F66] leading-[1.8] px-2 drop-shadow-[0_1px_6px_rgba(255,255,255,0.95)]">
              “ចំណេះដឹង គឺជាអនាគតដ៏ភ្លឺស្វាង”
            </p>
          </div>
        </header>

        {/* Glassmorphism Login Card (92% mobile width, max 700px desktop, rgba(255,255,255,0.8)) */}
        <section
          aria-label="Login form"
          className="w-[92%] sm:w-full max-w-[700px] rounded-3xl bg-white/80 backdrop-blur-md border border-white/85 shadow-[0_20px_50px_rgba(11,31,102,0.18)] p-4 sm:px-8 sm:py-6 space-y-3.5"
        >
          {/* Inactivity Auto-Logout Notice */}
          {idleLoggedOut && (
            <div
              role="status"
              className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-amber-50/95 border border-amber-300 text-[#92400E] text-sm font-semibold"
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#D97706]" aria-hidden="true" />
              <div>
                <p className="font-khmer leading-[1.7]">សម័យប្រើប្រាស់ត្រូវបានចាកចេញដោយស្វ័យប្រវត្តិដោយសារមិនមានសកម្មភាព</p>
                <p className="text-xs font-medium">Logged out automatically due to inactivity. Please log in again.</p>
              </div>
            </div>
          )}

          {/* Validation / Auth Error Banner */}
          {bannerError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-red-50/95 border border-red-300 text-[#B91C1C] text-sm font-semibold"
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#DC2626]" aria-hidden="true" />
              <span className="leading-[1.7]">{bannerError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Field 1: Username */}
            <FloatingBilingualField
              id="login-username"
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (fieldErrors.username) setFieldErrors((f) => ({ ...f, username: '' }));
              }}
              icon={User}
              labelKh="ឈ្មោះអ្នកប្រើប្រាស់"
              labelEn="Username"
              autoComplete="username"
              error={fieldErrors.username}
            />

            {/* Field 2: Password with vertical divider + Show/Hide Eye button */}
            <FloatingBilingualField
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) setFieldErrors((f) => ({ ...f, password: '' }));
              }}
              icon={Lock}
              labelKh="ពាក្យសម្ងាត់"
              labelEn="Password"
              autoComplete="current-password"
              error={fieldErrors.password}
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label="Toggle visibility"
                  aria-pressed={showPassword}
                  className="h-[48px] min-w-[56px] px-3 mr-1 border-l border-slate-300/80 text-slate-600 hover:text-[#1E3A8A] flex items-center justify-center rounded-r-xl focus-visible:ring-2 focus-visible:ring-[#1E3A8A]"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              }
            />

            {/* Submit Login Button (64px height, #1D4ED8 -> #2563EB gradient) */}
            <button
              type="submit"
              disabled={submitting}
              className="w-full h-[64px] min-h-[64px] rounded-2xl bg-gradient-to-r from-[#1D4ED8] to-[#2563EB] text-white shadow-md hover:brightness-110 hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0 transition-all duration-200 flex items-center justify-center gap-3 px-6 disabled:opacity-60 disabled:cursor-not-allowed disabled:transform-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1E3A8A]"
            >
              {submitting ? (
                <Loader2 className="w-6 h-6 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <LogIn className="w-6 h-6 shrink-0" aria-hidden="true" />
              )}
              <span className="flex flex-col items-center leading-tight">
                <span className="font-khmer font-bold text-lg leading-[1.45]">ចូលប្រើប្រាស់</span>
                <span className="font-sans text-xs font-medium text-blue-100">Login</span>
              </span>
            </button>
          </form>

          {/* Forgot Password & Subtle Demo Accounts Helper */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => { setForgotDoneMsg(''); setForgotId(username); setForgotOpen(true); }}
              className="min-h-[48px] px-2 inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1E3A8A] hover:underline focus-visible:ring-2 focus-visible:ring-[#1E3A8A] rounded-xl"
            >
              <HelpCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>ភ្លេចពាក្យសម្ងាត់? / Forgot password?</span>
            </button>

            <button
              type="button"
              onClick={() => setShowDemos((v) => !v)}
              className="min-h-[48px] px-2.5 inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-[#1E3A8A] rounded-xl"
            >
              <span>គណនីសាកល្បង / Demo</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${showDemos ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {showDemos && (
            <div className="p-3 rounded-2xl bg-white/75 border border-slate-200 space-y-2">
              <p className="text-xs font-semibold text-slate-600">
                Password: <code className="font-mono font-bold text-[#1E3A8A]">password123</code>
              </p>
              <div className="flex flex-wrap gap-1.5">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => fillDemo(acc.id)}
                    className="min-h-[40px] px-2.5 py-1 rounded-xl border border-slate-300 bg-white hover:border-[#1E3A8A] hover:bg-blue-50 text-xs font-semibold text-[#0F172A] transition-colors"
                  >
                    {lang === 'km' ? acc.labelKh : acc.labelEn} ({acc.id})
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Thin Divider + 3 Feature Items in One Row */}
          <div className="pt-2.5 border-t border-slate-300/80">
            <div className="grid grid-cols-3 divide-x divide-slate-300/80 text-center">
              <div className="px-0.5 sm:px-3 flex flex-col items-center justify-center gap-0.5">
                <GraduationCap className="w-5 h-5 sm:w-7 sm:h-7 text-[#1E3A8A]" aria-hidden="true" />
                <p className="font-khmer font-bold text-[10px] sm:text-sm text-[#1E3A8A] leading-[1.6] whitespace-nowrap">
                  គុណភាពអប់រំ
                </p>
                <p className="font-sans text-[9.5px] sm:text-xs font-medium text-slate-600 leading-tight">
                  Quality Education
                </p>
              </div>

              <div className="px-0.5 sm:px-3 flex flex-col items-center justify-center gap-0.5">
                <Handshake className="w-5 h-5 sm:w-7 sm:h-7 text-[#1E3A8A]" aria-hidden="true" />
                <p className="font-khmer font-bold text-[10px] sm:text-sm text-[#1E3A8A] leading-[1.6] whitespace-nowrap">
                  សហគមន៍ជាមួយគ្នា
                </p>
                <p className="font-sans text-[9.5px] sm:text-xs font-medium text-slate-600 leading-tight">
                  Together
                </p>
              </div>

              <div className="px-0.5 sm:px-3 flex flex-col items-center justify-center gap-0.5">
                <TrendingUp className="w-5 h-5 sm:w-7 sm:h-7 text-[#1E3A8A]" aria-hidden="true" />
                <p className="font-khmer font-bold text-[10px] sm:text-sm text-[#1E3A8A] leading-[1.6] whitespace-nowrap">
                  អភិវឌ្ឍន៍អនាគត
                </p>
                <p className="font-sans text-[9.5px] sm:text-xs font-medium text-slate-600 leading-tight">
                  Bright Future
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Bottom Wavy Deep Blue Footer (#0B1F66) with Gold Curved Line (#D4A017) + Centered Address Pill */}
      <footer className="relative z-10 mt-auto pt-2">
        {/* Centered Dark Navy Address Pill */}
        <div className="relative z-20 flex justify-center px-3 -mb-4 sm:-mb-5">
          <div className="inline-flex items-center gap-2.5 max-w-[95%] sm:max-w-2xl px-4 sm:px-6 py-2 rounded-full bg-[#0B1F66] text-white border border-[#D4A017]/60 shadow-lg text-center sm:text-left">
            <MapPin className="w-5 h-5 text-[#D4A017] shrink-0" aria-hidden="true" />
            <div className="leading-snug">
              <p className="font-khmer font-semibold text-xs sm:text-sm text-white leading-[1.65]">
                ភូមិដំដែក ឃុំដំដែក ស្រុកសូទ្រនិគម ខេត្តសៀមរាប
              </p>
              <p className="font-sans text-[10px] sm:text-xs text-blue-100">
                Prek Damdeak Village, Damdeak Commune, Sot Nikum District, Siem Reap Province
              </p>
            </div>
          </div>
        </div>

        {/* Wavy Deep Blue Shape + Gold Curved Line */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 90"
          preserveAspectRatio="none"
          className="w-full h-11 sm:h-12 block"
        >
          <path
            d="M0,36 C320,86 580,2 940,34 C1180,55 1330,22 1440,30 L1440,90 L0,90 Z"
            fill="#0B1F66"
          />
          <path
            d="M0,36 C320,86 580,2 940,34 C1180,55 1330,22 1440,30"
            fill="none"
            stroke="#D4A017"
            strokeWidth="3.5"
          />
        </svg>
      </footer>

      {/* Forgot Password Modal */}
      {forgotOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-title"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4 text-[#0F172A]">
            <div className="flex items-center justify-between">
              <h2 id="forgot-title" className="text-lg font-bold text-[#1E3A8A]">
                ភ្លេចពាក្យសម្ងាត់? / Forgot Password?
              </h2>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                aria-label="Close dialog"
                className="min-w-[48px] min-h-[48px] rounded-xl flex items-center justify-center hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {forgotDoneMsg ? (
              <div className="space-y-4">
                <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-green-50 border border-green-200 text-[#15803D] text-sm font-semibold">
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                  <span className="leading-[1.7]">{forgotDoneMsg}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setForgotOpen(false)}
                  className="w-full min-h-[48px] rounded-xl bg-[#1E3A8A] text-white font-bold"
                >
                  យល់ព្រម / Close
                </button>
              </div>
            ) : (
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <p className="text-sm text-slate-600 leading-[1.7]">
                  សូមបញ្ចូលឈ្មោះអ្នកប្រើប្រាស់ ឬអត្តលេខសិស្ស ដើម្បីផ្ញើសំណើទៅរដ្ឋបាលសាលាជួយកំណត់ពាក្យសម្ងាត់ឡើងវិញ។
                  <br />
                  <span className="text-xs text-slate-500">
                    Enter your username, phone, or student ID to notify the School Administrator.
                  </span>
                </p>
                <input
                  type="text"
                  required
                  value={forgotId}
                  onChange={(e) => setForgotId(e.target.value)}
                  placeholder="ឈ្មោះអ្នកប្រើប្រាស់ / Username or ID"
                  className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 text-base"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setForgotOpen(false)}
                    className="min-h-[48px] px-4 rounded-xl border border-slate-300 font-semibold"
                  >
                    បោះបង់ / Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={forgotSending}
                    className="min-h-[48px] px-5 rounded-xl bg-[#1E3A8A] text-white font-bold disabled:opacity-60"
                  >
                    {forgotSending ? '...' : 'ផ្ញើសំណើ / Send Request'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
