import { useState } from 'react';
import { Text, View } from 'react-native';
import {
  formatKRW,
  formatKRWShort,
  monthKey,
  monthRange,
  shiftMonth,
  type CategoryShare,
  type MonthlyReport,
  type SeriesPoint,
  type StatsSummaryDTO,
} from '@jeollo/shared';
import { chartPalette } from '@jeollo/ui';
import { useApi } from '../../src/lib/hooks';
import { Card, Empty, Loading, Money, Screen, Segmented, s } from '../../src/components/ui';
import { t } from '../../src/theme';

/** 간단한 세로 막대 차트 (지출 1계열, 단일 축) - 값 라벨은 최대값에만 표시 */
function Bars({ data, label }: { data: SeriesPoint[]; label: (k: string) => string }) {
  const max = Math.max(1, ...data.map((d) => Number(d.expense)));
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'flex-end', height: 140, gap: 2 }}
      accessibilityLabel="기간별 지출 막대 차트"
    >
      {data.map((d) => (
        <View
          key={d.key}
          style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}
        >
          <View
            style={{
              width: '70%',
              maxWidth: 18,
              height: `${(Number(d.expense) / max) * 100}%`,
              minHeight: Number(d.expense) > 0 ? 2 : 0,
              backgroundColor: t.expense,
              borderTopLeftRadius: 4,
              borderTopRightRadius: 4,
            }}
          />
          {data.length <= 12 && (
            <Text style={{ fontSize: 9, color: t.sub, marginTop: 2 }}>{label(d.key)}</Text>
          )}
        </View>
      ))}
    </View>
  );
}

export default function Stats() {
  const [month, setMonth] = useState(monthKey(new Date()));
  const [unit, setUnit] = useState<'day' | 'week' | 'month'>('month');
  const r = monthRange(month);
  const from =
    unit === 'month'
      ? monthRange(shiftMonth(month, -5)).start
      : unit === 'week'
        ? monthRange(shiftMonth(month, -2)).start
        : r.start;
  const { data: sum, reload } = useApi<StatsSummaryDTO>('/api/stats/summary', { month });
  const { data: series } = useApi<SeriesPoint[]>('/api/stats/series', {
    unit,
    from: from.toISOString(),
    to: r.end.toISOString(),
  });
  const { data: cats } = useApi<CategoryShare[]>('/api/stats/categories', { month });
  const { data: report } = useApi<MonthlyReport>('/api/stats/report', { month });
  return (
    <Screen onRefresh={reload}>
      <View
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 }}
      >
        <Text
          style={{ fontSize: 22, color: t.sub }}
          onPress={() => setMonth(shiftMonth(month, -1))}
        >
          ‹
        </Text>
        <Text style={{ fontWeight: '800', fontSize: 16 }}>
          {month.slice(0, 4)}년 {Number(month.slice(5))}월
        </Text>
        <Text
          style={{ fontSize: 22, color: t.sub }}
          onPress={() => month < monthKey(new Date()) && setMonth(shiftMonth(month, 1))}
        >
          ›
        </Text>
      </View>
      {sum && (
        <Card title="요약">
          {[
            ['수입', sum.totals.income, sum.incomeChangeRate],
            ['지출', sum.totals.expense, sum.expenseChangeRate],
          ].map(([l, v, c]) => (
            <View
              key={l as string}
              style={{ flexDirection: 'row', justifyContent: 'space-between' }}
            >
              <Text style={{ color: t.sub }}>{l as string}</Text>
              <Text>
                <Money value={v as string} type={l === '수입' ? 'INCOME' : undefined} />{' '}
                <Text style={s.sub}>
                  {c === null
                    ? ''
                    : `전월 ${(c as number) > 0 ? '▲' : '▼'}${Math.abs(c as number)}%`}
                </Text>
              </Text>
            </View>
          ))}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ color: t.sub }}>저축률</Text>
            <Text style={{ fontWeight: '800' }}>{sum.totals.savingsRate ?? '-'}%</Text>
          </View>
        </Card>
      )}
      <Card title="지출 추이">
        <Segmented
          value={unit}
          onChange={setUnit}
          options={[
            { value: 'day', label: '일별' },
            { value: 'week', label: '주별' },
            { value: 'month', label: '월별' },
          ]}
        />
        {!series ? (
          <Loading />
        ) : series.length ? (
          <>
            <Bars
              data={series}
              label={(k) =>
                unit === 'month'
                  ? `${Number(k.slice(5, 7))}월`
                  : unit === 'week'
                    ? k.slice(5)
                    : k.slice(8)
              }
            />
            <Text style={s.sub}>
              최대 {formatKRWShort(Math.max(...series.map((x) => Number(x.expense))))}원 · 총{' '}
              {formatKRW(series.reduce((a, x) => a + Number(x.expense), 0))}
            </Text>
          </>
        ) : (
          <Empty title="기록이 없어요" />
        )}
      </Card>
      <Card title="카테고리별 지출">
        {cats?.length ? (
          cats.map((c, i) => (
            <View key={c.categoryName} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontWeight: '700' }}>
                  {c.categoryName} <Text style={s.sub}>{c.ratio}%</Text>
                </Text>
                <Money value={c.amount} />
              </View>
              <View style={{ height: 6, backgroundColor: '#F1F3F5', borderRadius: 3 }}>
                <View
                  style={{
                    width: `${c.ratio}%`,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: chartPalette[Math.min(i, 5)],
                  }}
                />
              </View>
            </View>
          ))
        ) : (
          <Empty title="기록이 없어요" />
        )}
      </Card>
      <Card title="월간 소비 리포트">
        {report?.lines.map((l) => (
          <Text key={l} style={{ lineHeight: 21, color: t.text }}>
            • {l}
          </Text>
        ))}
      </Card>
    </Screen>
  );
}
