import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '../i18n';

/**
 * Reusable client-side pagination hook that safely clamps page bounds when filters change.
 */
export function usePagination(items = [], initialPageSize = 15) {
  const safeItems = Array.isArray(items) ? items : [];
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const totalItems = safeItems.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * pageSize;

  useEffect(() => {
    if (page !== safePage) setPage(safePage);
  }, [page, safePage]);

  const pageItems = useMemo(
    () => safeItems.slice(startIndex, startIndex + pageSize),
    [safeItems, startIndex, pageSize]
  );

  return {
    page: safePage,
    setPage,
    pageSize,
    setPageSize: (size) => {
      setPageSize(size);
      setPage(1);
    },
    totalItems,
    totalPages,
    startIndex,
    pageItems,
  };
}

function getPageNumbers(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);
  if (left > 2) pages.push('...');
  for (let p = left; p <= right; p += 1) pages.push(p);
  if (right < total - 1) pages.push('...');
  pages.push(total);
  return pages;
}

/**
 * Accessible bilingual pagination footer for tables and long lists.
 */
export default function Pagination({
  page,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 15, 20, 25, 50, 100],
  className = '',
}) {
  const { lang, num } = useI18n();
  const options = pageSizeOptions.includes(pageSize)
    ? pageSizeOptions
    : [...pageSizeOptions, pageSize].sort((a, b) => a - b);
  const minThreshold = options[0] || 10;

  if (!totalItems || totalItems <= minThreshold) return null;

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(totalItems, page * pageSize);
  const numbers = getPageNumbers(page, totalPages);

  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-sm no-print ${className}`}
    >
      <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-400">
        <span>
          {lang === 'km'
            ? `បង្ហាញ ${num(start)}–${num(end)} នៃ ${num(totalItems)}`
            : `Showing ${num(start)}–${num(end)} of ${num(totalItems)}`}
        </span>
        {onPageSizeChange && (
          <label className="inline-flex items-center gap-1.5">
            <span className="text-xs font-semibold">
              {lang === 'km' ? 'ក្នុង១ទំព័រ៖' : 'Per page:'}
            </span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              aria-label={lang === 'km' ? 'ចំនួនជួរក្នុង១ទំព័រ' : 'Rows per page'}
              className="min-h-[38px] px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 font-semibold text-xs"
            >
              {options.map((opt) => (
                <option key={opt} value={opt}>
                  {num(opt)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {totalPages > 1 && (
        <nav aria-label="Pagination" className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
            aria-label={lang === 'km' ? 'ទំព័រមុន' : 'Previous page'}
            className="min-w-[38px] min-h-[38px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center font-semibold"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          {numbers.map((item, idx) =>
            item === '...' ? (
              <span key={`dots-${idx}`} className="px-2 text-slate-400 select-none">
                ...
              </span>
            ) : (
              <button
                key={item}
                type="button"
                onClick={() => onPageChange(item)}
                aria-current={item === page ? 'page' : undefined}
                className={`min-w-[38px] min-h-[38px] px-2.5 rounded-xl text-xs font-bold transition-colors ${
                  item === page
                    ? 'bg-[#1E3A8A] text-white shadow-xs'
                    : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[#0F172A] dark:text-slate-200'
                }`}
              >
                {num(item)}
              </button>
            )
          )}

          <button
            type="button"
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages}
            aria-label={lang === 'km' ? 'ទំព័របន្ទាប់' : 'Next page'}
            className="min-w-[38px] min-h-[38px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center font-semibold"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </nav>
      )}
    </div>
  );
}
