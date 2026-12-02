import React from 'react';
import { useI18n } from '../i18n';

/**
 * Lightweight zero-dependency horizontal/vertical BarChart (ideal for slow Cambodian mobile internet)
 */
export function SimpleBarChart({ data = [], maxValue = 100, color = '#1E3A8A', suffix = '%' }) {
  const { num } = useI18n();
  if (!data.length) return null;

  return (
    <div className="space-y-3">
      {data.map((item, idx) => {
        const val = Number(item.value || 0);
        const widthPct = Math.min(100, Math.max(4, (val / maxValue) * 100));
        return (
          <div key={idx} className="space-y-1">
            <div className="flex justify-between text-sm font-medium">
              <span className="truncate pr-2 text-slate-700 dark:text-slate-200">{item.label}</span>
              <span className="font-bold text-[#0F172A] dark:text-white shrink-0">
                {num(val)}{suffix}
              </span>
            </div>
            <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${widthPct}%`, backgroundColor: item.color || color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Lightweight responsive SVG LineChart for attendance trends and score progress
 */
export function SimpleLineChart({ data = [], maxValue = 100, color = '#16A34A', suffix = '%' }) {
  const { num } = useI18n();
  if (!data.length) return null;

  const width = 480;
  const height = 180;
  const padX = 32;
  const padY = 20;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2 - 20;

  const points = data.map((d, idx) => {
    const x = padX + (data.length === 1 ? usableW / 2 : (idx / (data.length - 1)) * usableW);
    const y = padY + usableH - (Math.min(maxValue, Math.max(0, Number(d.value || 0))) / maxValue) * usableH;
    return { x, y, ...d };
  });

  const polyline = points.map((p) => `${p.x},${p.y}`).join(' ');
  const area = `${points[0].x},${padY + usableH} ${polyline} ${points[points.length - 1].x},${padY + usableH}`;

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44 min-w-[280px]">
        {[0, 50, 100].map((v) => {
          const y = padY + usableH - (v / maxValue) * usableH;
          return (
            <g key={v}>
              <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="#CBD5E1" strokeDasharray="3 3" strokeWidth="1" />
              <text x={4} y={y + 4} fontSize="10" fill="#64748B">
                {num(v)}
              </text>
            </g>
          );
        })}
        <polygon points={area} fill={color} fillOpacity="0.12" />
        <polyline fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={polyline} />
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="5" fill={color} stroke="#fff" strokeWidth="2" />
            <text x={p.x} y={p.y - 10} textAnchor="middle" fontSize="11" fontWeight="bold" fill="#0F172A">
              {num(p.value)}{suffix}
            </text>
            <text x={p.x} y={height - 4} textAnchor="middle" fontSize="10" fill="#64748B">
              {p.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

/**
 * Big circular score indicator for Student Exam Results Page
 */
export function ScoreCircle({ score = 0, maxScore = 100, passed = true, size = 160 }) {
  const { num } = useI18n();
  const pct = maxScore > 0 ? Math.min(100, Math.round((score / maxScore) * 100)) : 0;
  const stroke = 12;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;
  const color = passed ? '#16A34A' : '#DC2626';

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="#E2E8F0"
          strokeWidth={stroke}
          fill="none"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          fill="none"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-3xl font-extrabold" style={{ color }}>
          {num(score)}/{num(maxScore)}
        </span>
        <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
          {num(pct)}%
        </span>
      </div>
    </div>
  );
}
