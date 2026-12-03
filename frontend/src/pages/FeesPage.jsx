import React, { useEffect, useState } from 'react';
import { Wallet, QrCode, Bell, Receipt, CheckCircle2, Printer, Loader2 } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { PageSkeleton, StatCard, Badge, useToast } from '../components/UI';
import Pagination, { usePagination } from '../components/Pagination';

const METHODS = [
  { id: 'khqr', label: 'KHQR (Bakong)', desc: 'Scan with any Cambodian banking app' },
  { id: 'aba', label: 'ABA PayWay', desc: 'ABA Mobile instant checkout' },
  { id: 'wing', label: 'Wing Bank', desc: 'Wing Money / Wing KHQR' },
  { id: 'cash', label: 'Cash at Office', desc: 'Record office cash receipt' },
];

export default function FeesPage() {
  const { user } = useAuth();
  const { lang, t, pick, num, formatDate } = useI18n();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'admin';

  const [fees, setFees] = useState([]);
  const [summary, setSummary] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [payModalFee, setPayModalFee] = useState(null);
  const [payMethod, setPayMethod] = useState('khqr');
  const [receiptFee, setReceiptFee] = useState(null);
  const [paying, setPaying] = useState(false);
  const [remindingId, setRemindingId] = useState(null);
  const feesPg = usePagination(fees, 15);

  const loadFees = async () => {
    setLoading(true);
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const res = await api.get(`/fees${qs}`);
      setFees(res.fees || []);
      setSummary(res.summary || null);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFees();
  }, [statusFilter]);

  const handlePay = async () => {
    if (!payModalFee) return;
    setPaying(true);
    try {
      const res = await api.post(`/fees/${payModalFee.id}/pay`, { payment_method: payMethod });
      showToast(
        lang === 'km'
          ? `បង់ប្រាក់ជោគជ័យ! បង្កាន់ដៃលេខ ${res.fee.receipt_number}`
          : `Payment recorded! Receipt #${res.fee.receipt_number}`,
        'success'
      );
      setPayModalFee(null);
      setReceiptFee({ ...payModalFee, ...res.fee });
      loadFees();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setPaying(false);
    }
  };

  const handleRemind = async (feeId) => {
    setRemindingId(feeId);
    try {
      await api.post(`/fees/${feeId}/remind`, {});
      showToast(lang === 'km' ? 'បានផ្ញើសាររំលឹកតាម Telegram & SMS!' : 'Reminder sent via Telegram & SMS!', 'success');
      loadFees();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setRemindingId(null);
    }
  };

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <Wallet className="w-7 h-7 text-[#1E3A8A]" />
          <span>{t('navFees')}</span>
        </h1>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field sm:w-48">
          <option value="">All Statuses</option>
          <option value="paid">Paid</option>
          <option value="pending">Pending</option>
          <option value="partial">Partial</option>
          <option value="overdue">Overdue</option>
        </select>
      </div>

      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard icon={<Wallet className="w-6 h-6" />} label={t('feesCollected')} value={`$${num(summary.total_collected)}`} subtext={`/ $${num(summary.total_billed)}`} tone="success" />
          <StatCard icon={<CheckCircle2 className="w-6 h-6" />} label="Paid Invoices" value={num(summary.paid)} tone="primary" />
          <StatCard icon={<Bell className="w-6 h-6" />} label="Pending / Overdue" value={num((summary.pending || 0) + (summary.partial || 0) + (summary.overdue || 0))} tone="warning" />
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                <th className="p-3.5 font-bold">{t('navStudents')}</th>
                <th className="p-3.5 font-bold">{lang === 'km' ? 'បរិយាយ' : 'Fee Description'}</th>
                <th className="p-3.5 font-bold text-center">{lang === 'km' ? 'ទឹកប្រាក់' : 'Amount'}</th>
                <th className="p-3.5 font-bold text-center">Status</th>
                <th className="p-3.5 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {feesPg.pageItems.map((f) => (
              <tr key={f.id}>
                <td className="p-3.5">
                  <div className="font-bold">{f.student_kh}</div>
                  <div className="text-xs text-slate-500">{f.student_en} • {f.class_name}</div>
                </td>
                <td className="p-3.5">
                  <div className="font-semibold">{pick(f, 'title_kh', 'title_en')}</div>
                  <div className="text-xs text-slate-500">Due: {formatDate(f.due_date)}</div>
                </td>
                <td className="p-3.5 text-center font-bold">
                  ${num(f.paid_amount)} / ${num(f.amount)}
                </td>
                <td className="p-3.5 text-center">
                  <Badge tone={f.status === 'paid' ? 'success' : f.status === 'overdue' ? 'danger' : 'warning'}>
                    {f.status.toUpperCase()} {f.payment_method ? `(${f.payment_method.toUpperCase()})` : ''}
                  </Badge>
                </td>
                <td className="p-3.5 text-right">
                  <div className="inline-flex gap-1.5">
                    {f.status !== 'paid' && (
                      <button onClick={() => setPayModalFee(f)} className="btn-primary min-h-[38px] px-3 py-1.5 text-xs">
                        <QrCode className="w-4 h-4" />
                        <span>{t('payNow')}</span>
                      </button>
                    )}
                    {f.receipt_number && (
                      <button onClick={() => setReceiptFee(f)} className="btn-secondary min-h-[38px] px-3 py-1.5 text-xs">
                        <Receipt className="w-4 h-4" />
                        <span>{t('receipt')}</span>
                      </button>
                    )}
                    {isAdmin && f.status !== 'paid' && (
                      <button onClick={() => handleRemind(f.id)} disabled={remindingId === f.id} className="btn-secondary min-h-[38px] px-3 py-1.5 text-xs">
                        {remindingId === f.id ? <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" /> : <Bell className="w-4 h-4 text-[#EA580C]" />}
                        <span>{remindingId === f.id ? t('loading') : t('sendReminder')}</span>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            </tbody>
          </table>
        </div>
        <Pagination
          page={feesPg.page}
          totalPages={feesPg.totalPages}
          totalItems={feesPg.totalItems}
          pageSize={feesPg.pageSize}
          onPageChange={feesPg.setPage}
          onPageSizeChange={feesPg.setPageSize}
        />
      </div>

      {/* KHQR / ABA / Wing Checkout Placeholder Modal */}
      {payModalFee && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="card max-w-md w-full p-6 space-y-4">
            <h3 className="text-xl font-bold flex items-center gap-2">
              <QrCode className="w-6 h-6 text-[#1E3A8A]" />
              <span>{t('payNow')} • ${(Number(payModalFee.amount) - Number(payModalFee.paid_amount)).toFixed(2)}</span>
            </h3>
            <p className="text-sm text-slate-500">
              {payModalFee.student_kh} ({payModalFee.student_en}) — {pick(payModalFee, 'title_kh', 'title_en')}
            </p>
            <div className="space-y-2">
              {METHODS.map((m) => (
                <label
                  key={m.id}
                  className={`p-3.5 rounded-xl border-2 flex items-center gap-3 cursor-pointer ${
                    payMethod === m.id ? 'border-[#1E3A8A] bg-blue-50 dark:bg-blue-950/40' : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <input type="radio" name="method" checked={payMethod === m.id} onChange={() => setPayMethod(m.id)} />
                  <div>
                    <div className="font-bold text-sm">{m.label}</div>
                    <div className="text-xs text-slate-500">{m.desc}</div>
                  </div>
                </label>
              ))}
            </div>
            {payMethod !== 'cash' && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 text-center space-y-2 border border-dashed border-slate-300">
                <div className="inline-block px-3 py-1 rounded bg-[#DC2626] text-white font-extrabold text-xs tracking-wider">
                  {payMethod.toUpperCase()} DEMO GATEWAY
                </div>
                <QrCode className="w-24 h-24 mx-auto text-[#0F172A] dark:text-white" />
                <p className="text-xs text-slate-500">
                  Sala Smart High School • Account: 000-123-456 (USD / KHR)
                </p>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setPayModalFee(null)} disabled={paying} className="btn-secondary">{t('cancel')}</button>
              <button onClick={handlePay} disabled={paying} className="btn-primary">
                {paying && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{paying ? t('loading') : t('confirm')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Receipt Modal */}
      {receiptFee && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="card max-w-md w-full p-6 space-y-4 bg-white text-slate-900">
            <div className="text-center border-b pb-3">
              <h3 className="text-lg font-extrabold text-[#1E3A8A]">វិទ្យាល័យ សាលាឆ្លាត (Sala Smart)</h3>
              <p className="text-sm font-bold">បង្កាន់ដៃបង់ប្រាក់ / OFFICIAL RECEIPT</p>
              <p className="text-xs font-mono text-slate-500 mt-1">{receiptFee.receipt_number}</p>
            </div>
            <div className="space-y-1.5 text-sm">
              <p><strong>Student:</strong> {receiptFee.student_kh} ({receiptFee.student_en})</p>
              <p><strong>Description:</strong> {pick(receiptFee, 'title_kh', 'title_en')}</p>
              <p><strong>Amount Paid:</strong> ${num(receiptFee.paid_amount)} USD</p>
              <p><strong>Method:</strong> {String(receiptFee.payment_method || 'cash').toUpperCase()}</p>
              <p><strong>Date:</strong> {formatDate(receiptFee.paid_at || new Date())}</p>
            </div>
            <div className="flex justify-end gap-2 no-print">
              <button onClick={() => window.print()} className="btn-secondary"><Printer className="w-4 h-4" /> Print</button>
              <button onClick={() => setReceiptFee(null)} className="btn-primary">{t('close')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
