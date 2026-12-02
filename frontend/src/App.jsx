import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { I18nProvider } from './i18n';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { OfflineProvider } from './context/OfflineContext';
import { ToastProvider, PageSkeleton } from './components/UI';
import Layout from './components/Layout';

import PublicHomePage from './pages/PublicHomePage';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import StudentsPage from './pages/StudentsPage';
import AttendancePage from './pages/AttendancePage';
import GradesPage from './pages/GradesPage';
import ExamsPage from './pages/ExamsPage';
import StudentExamPage from './pages/StudentExamPage';
import ExamResultsPage from './pages/ExamResultsPage';
import TimetablePage from './pages/TimetablePage';
import TeachersPage from './pages/TeachersPage';
import FeesPage from './pages/FeesPage';
import AnnouncementsPage from './pages/AnnouncementsPage';
import ParentPortalPage from './pages/ParentPortalPage';
import SettingsPage from './pages/SettingsPage';
import ReportsPage from './pages/ReportsPage';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="p-6 max-w-5xl mx-auto">
        <PageSkeleton />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <Layout>{children}</Layout>;
}

export default function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <ToastProvider>
          <OfflineProvider>
            <AuthProvider>
              <BrowserRouter>
                <Routes>
                  <Route path="/" element={<PublicHomePage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
                  <Route path="/dashboard/:roleView" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
                  <Route path="/students" element={<ProtectedRoute><StudentsPage /></ProtectedRoute>} />
                  <Route path="/attendance" element={<ProtectedRoute><AttendancePage /></ProtectedRoute>} />
                  <Route path="/grades" element={<ProtectedRoute><GradesPage /></ProtectedRoute>} />
                  <Route path="/reports" element={<ProtectedRoute><ReportsPage /></ProtectedRoute>} />
                  <Route path="/exams" element={<ProtectedRoute><ExamsPage /></ProtectedRoute>} />
                  <Route path="/exam/:examId" element={<ProtectedRoute><StudentExamPage /></ProtectedRoute>} />
                  <Route path="/results" element={<ProtectedRoute><ExamResultsPage /></ProtectedRoute>} />
                  <Route path="/timetable" element={<ProtectedRoute><TimetablePage /></ProtectedRoute>} />
                  <Route path="/teachers" element={<ProtectedRoute><TeachersPage /></ProtectedRoute>} />
                  <Route path="/fees" element={<ProtectedRoute><FeesPage /></ProtectedRoute>} />
                  <Route path="/announcements" element={<ProtectedRoute><AnnouncementsPage /></ProtectedRoute>} />
                  <Route path="/portal" element={<ProtectedRoute><ParentPortalPage /></ProtectedRoute>} />
                  <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </BrowserRouter>
            </AuthProvider>
          </OfflineProvider>
        </ToastProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
