import React, { useState, useMemo } from 'react';
import { DollarSign, TrendingUp, Calendar, Percent, Layers } from 'lucide-react';
import { InteractiveUISpec } from '../../types';

interface CalculatorViewerProps {
  spec: InteractiveUISpec;
  theme: 'light' | 'dark';
}

export const CalculatorViewer: React.FC<CalculatorViewerProps> = ({ spec, theme }) => {
  const isDark = theme === 'dark';

  // Input states
  const [principal, setPrincipal] = useState<number>(spec.initialData?.principal || 10000);
  const [annualRate, setAnnualRate] = useState<number>(spec.initialData?.annualRate || 7.5);
  const [years, setYears] = useState<number>(spec.initialData?.years || 15);
  const [monthlyDeposit, setMonthlyDeposit] = useState<number>(spec.initialData?.monthlyDeposit || 300);

  // Compute compound trajectory
  const calculation = useMemo(() => {
    const r = annualRate / 100;
    const n = 12; // monthly compounding
    const yearPoints: Array<{ year: number; principalTotal: number; interestEarned: number; totalBalance: number }> = [];

    let currentBalance = principal;
    let totalInvested = principal;

    yearPoints.push({
      year: 0,
      principalTotal: principal,
      interestEarned: 0,
      totalBalance: principal
    });

    for (let y = 1; y <= years; y++) {
      for (let m = 1; m <= 12; m++) {
        currentBalance = (currentBalance + monthlyDeposit) * (1 + r / n);
        totalInvested += monthlyDeposit;
      }
      const interestEarned = Math.max(0, currentBalance - totalInvested);
      yearPoints.push({
        year: y,
        principalTotal: Math.round(totalInvested),
        interestEarned: Math.round(interestEarned),
        totalBalance: Math.round(currentBalance)
      });
    }

    const finalPoint = yearPoints[yearPoints.length - 1];
    return {
      finalBalance: finalPoint.totalBalance,
      totalDeposited: finalPoint.principalTotal,
      totalInterest: finalPoint.interestEarned,
      growthMultiple: (finalPoint.totalBalance / Math.max(1, finalPoint.principalTotal)).toFixed(2),
      yearPoints
    };
  }, [principal, annualRate, years, monthlyDeposit]);

  const maxVal = Math.max(1000, calculation.finalBalance);

  return (
    <div className="flex flex-col w-full h-full gap-5">
      {/* KPI Stat Cards (Single-level depth, clean unboxed metadata) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#080a0f] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-1">
            <span>Total Invested</span>
            <DollarSign className="w-3.5 h-3.5 text-blue-500" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            ${calculation.totalDeposited.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Principal (${principal.toLocaleString()}) + Deposits
          </div>
        </div>

        <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#080a0f] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-1">
            <span>Interest Earned</span>
            <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            ${calculation.totalInterest.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Pure compound growth
          </div>
        </div>

        <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#080a0f] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-1">
            <span>Estimated Future Value</span>
            <Layers className="w-3.5 h-3.5 text-sky-500" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400">
            ${calculation.finalBalance.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {calculation.growthMultiple}x return on capital
          </div>
        </div>
      </div>

      {/* Interactive SVG Chart Stage */}
      <div className={`relative w-full h-[260px] sm:h-[300px] p-4 rounded-2xl border ${isDark ? 'bg-[#06080d] border-white/10' : 'bg-white border-slate-200 shadow-sm'}`}>
        <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
          <span className="font-semibold text-slate-700 dark:text-slate-300">Capital Growth Over Time</span>
          <div className="flex items-center gap-4 text-[11px]">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-blue-500" />
              <span>Invested Capital</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
              <span>Total with Interest</span>
            </span>
          </div>
        </div>

        <svg viewBox="0 0 500 200" className="w-full h-[210px]" preserveAspectRatio="none">
          <defs>
            <linearGradient id="interestGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="principalGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.05" />
            </linearGradient>
          </defs>

          {/* Grid lines */}
          <line x1="0" y1="50" x2="500" y2="50" stroke={isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)"} strokeDasharray="3 3" />
          <line x1="0" y1="100" x2="500" y2="100" stroke={isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)"} strokeDasharray="3 3" />
          <line x1="0" y1="150" x2="500" y2="150" stroke={isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)"} strokeDasharray="3 3" />

          {/* Area under Total Balance Curve */}
          <path
            d={`${calculation.yearPoints.map((pt, i) => {
              const x = (i / (calculation.yearPoints.length - 1)) * 500;
              const y = 190 - (pt.totalBalance / maxVal) * 170;
              return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
            }).join(' ')} L 500 190 L 0 190 Z`}
            fill="url(#interestGrad)"
          />

          {/* Area under Principal Curve */}
          <path
            d={`${calculation.yearPoints.map((pt, i) => {
              const x = (i / (calculation.yearPoints.length - 1)) * 500;
              const y = 190 - (pt.principalTotal / maxVal) * 170;
              return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
            }).join(' ')} L 500 190 L 0 190 Z`}
            fill="url(#principalGrad)"
          />

          {/* Total Balance Curve Line */}
          <path
            d={calculation.yearPoints.map((pt, i) => {
              const x = (i / (calculation.yearPoints.length - 1)) * 500;
              const y = 190 - (pt.totalBalance / maxVal) * 170;
              return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
            }).join(' ')}
            fill="none"
            stroke="#10b981"
            strokeWidth="2.5"
          />

          {/* Principal Curve Line */}
          <path
            d={calculation.yearPoints.map((pt, i) => {
              const x = (i / (calculation.yearPoints.length - 1)) * 500;
              const y = 190 - (pt.principalTotal / maxVal) * 170;
              return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
            }).join(' ')}
            fill="none"
            stroke="#3b82f6"
            strokeWidth="2"
            strokeDasharray="4 2"
          />
        </svg>
      </div>

      {/* Input Sliders */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 rounded-xl border ${isDark ? 'bg-[#080a0f] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
        <div>
          <div className="flex justify-between text-xs font-medium mb-1.5 text-slate-600 dark:text-slate-400">
            <span>Starting Principal</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">${principal.toLocaleString()}</span>
          </div>
          <input
            type="range"
            min="1000"
            max="100000"
            step="1000"
            value={principal}
            onChange={e => setPrincipal(Number(e.target.value))}
            className="w-full accent-blue-600 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs font-medium mb-1.5 text-slate-600 dark:text-slate-400">
            <span>Monthly Deposit</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">${monthlyDeposit}</span>
          </div>
          <input
            type="range"
            min="0"
            max="2000"
            step="50"
            value={monthlyDeposit}
            onChange={e => setMonthlyDeposit(Number(e.target.value))}
            className="w-full accent-blue-600 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs font-medium mb-1.5 text-slate-600 dark:text-slate-400">
            <span>Annual Return Rate</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">{annualRate.toFixed(1)}%</span>
          </div>
          <input
            type="range"
            min="1"
            max="15"
            step="0.25"
            value={annualRate}
            onChange={e => setAnnualRate(Number(e.target.value))}
            className="w-full accent-blue-600 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs font-medium mb-1.5 text-slate-600 dark:text-slate-400">
            <span>Time Horizon</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">{years} Years</span>
          </div>
          <input
            type="range"
            min="1"
            max="40"
            step="1"
            value={years}
            onChange={e => setYears(Number(e.target.value))}
            className="w-full accent-blue-600 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
          />
        </div>
      </div>
    </div>
  );
};
