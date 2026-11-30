import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { formatKRW, formatKstDateTime, monthKey, type DashboardDTO } from '@jeollo/shared';
import { BRAND, chartPalette } from '@jeollo/ui';
import { useApi } from '../../src/lib/hooks';
import { useAuth } from '../../src/lib/auth';
import {
  Badge,
  Button,
  Card,
  Empty,
  Loading,
  Money,
  Notice,
  ProgressBar,
  Screen,
  s,
} from '../../src/components/ui';
import { TxItem } from '../../src/components/tx-item';
import { t } from '../../src/theme';

const STATUS: Record<string, [string, 'green' | 'red' | 'yellow' | 'gray']> = {
  CONNECTED: ['정상', 'green'],
  SYNCING: ['동기화 중', 'yellow'],
  ERROR: ['오류', 'red'],
  EXPIRED: ['재연결 필요', 'red'],
  DISCONNECTED: ['대기', 'gray'],
};

export default function Home() {
  const { user } = useAuth();
  const [month] = useState(monthKey(new Date()));
  const { data: d, loading, error, reload } = useApi<DashboardDTO>('/api/dashboard', { month });
  const Stat = ({
    label,
    value,
    color,
    sub,
    onPress,
  }: {
    label: string;
    value: string;
    color?: string;
    sub?: string;
    onPress?: () => void;
  }) => (
    <Pressable onPress={onPress} style={[s.card, { flex: 1, gap: 2 }]}>
      <Text style={s.sub}>{label}</Text>
      <Money value={value} style={{ fontSize: 17, fontWeight: '800', color: color ?? t.text }} />
      {sub && <Text style={s.sub}>{sub}</Text>}
    </Pressable>
  );
  return (
    <Screen onRefresh={reload} refreshing={loading}>
      <View style={{ backgroundColor: t.brand, borderRadius: 20, padding: 18, gap: 6 }}>
        <Text style={{ color: '#D1FAE5', fontSize: 13 }}>
          {user?.name}님, {Number(month.slice(5))}월 가계부
        </Text>
        <Text style={{ color: '#fff', fontSize: 21, fontWeight: '800' }}>{BRAND.slogan}</Text>
        <View style={{ alignSelf: 'flex-end' }}>
          <Button
            small
            variant="accent"
            title="+ 거래 등록"
            onPress={() => router.push('/tx/new')}
          />
        </View>
      </View>
      {error && <Notice tone="error">{error}</Notice>}
      {!d ? (
        <Loading />
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Stat label="이번 달 수입" value={d.totals.income} color={t.income} />
            <Stat
              label="이번 달 지출"
              value={d.totals.expense}
              sub={
                d.expenseChangeRate === null
                  ? '지난달 기록 없음'
                  : `지난달 대비 ${d.expenseChangeRate > 0 ? '▲' : '▼'} ${Math.abs(d.expenseChangeRate)}%`
              }
            />
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Stat
              label="이번 달 저축"
              value={d.totals.savings}
              sub={`저축률 ${d.totals.savingsRate ?? '-'}%`}
            />
            <Stat
              label="순자산 ›"
              value={d.netWorth.netWorth}
              sub={`자산 ${formatKRW(d.netWorth.totalAssets)}`}
              onPress={() => router.push('/assets')}
            />
          </View>
          <Card
            title="이번 달 예산"
            action={
              <Text
                onPress={() => router.push('/budget')}
                style={{ color: t.brand, fontWeight: '700' }}
              >
                관리
              </Text>
            }
          >
            {d.budget ? (
              <>
                <Text style={{ color: t.sub }}>
                  <Money value={d.budget.spent} style={{ fontSize: 17 }} /> /{' '}
                  {formatKRW(d.budget.budget)} ({Math.round(d.budget.ratio * 100)}%)
                </Text>
                <ProgressBar ratio={d.budget.ratio} level={d.budget.level} />
                <Text style={s.sub}>
                  {Number(d.budget.remaining) >= 0
                    ? `남은 예산 ${formatKRW(d.budget.remaining)}${d.budget.dailyAllowance ? ` · 하루 ${formatKRW(d.budget.dailyAllowance)}` : ''}`
                    : `예산 ${formatKRW(-Number(d.budget.remaining))} 초과`}
                </Text>
              </>
            ) : (
              <Empty title="예산을 설정해 보세요" />
            )}
          </Card>
          <Card title="카테고리별 지출">
            {d.categories.length ? (
              <>
                <View
                  style={{
                    flexDirection: 'row',
                    height: 14,
                    borderRadius: 7,
                    overflow: 'hidden',
                    gap: 2,
                  }}
                  accessibilityLabel="카테고리별 지출 비율"
                >
                  {d.categories.slice(0, 6).map((c, i) => (
                    <View
                      key={c.categoryName}
                      style={{ flex: Math.max(c.ratio, 1), backgroundColor: chartPalette[i] }}
                    />
                  ))}
                </View>
                {d.categories.slice(0, 6).map((c, i) => (
                  <View
                    key={c.categoryName}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
                  >
                    <View
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 2,
                        backgroundColor: chartPalette[i],
                      }}
                    />
                    <Text style={{ flex: 1, color: t.text }}>{c.categoryName}</Text>
                    <Text style={s.sub}>{c.ratio}%</Text>
                    <Money value={c.amount} style={{ width: 100, textAlign: 'right' }} />
                  </View>
                ))}
                {d.categories.length > 6 && (
                  <Text style={s.sub}>
                    외 {d.categories.length - 6}개 카테고리 (통계 탭에서 전체 보기)
                  </Text>
                )}
              </>
            ) : (
              <Empty title="이번 달 지출이 없어요" />
            )}
          </Card>
          <Card
            title="최근 거래"
            action={
              <Text
                onPress={() => router.push('/transactions')}
                style={{ color: t.brand, fontWeight: '700' }}
              >
                전체
              </Text>
            }
          >
            {d.recentTransactions.length ? (
              d.recentTransactions.map((tx) => (
                <TxItem key={tx.id} tx={tx} onPress={() => router.push(`/tx/${tx.id}`)} />
              ))
            ) : (
              <Empty title="아직 거래가 없어요" />
            )}
          </Card>
          <Card title="다가오는 고정 지출">
            {d.upcoming.length ? (
              d.upcoming.map((u) => (
                <View key={u.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ fontWeight: '700' }}>
                    {u.category?.icon ?? '🔁'} {u.name}
                  </Text>
                  <Text>
                    <Money value={u.amount} />{' '}
                    <Text style={s.sub}>{u.daysLeft === 0 ? '오늘' : `D-${u.daysLeft}`}</Text>
                  </Text>
                </View>
              ))
            ) : (
              <Empty title="예정된 고정 지출이 없어요" />
            )}
          </Card>
          <Card
            title="금융 연동 상태"
            action={
              <Text
                onPress={() => router.push('/settings/connections')}
                style={{ color: t.brand, fontWeight: '700' }}
              >
                관리
              </Text>
            }
          >
            {d.connections.length ? (
              d.connections.map((c) => (
                <Pressable
                  key={c.id}
                  onPress={() =>
                    c.guideId &&
                    router.push({
                      pathname: '/settings/troubleshooting',
                      params: { guide: c.guideId },
                    })
                  }
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ fontWeight: '700' }}>
                    {c.institutionName} {c.isMock ? '(Mock)' : ''}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    <Badge text={STATUS[c.status][0]} tone={STATUS[c.status][1]} />
                    {c.guideId ? (
                      <Text style={{ color: t.danger, fontWeight: '700', fontSize: 12 }}>
                        해결 방법 ›
                      </Text>
                    ) : (
                      <Text style={s.sub}>
                        {c.lastSyncedAt ? formatKstDateTime(c.lastSyncedAt).slice(5) : '-'}
                      </Text>
                    )}
                  </View>
                </Pressable>
              ))
            ) : (
              <Empty title="연결된 금융기관이 없어요" />
            )}
            <Text style={s.sub}>
              문자 수집 {d.capture.smsConsent ? 'ON' : 'OFF'} · 알림 수집{' '}
              {d.capture.notificationConsent ? 'ON' : 'OFF'}
            </Text>
          </Card>
          {d.unreadNotifications > 0 && (
            <Button
              variant="secondary"
              title={`읽지 않은 알림 ${d.unreadNotifications}개`}
              onPress={() => router.push('/notifications')}
            />
          )}
        </>
      )}
    </Screen>
  );
}
