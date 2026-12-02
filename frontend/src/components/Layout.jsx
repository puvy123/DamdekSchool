import React, { useState } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  Home, Users, CheckSquare, FileSpreadsheet, ClipboardList, BarChart3,
  Calendar, GraduationCap, Wallet, Megaphone, HeartHandshake, Settings, FileText,
  Search, Globe, Moon, Sun, LogOut, Wifi, WifiOff, RefreshCw, Menu, X, ArrowLeft,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { useTheme } from '../context/ThemeContext';
import { useOffline } from '../context/OfflineContext';
import { useToast } from './UI';
import { roleBadges } from '../utils/roles';

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const { lang, toggleLang, t, pick, num } = useI18n();
  const { dark, toggleDark } = useTheme();
  const { isOnline, queue, syncing, syncQueue } = useOffline();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const isHomeActive = location.pathname.startsWith('/dashboard');
  const [searchTerm, setSearchTerm] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const role = user?.role || 'student';
  const ALL = ['admin', 'academic_director', 'department_head', 'teacher', 'student', 'parent'];
  const STAFF = ['admin', 'academic_director', 'department_head', 'teacher'];

  const allNavItems = [
    { to: '/dashboard', icon: Home, label: t('navHome'), roles: ALL },
    { to: '/students', icon: Users, label: t('navStudents'), roles: STAFF },
    { to: '/attendance', icon: CheckSquare, label: t('navAttendance'), roles: STAFF },
    { to: '/grades', icon: FileSpreadsheet, label: t('navGrades'), roles: STAFF },
    { to: '/reports', icon: FileText, label: t('navReports'), roles: ['admin', 'academic_director', 'department_head', 'teacher', 'student'] },
    { to: '/exams', icon: ClipboardList, label: t('navExams'), roles: [...STAFF, 'student'] },
    { to: '/results', icon: BarChart3, label: t('navResults'), roles: ALL },
    { to: '/timetable', icon: Calendar, label: t('navTimetable'), roles: [...STAFF, 'student'] },
    { to: '/teachers', icon: GraduationCap, label: t('navTeachers'), roles: STAFF },
    { to: '/fees', icon: Wallet, label: t('navFees'), roles: ['admin', 'parent'] },
    { to: '/announcements', icon: Megaphone, label: t('navNews'), roles: ALL },
    { to: '/portal', icon: HeartHandshake, label: t('navPortal'), roles: ['parent', 'admin', 'teacher', 'department_head'] },
    { to: '/settings', icon: Settings, label: t('navSettings'), roles: ALL },
  ];

  const navItems = allNavItems.filter((item) => item.roles.includes(role));

  // Role-tailored Mobile Bottom Navigation (5 icons + text labels)
  const mobileBottomMap = {
    admin: ['/dashboard', '/students', '/reports', '/exams', '/settings'],
    academic_director: ['/dashboard', '/reports', '/grades', '/teachers', '/settings'],
    department_head: ['/dashboard', '/reports', '/grades', '/teachers', '/attendance'],
    teacher: ['/dashboard', '/attendance', '/grades', '/reports', '/exams'],
    student: ['/dashboard', '/exams', '/results', '/reports', '/timetable'],
    parent: ['/dashboard', '/portal', '/results', '/fees', '/announcements'],
  };
  const mobileBottomItems = (mobileBottomMap[role] || mobileBottomMap.student)
    .map((path) => allNavItems.find((i) => i.to === path))
    .filter(Boolean);

  const handleSearch = (e) => {
    e.preventDefault();
    if (!searchTerm.trim()) return;
    if (STAFF.includes(role)) {
      navigate(`/students?search=${encodeURIComponent(searchTerm.trim())}`);
    } else {
      navigate(`/exams`);
    }
    setSearchTerm('');
  };

  const handleSync = async () => {
    const res = await syncQueue();
    showToast(
      lang === 'km' ? `បានធ្វើសមកាលកម្ម ${num(res.synced)} ធាតុ!` : `Synced ${res.synced} pending items!`,
      'success'
    );
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const badges = roleBadges(user, t);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-slate-950 text-[#0F172A] dark:text-slate-100">
      {(!isOnline || queue.length > 0) && (
        <div className="bg-[#EA580C] text-white px-4 py-2 text-sm flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2 font-medium">
            {isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
            <span>{!isOnline ? t('offline') : `${t('syncPending')}: ${num(queue.length)}`}</span>
          </div>
          {isOnline && queue.length > 0 && (
            <button
              onClick={handleSync}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/20 hover:bg-white/30 font-semibold"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              <span>{t('syncNow')}</span>
            </button>
          )}
        </div>
      )}

      <header className="sticky top-0 z-30 h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 lg:px-6 flex items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
          <NavLink to="/dashboard" className="flex items-center gap-2.5 shrink-0">
            <img src="/images/school-logo.webp" alt="វិទ្យាល័យដំដែក - Sala Smart" className="w-10 h-10 rounded-full object-contain shadow-xs" />
            <div className="leading-tight">
              <div className="font-extrabold text-lg text-[#1E3A8A] dark:text-blue-400">
                {lang === 'km' ? 'វិទ្យាល័យដំដែក' : 'DamDek'}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 hidden sm:block">
                {lang === 'km' ? 'សាលាឆ្លាត • ថ្នាក់ទី៧-១២' : 'Sala Smart • Grades 7-12'}
              </div>
            </div>
          </NavLink>
        </div>

        <form onSubmit={handleSearch} className="hidden md:flex items-center flex-1 max-w-md mx-4">
          <div className="relative w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t('searchPlaceholder')}
              className="w-full min-h-[42px] pl-10 pr-4 rounded-xl bg-slate-100 dark:bg-slate-800 border border-transparent focus:border-[#1E3A8A] text-sm"
            />
          </div>
        </form>

        <div className="flex items-center gap-2">
          <NavLink
            to="/"
            className="hidden sm:inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold text-[#1E3A8A] dark:text-blue-300"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('backToWebsite')}</span>
          </NavLink>

          <button
            onClick={toggleLang}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-[#0F172A] dark:text-amber-200 font-semibold text-sm hover:bg-amber-100 transition-colors"
          >
            <Globe className="w-4 h-4 text-[#D97706]" />
            <span>{lang === 'km' ? 'EN' : 'ខ្មែរ'}</span>
          </button>

          <button
            onClick={toggleDark}
            className="hidden sm:inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium"
          >
            {dark ? <Sun className="w-4 h-4 text-[#F59E0B]" /> : <Moon className="w-4 h-4 text-[#1E3A8A]" />}
            <span className="hidden xl:inline">{dark ? 'Light' : 'Dark'}</span>
          </button>

          <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-700">
            <div className="w-9 h-9 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center font-bold text-sm">
              {(user?.full_name_en || 'U')[0]}
            </div>
            <div className="hidden lg:block leading-tight max-w-[190px]">
              <p className="text-sm font-bold truncate">{pick(user, 'full_name_kh', 'full_name_en')}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{badges.join(' • ')}</p>
            </div>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1 min-h-[44px] px-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/30 text-sm font-medium"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden xl:inline">{t('logout')}</span>
            </button>
          </div>
        </div>
      </header>

      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-slate-900/50 no-print" onClick={() => setMobileMenuOpen(false)}>
          <div
            className="w-72 max-w-[85vw] h-full bg-white dark:bg-slate-900 p-4 flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="pb-4 mb-3 border-b border-slate-200 dark:border-slate-800">
                <p className="font-bold text-lg">{pick(user, 'full_name_kh', 'full_name_en')}</p>
                <p className="text-sm text-slate-500">{badges.join(' • ')}</p>
              </div>
              <nav className="space-y-1">
                <NavLink
                  to="/"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-3 min-h-[46px] px-3.5 rounded-xl font-semibold text-[#1E3A8A] dark:text-blue-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ArrowLeft className="w-5 h-5 shrink-0" />
                  <span>{t('backToWebsite')}</span>
                </NavLink>
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={() => setMobileMenuOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-3 min-h-[46px] px-3.5 rounded-xl font-medium transition-colors ${
                          (item.to === '/dashboard' ? isHomeActive : isActive)
                            ? 'bg-[#1E3A8A] text-white'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`
                      }
                    >
                      <Icon className="w-5 h-5 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </nav>
            </div>
            <button onClick={handleLogout} className="btn-danger w-full mt-6">
              <LogOut className="w-5 h-5" />
              <span>{t('logout')}</span>
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-1 min-h-0">
        <aside className="hidden lg:flex flex-col w-60 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-3 no-print">
          <nav className="space-y-1 flex-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex items-center gap-3 min-h-[46px] px-3.5 rounded-xl font-medium transition-colors ${
                      (item.to === '/dashboard' ? isHomeActive : isActive)
                        ? 'bg-[#1E3A8A] text-white shadow-xs'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`
                  }
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="mt-4 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/50 text-xs text-amber-900 dark:text-amber-200">
            <div className="font-bold">Sala Smart • សាលាឆ្លាត</div>
            <div className="opacity-80 mt-0.5">{lang === 'km' ? 'ថ្នាក់ទី៧-១២ • ៣០ ថ្នាក់' : 'Grades 7-12 • 30 classes'}</div>
          </div>
        </aside>

        <main className="flex-1 min-w-0 p-4 lg:p-6 pb-24 lg:pb-8 max-w-7xl mx-auto w-full">
          {children}
        </main>
      </div>

      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-1 py-1.5 flex items-center justify-around no-print">
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center min-w-[60px] min-h-[48px] px-2 py-1 rounded-xl text-xs font-semibold transition-colors ${
                  (item.to === '/dashboard' ? isHomeActive : isActive)
                    ? 'text-[#1E3A8A] dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50'
                    : 'text-slate-600 dark:text-slate-400'
                }`
              }
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span className="truncate max-w-[72px]">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
