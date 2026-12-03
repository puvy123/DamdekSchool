import React, { useEffect, useRef, useState } from 'react';
import { Upload, Download, X, FileSpreadsheet, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { useI18n } from '../i18n';
import { Badge, useToast } from './UI';

/**
 * Reusable bilingual Excel/CSV import modal with template download and row-level error preview.
 */
export default function FileImportModal({
  open,
  onClose,
  title,
  subtitle,
  onDownloadTemplate,
  onPreviewFile,
  onConfirm,
  columns = [],
  extraSummary,
}) {
  const { lang, num } = useI18n();
  const { showToast } = useToast();
  const fileRef = useRef(null);

  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState(null);
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setFileName('');
      setPreview(null);
      setParsing(false);
      setCommitting(false);
    }
  }, [open]);

  if (!open) return null;

  const handleFile = async (file) => {
    if (!file) return;
    setFileName(file.name);
    setParsing(true);
    try {
      const res = await onPreviewFile(file);
      setPreview(res);
    } catch (err) {
      setPreview(null);
      showToast(err.message || (lang === 'km' ? 'មិនអាចអានឯកសារបានទេ' : 'Failed to parse file'), 'error');
    } finally {
      setParsing(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleConfirm = async () => {
    if (!preview || preview.valid_count <= 0) return;
    setCommitting(true);
    try {
      await onConfirm(preview);
      onClose();
    } catch (err) {
      showToast(err.message || (lang === 'km' ? 'ការនាំចូលបរាជ័យ' : 'Import failed'), 'error');
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="card max-w-3xl w-full p-5 sm:p-6 space-y-4 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl font-extrabold flex items-center gap-2 text-[#1E3A8A] dark:text-blue-300">
              <FileSpreadsheet className="w-6 h-6 shrink-0" />
              <span>{title}</span>
            </h2>
            {subtitle && <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[44px] min-h-[44px] rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step 1: Template download + File picker */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-blue-50/60 dark:bg-blue-950/30 p-3.5 rounded-2xl border border-blue-200/70 dark:border-blue-900">
          <p className="text-sm text-slate-700 dark:text-slate-300">
            {lang === 'km'
              ? 'ទាញយកគំរូ Excel បំពេញទិន្នន័យ រួចផ្ទុកឡើង (.xlsx, .xls ឬ .csv)'
              : 'Download the Excel template, fill it in, then upload (.xlsx, .xls, or .csv)'}
          </p>
          <button type="button" onClick={onDownloadTemplate} className="btn-secondary text-sm">
            <Download className="w-4 h-4 text-[#16A34A]" />
            <span>{lang === 'km' ? 'ទាញយកគំរូ Excel' : 'Download Template'}</span>
          </button>
        </div>

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFile(e.dataTransfer.files?.[0]);
          }}
          onClick={() => !parsing && fileRef.current?.click()}
          className="border-2 border-dashed border-[#1E3A8A]/40 hover:border-[#1E3A8A] rounded-2xl p-6 text-center cursor-pointer bg-slate-50/70 dark:bg-slate-900/40 space-y-1.5 transition-colors"
        >
          {parsing ? (
            <Loader2 className="w-8 h-8 mx-auto text-[#1E3A8A] animate-spin" />
          ) : (
            <Upload className="w-8 h-8 mx-auto text-[#1E3A8A] dark:text-blue-400" />
          )}
          <p className="font-bold text-sm sm:text-base">
            {parsing
              ? (lang === 'km' ? 'កំពុងត្រួតពិនិត្យឯកសារ...' : 'Parsing spreadsheet...')
              : fileName || (lang === 'km' ? 'អូសទម្លាក់ ឬចុចជ្រើសរើសឯកសារ (.xlsx, .xls, .csv)' : 'Drag & drop or click to choose (.xlsx, .xls, .csv)')}
          </p>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            hidden
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </div>

        {/* Step 2: Preview table */}
        {preview && (
          <div className="space-y-3 overflow-hidden flex-1 flex flex-col min-h-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="success">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {lang === 'km' ? `ត្រឹមត្រូវ: ${num(preview.valid_count)}` : `Valid: ${num(preview.valid_count)}`}
              </Badge>
              <Badge tone="danger">
                <AlertCircle className="w-3.5 h-3.5" />
                {lang === 'km' ? `មានកំហុស: ${num(preview.error_count)}` : `Errors: ${num(preview.error_count)}`}
              </Badge>
              {extraSummary && extraSummary(preview)}
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-auto max-h-64">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10">
                  <tr>
                    <th className="p-2.5 font-bold">#</th>
                    {columns.map((c) => (
                      <th key={c.key} className="p-2.5 font-bold">{c.label}</th>
                    ))}
                    <th className="p-2.5 font-bold">{lang === 'km' ? 'ស្ថានភាព' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {preview.rows.map((row) => (
                    <tr
                      key={row.row_number}
                      className={row.valid ? '' : 'bg-red-50/80 dark:bg-red-950/30'}
                    >
                      <td className="p-2.5 font-mono text-xs text-slate-500">{row.row_number}</td>
                      {columns.map((c) => (
                        <td key={c.key} className="p-2.5">
                          {c.render ? c.render(row) : row[c.key]}
                        </td>
                      ))}
                      <td className="p-2.5">
                        {row.valid ? (
                          <span className="text-[#16A34A] font-semibold text-xs">✓ OK</span>
                        ) : (
                          <span className="text-[#DC2626] dark:text-red-400 font-semibold text-xs">
                            {(row.errors || []).join('; ')}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {preview.rows.length === 0 && (
                    <tr>
                      <td colSpan={columns.length + 2} className="p-4 text-center text-slate-500">
                        {lang === 'km' ? 'គ្មានជួរដេកក្នុងឯកសារទេ' : 'No rows found in file'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          <button type="button" onClick={onClose} className="btn-secondary">
            {lang === 'km' ? 'បោះបង់' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!preview || preview.valid_count <= 0 || committing}
            className="btn-primary"
          >
            {committing && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {preview
                ? (lang === 'km'
                    ? `បញ្ជាក់នាំចូល (${num(preview.valid_count)})`
                    : `Import Valid Rows (${num(preview.valid_count)})`)
                : (lang === 'km' ? 'នាំចូលទិន្នន័យ' : 'Confirm Import')}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
