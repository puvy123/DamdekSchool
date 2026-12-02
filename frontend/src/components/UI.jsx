import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismiss = (id) => setToasts((prev) => prev.filter((t) => t.id !== id));

  const styles = {
    success: 'bg-[#16A34A] text-white',
    error: 'bg-[#DC2626] text-white',
    warning: 'bg-[#EA580C] text-white',
    info: 'bg-[#1E3A8A] text-white',
  };

  const icons = {
    success: <CheckCircle2 className="w-5 h-5 shrink-0" />,
    error: <XCircle className="w-5 h-5 shrink-0" />,
    warning: <AlertTriangle className="w-5 h-5 shrink-0" />,
    info: <Info className="w-5 h-5 shrink-0" />,
  };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)] no-print">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-center gap-3 px-4 py-3.5 rounded-xl shadow-lg text-base font-medium ${styles[t.type] || styles.info}`}
            role="status"
          >
            {icons[t.type] || icons.info}
            <span className="flex-1">{t.message}</span>
            <button
              onClick={() => dismiss(t.id)}
              className="p-1 rounded-lg hover:bg-white/20"
              aria-label="Close notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

export function SkeletonCard({ lines = 3 }) {
  return (
    <div className="card p-5 animate-pulse space-y-3">
      <div className="h-5 bg-slate-200 dark:bg-slate-800 rounded-lg w-1/3" />
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className="h-4 bg-slate-200 dark:bg-slate-800 rounded-lg"
          style={{ width: `${90 - idx * 12}%` }}
        />
      ))}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((n) => (
          <SkeletonCard key={n} lines={2} />
        ))}
      </div>
      <SkeletonCard lines={5} />
    </div>
  );
}

export function StatCard({ icon, label, value, subtext, tone = 'primary', onClick }) {
  const toneClasses = {
    primary: 'bg-blue-50 text-[#1E3A8A] dark:bg-blue-950/60 dark:text-blue-300',
    accent: 'bg-amber-50 text-[#D97706] dark:bg-amber-950/60 dark:text-amber-300',
    success: 'bg-green-50 text-[#16A34A] dark:bg-green-950/60 dark:text-green-300',
    danger: 'bg-red-50 text-[#DC2626] dark:bg-red-950/60 dark:text-red-300',
    warning: 'bg-orange-50 text-[#EA580C] dark:bg-orange-950/60 dark:text-orange-300',
  };

  return (
    <div
      onClick={onClick}
      className={`card p-5 flex items-center gap-4 ${onClick ? 'cursor-pointer hover:border-[#1E3A8A] transition-colors' : ''}`}
    >
      <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${toneClasses[tone]}`}>
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-slate-600 dark:text-slate-400 truncate">{label}</p>
        <p className="text-2xl font-bold text-[#0F172A] dark:text-white mt-0.5">{value}</p>
        {subtext && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">{subtext}</p>}
      </div>
    </div>
  );
}

export function EmptyState({ icon, title, description, actionLabel, onAction }) {
  return (
    <div className="card p-10 text-center flex flex-col items-center justify-center gap-3">
      <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center">
        {icon}
      </div>
      <h3 className="text-lg font-bold text-[#0F172A] dark:text-white">{title}</h3>
      {description && <p className="text-slate-600 dark:text-slate-400 max-w-md">{description}</p>}
      {actionLabel && onAction && (
        <button onClick={onAction} className="btn-primary mt-2">
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ConfirmModal({ open, title, message, confirmLabel, cancelLabel, danger = false, onConfirm, onCancel }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="card max-w-md w-full p-6 space-y-4">
        <h3 className="text-xl font-bold text-[#0F172A] dark:text-white">{title}</h3>
        <p className="text-slate-600 dark:text-slate-300">{message}</p>
        <div className="flex flex-col sm:flex-row justify-end gap-3 pt-2">
          <button onClick={onCancel} className="btn-secondary">
            {cancelLabel || 'Cancel'}
          </button>
          <button onClick={onConfirm} className={danger ? 'btn-danger' : 'btn-primary'}>
            {confirmLabel || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Badge({ children, tone = 'slate' }) {
  const cls = {
    slate: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    primary: 'bg-blue-100 text-[#1E3A8A] dark:bg-blue-950 dark:text-blue-300',
    accent: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300',
    success: 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300',
    danger: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
    warning: 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300',
  };
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${cls[tone] || cls.slate}`}>
      {children}
    </span>
  );
}
