'use client';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { shiftMonth, monthKey } from '@jeollo/shared';

export function MonthPicker({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  const [y, m] = month.split('-');
  const isCurrent = month >= monthKey(new Date());
  return (
    <div className="inline-flex items-center gap-1">
      <button
        className="rounded-lg p-1.5 text-ink-500 hover:bg-ink-100"
        onClick={() => onChange(shiftMonth(month, -1))}
        aria-label="이전 달"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <span className="min-w-[96px] text-center text-[15px] font-bold">
        {y}년 {Number(m)}월
      </span>
      <button
        className="rounded-lg p-1.5 text-ink-500 hover:bg-ink-100 disabled:opacity-30"
        onClick={() => onChange(shiftMonth(month, 1))}
        disabled={isCurrent}
        aria-label="다음 달"
      >
        <ChevronRight className="h-5 w-5" />
      </button>
    </div>
  );
}
