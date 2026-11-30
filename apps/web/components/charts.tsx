'use client';
/**
 * 차트 규칙 (dataviz 가이드 적용)
 * - 범주 색은 고정 순서 6색 + '기타'(회색), 색만으로 구분하지 않도록 항상 이름·금액·비율을 함께 표시
 * - 수입/지출 2계열: 수입=초록, 지출=빨강 (검증 통과), 범례 표시, 툴팁 제공, 축은 한 개
 */
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatKRW, formatKRWShort, type CategoryShare, type SeriesPoint } from '@jeollo/shared';
import { chartOther, chartPalette, colors } from '@jeollo/ui';

export function groupTop(
  categories: CategoryShare[],
  n = 6,
): Array<CategoryShare & { color: string }> {
  const top = categories
    .slice(0, categories.length > n ? n - 1 : n)
    .map((c, i) => ({ ...c, color: chartPalette[i] }));
  if (categories.length > n) {
    const rest = categories.slice(n - 1);
    const amount = rest.reduce((s, c) => s + Number(c.amount), 0);
    top.push({
      categoryId: null,
      categoryName: `기타 ${rest.length}개`,
      amount: amount.toFixed(2),
      ratio: Number(rest.reduce((s, c) => s + c.ratio, 0).toFixed(1)),
      count: rest.reduce((s, c) => s + c.count, 0),
      color: chartOther,
    });
  }
  return top;
}

export function CategoryDonut({
  categories,
  total,
}: {
  categories: CategoryShare[];
  total: string;
}) {
  const data = groupTop(categories);
  const pieData = data.map((d) => ({
    name: d.categoryName,
    value: Number(d.amount),
    color: d.color,
  }));
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative h-40 w-40 shrink-0">
        <ResponsiveContainer>
          <PieChart>
            <Pie
              data={pieData}
              dataKey="value"
              nameKey="name"
              innerRadius={52}
              outerRadius={76}
              paddingAngle={2}
              stroke="#fff"
              strokeWidth={2}
              isAnimationActive={false}
            >
              {pieData.map((d) => (
                <Cell key={d.name} fill={d.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(v, name) => [formatKRW(Number(v)), String(name)]}
              contentStyle={{
                borderRadius: 12,
                border: 'none',
                boxShadow: '0 4px 16px rgba(0,0,0,.12)',
                fontSize: 13,
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[11px] text-ink-500">총지출</span>
          <span className="num text-[13px] font-bold">{formatKRWShort(total)}원</span>
        </div>
      </div>
      <ul className="w-full space-y-2" aria-label="카테고리별 지출">
        {data.map((d) => (
          <li key={d.categoryName} className="flex items-center gap-2 text-[13px]">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-sm"
              style={{ background: d.color }}
              aria-hidden
            />
            <span className="flex-1 truncate text-ink-700">{d.categoryName}</span>
            <span className="num text-ink-500">{d.ratio}%</span>
            <span className="num w-24 text-right font-semibold text-ink-900">
              {formatKRW(d.amount)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const tooltipStyle = {
  borderRadius: 12,
  border: 'none',
  boxShadow: '0 4px 16px rgba(0,0,0,.12)',
  fontSize: 13,
};

export function TrendBars({
  data,
  labelFormat,
  showIncome = true,
}: {
  data: SeriesPoint[];
  labelFormat: (key: string) => string;
  showIncome?: boolean;
}) {
  const rows = data.map((d) => ({
    key: labelFormat(d.key),
    수입: Number(d.income),
    지출: Number(d.expense),
  }));
  return (
    <div>
      <div className="mb-2 flex gap-3 text-[12px] text-ink-600" aria-hidden>
        {showIncome && (
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: colors.income }} /> 수입
          </span>
        )}
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: colors.expense }} /> 지출
        </span>
      </div>
      <div className="h-56 w-full">
        <ResponsiveContainer>
          <BarChart data={rows} barGap={2} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="#EEF0F2" />
            <XAxis
              dataKey="key"
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: '#6B7684' }}
              interval="preserveStartEnd"
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={44}
              tick={{ fontSize: 11, fill: '#8B95A1' }}
              tickFormatter={(v) => formatKRWShort(v)}
            />
            <Tooltip
              formatter={(v, n) => [formatKRW(Number(v)), String(n)]}
              contentStyle={tooltipStyle}
              cursor={{ fill: 'rgba(14,143,106,0.06)' }}
            />
            {showIncome && (
              <Bar dataKey="수입" fill={colors.income} radius={[4, 4, 0, 0]} maxBarSize={18} />
            )}
            <Bar dataKey="지출" fill={colors.expense} radius={[4, 4, 0, 0]} maxBarSize={18} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
