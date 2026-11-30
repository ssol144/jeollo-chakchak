'use client';
import { useState } from 'react';
import {
  formatKRW,
  monthKey,
  monthRange,
  shiftMonth,
  type CategoryShare,
  type MonthlyReport,
  type SeriesPoint,
  type StatsSummaryDTO,
} from '@jeollo/shared';
import { useApi } from '@/lib/hooks';
import { Card, CardHeader } from '@/components/ui/card';
import { Empty, Segmented, Spinner } from '@/components/ui/misc';
import { MonthPicker } from '@/components/month-picker';
import { ChangeRate, Money } from '@/components/money';
import { CategoryDonut, TrendBars } from '@/components/charts';

type Unit = 'day' | 'week' | 'month' | 'year';

export default function StatsPage() {
  const [month, setMonth] = useState(monthKey(new Date()));
  const [unit, setUnit] = useState<Unit>('day');
  const [catType, setCatType] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const r = monthRange(month);
  const seriesRange =
    unit === 'month'
      ? { from: monthRange(shiftMonth(month, -11)).start, to: r.end }
      : unit === 'week'
        ? { from: monthRange(shiftMonth(month, -2)).start, to: r.end }
        : { from: r.start, to: r.end };
  const { data: summary } = useApi<StatsSummaryDTO>('/api/stats/summary', { month });
  const { data: series, loading } = useApi<SeriesPoint[]>(
    unit === 'year' ? null : '/api/stats/series',
    { unit, from: seriesRange.from.toISOString(), to: seriesRange.to.toISOString() },
  );
  const { data: yearly } = useApi<{
    months: Array<{ month: string; income: string; expense: string; savingsRate: number | null }>;
  }>(unit === 'year' ? '/api/stats/yearly' : null, { year: month.slice(0, 4) });
  const { data: cats } = useApi<CategoryShare[]>('/api/stats/categories', { month, type: catType });
  const { data: report } = useApi<MonthlyReport>('/api/stats/report', { month });

  const trend: SeriesPoint[] =
    unit === 'year'
      ? (yearly?.months ?? []).map((m) => ({ key: m.month, income: m.income, expense: m.expense }))
      : (series ?? []);
  const fmt = (k: string) =>
    unit === 'day'
      ? `${Number(k.slice(8))}일`
      : unit === 'week'
        ? `${k.slice(5).replace('-', '/')}주`
        : `${Number(k.slice(5, 7))}월`;
  const catTotal = (cats ?? []).reduce((s, c) => s + Number(c.amount), 0).toFixed(2);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="page-title">통계</h1>
        <MonthPicker month={month} onChange={setMonth} />
      </div>
      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card className="p-4">
            <p className="text-[13px] text-ink-500">수입</p>
            <Money value={summary.totals.income} className="text-lg font-extrabold text-income" />
            <p className="text-[12px] text-ink-500">
              전월 대비 <ChangeRate rate={summary.incomeChangeRate} inverse />
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-[13px] text-ink-500">지출</p>
            <Money value={summary.totals.expense} className="text-lg font-extrabold" />
            <p className="text-[12px] text-ink-500">
              전월 대비 <ChangeRate rate={summary.expenseChangeRate} />
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-[13px] text-ink-500">수입 - 지출</p>
            <Money value={summary.totals.savings} className="text-lg font-extrabold" />
          </Card>
          <Card className="p-4">
            <p className="text-[13px] text-ink-500">저축률</p>
            <p className="num text-lg font-extrabold">
              {summary.totals.savingsRate === null ? '-' : `${summary.totals.savingsRate}%`}
            </p>
            <p className="text-[12px] text-ink-500">
              지난달 {summary.previousTotals.savingsRate ?? '-'}%
            </p>
          </Card>
        </div>
      )}
      <Card>
        <CardHeader
          title="소비 추이"
          action={
            <Segmented<Unit>
              value={unit}
              onChange={setUnit}
              options={[
                { value: 'day', label: '일별' },
                { value: 'week', label: '주별' },
                { value: 'month', label: '월별' },
                { value: 'year', label: '연간' },
              ]}
            />
          }
        />
        {loading && !trend.length ? (
          <Spinner />
        ) : trend.length ? (
          <TrendBars data={trend} labelFormat={fmt} showIncome={unit !== 'day'} />
        ) : (
          <Empty title="기록이 없어요" />
        )}
        {unit === 'year' && yearly && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[420px] text-[13px]">
              <caption className="sr-only">월별 수입·지출·저축률</caption>
              <thead className="text-ink-500">
                <tr>
                  <th className="py-1 text-left font-medium">월</th>
                  <th className="text-right font-medium">수입</th>
                  <th className="text-right font-medium">지출</th>
                  <th className="text-right font-medium">저축률</th>
                </tr>
              </thead>
              <tbody>
                {yearly.months.map((m) => (
                  <tr key={m.month} className="border-t border-ink-100">
                    <td className="py-1.5">{Number(m.month.slice(5))}월</td>
                    <td className="num text-right">{formatKRW(m.income)}</td>
                    <td className="num text-right">{formatKRW(m.expense)}</td>
                    <td className="num text-right">
                      {m.savingsRate === null ? '-' : `${m.savingsRate}%`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="카테고리별"
            action={
              <Segmented
                value={catType}
                onChange={setCatType}
                options={[
                  { value: 'EXPENSE', label: '지출' },
                  { value: 'INCOME', label: '수입' },
                ]}
              />
            }
          />
          {cats?.length ? (
            <CategoryDonut categories={cats} total={catTotal} />
          ) : (
            <Empty title="기록이 없어요" />
          )}
        </Card>
        <Card>
          <CardHeader title="월간 소비 리포트" desc="이번 달 소비를 한눈에" />
          {report ? (
            <ul className="space-y-2.5 text-[14px] leading-relaxed text-ink-800">
              {report.lines.map((l, i) => (
                <li key={i} className="flex gap-2">
                  <span className="text-brand-600" aria-hidden>
                    ●
                  </span>
                  {l}
                </li>
              ))}
            </ul>
          ) : (
            <Spinner />
          )}
        </Card>
      </div>
    </div>
  );
}
