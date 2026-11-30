'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Plus, RefreshCw, Link2, AlertCircle } from 'lucide-react';
import {
  formatKRW,
  formatKstDate,
  formatKstDateTime,
  monthKey,
  type DashboardDTO,
} from '@jeollo/shared';
import { BRAND } from '@jeollo/ui';
import { useApi } from '@/lib/hooks';
import { useAuth } from '@/lib/auth';
import { Card, CardHeader } from '@/components/ui/card';
import { Alert, Badge, Empty, Progress, Skeleton } from '@/components/ui/misc';
import { Button } from '@/components/ui/button';
import { ChangeRate, Money } from '@/components/money';
import { CategoryDonut } from '@/components/charts';
import { TransactionItem } from '@/components/transaction-item';
import { TransactionForm } from '@/components/transaction-form';
import { MonthPicker } from '@/components/month-picker';

const STATUS_LABEL: Record<string, { label: string; tone: 'green' | 'red' | 'yellow' | 'gray' }> = {
  CONNECTED: { label: '정상', tone: 'green' },
  SYNCING: { label: '동기화 중', tone: 'yellow' },
  ERROR: { label: '오류', tone: 'red' },
  EXPIRED: { label: '재연결 필요', tone: 'red' },
  DISCONNECTED: { label: '연결 대기', tone: 'gray' },
};

export default function DashboardPage() {
  const { user } = useAuth();
  const [month, setMonth] = useState(monthKey(new Date()));
  const { data: d, error, loading, reload } = useApi<DashboardDTO>('/api/dashboard', { month });
  const [form, setForm] = useState<{
    open: boolean;
    tx: DashboardDTO['recentTransactions'][number] | null;
  }>({ open: false, tx: null });

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-gradient-to-br from-brand-700 to-brand-800 p-5 text-white">
        <p className="text-[13px] text-brand-100">{user?.name}님, 안녕하세요</p>
        <h1 className="mt-1 text-[22px] font-extrabold tracking-tight">{BRAND.slogan}</h1>
        <div className="mt-4 flex items-center justify-between">
          <div className="rounded-xl bg-white/10 px-1 [&_button]:text-white [&_button:hover]:bg-white/10">
            <MonthPicker month={month} onChange={setMonth} />
          </div>
          <Button variant="accent" size="sm" onClick={() => setForm({ open: true, tx: null })}>
            <Plus className="h-4 w-4" /> 거래 등록
          </Button>
        </div>
      </section>

      {error && (
        <Alert tone="error" title="불러오지 못했어요">
          {error}
        </Alert>
      )}
      {loading && !d ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : d ? (
        <>
          {/* 1~4, 6: 수입·지출·자산·저축·증감 */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card className="p-4">
              <p className="text-[13px] text-ink-500">이번 달 수입</p>
              <Money
                value={d.totals.income}
                className="mt-1 block text-lg font-extrabold text-income"
              />
            </Card>
            <Card className="p-4">
              <p className="text-[13px] text-ink-500">이번 달 지출</p>
              <Money value={d.totals.expense} className="mt-1 block text-lg font-extrabold" />
              <p className="mt-1 text-[12px] text-ink-500">
                지난달 대비 <ChangeRate rate={d.expenseChangeRate} />
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-[13px] text-ink-500">이번 달 저축</p>
              <Money value={d.totals.savings} className="mt-1 block text-lg font-extrabold" />
              <p className="mt-1 text-[12px] text-ink-500">
                저축률 {d.totals.savingsRate === null ? '-' : `${d.totals.savingsRate}%`}
              </p>
            </Card>
            <Link href="/assets">
              <Card className="h-full p-4 hover:ring-1 hover:ring-brand-200">
                <p className="flex items-center justify-between text-[13px] text-ink-500">
                  현재 순자산 <ChevronRight className="h-4 w-4" />
                </p>
                <Money value={d.netWorth.netWorth} className="mt-1 block text-lg font-extrabold" />
                <p className="mt-1 text-[12px] text-ink-500">
                  자산 {formatKRW(d.netWorth.totalAssets)}
                </p>
              </Card>
            </Link>
          </div>

          {/* 5: 예산 대비 지출 */}
          <Card>
            <CardHeader
              title="이번 달 예산"
              action={
                <Link href="/budget" className="text-[13px] font-semibold text-brand-700">
                  관리
                </Link>
              }
            />
            {d.budget ? (
              <div>
                <div className="flex items-end justify-between">
                  <p className="text-[13px] text-ink-500">
                    <Money value={d.budget.spent} className="text-[17px] font-bold text-ink-900" />{' '}
                    / {formatKRW(d.budget.budget)}
                  </p>
                  <span
                    className={
                      d.budget.level === 'OVER' ? 'font-bold text-danger' : 'font-bold text-ink-700'
                    }
                  >
                    {Math.round(d.budget.ratio * 100)}%
                  </span>
                </div>
                <Progress className="mt-2" value={d.budget.ratio} level={d.budget.level} />
                <p className="mt-2 text-[13px] text-ink-600">
                  {Number(d.budget.remaining) >= 0 ? (
                    <>
                      남은 예산 <b>{formatKRW(d.budget.remaining)}</b>
                      {d.budget.dailyAllowance && (
                        <> · 하루 {formatKRW(d.budget.dailyAllowance)}씩 쓸 수 있어요</>
                      )}
                    </>
                  ) : (
                    <span className="font-semibold text-danger">
                      예산을 {formatKRW(-Number(d.budget.remaining))} 초과했어요
                    </span>
                  )}
                </p>
              </div>
            ) : (
              <Empty
                title="예산을 설정해 보세요"
                desc="한 달 예산을 정하면 70%·90%·초과 시 알려드려요."
                action={
                  <Link href="/budget">
                    <Button size="sm">예산 설정</Button>
                  </Link>
                }
              />
            )}
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* 7: 카테고리별 소비 비율 */}
            <Card>
              <CardHeader
                title="카테고리별 지출"
                action={
                  <Link href="/stats" className="text-[13px] font-semibold text-brand-700">
                    통계
                  </Link>
                }
              />
              {d.categories.length ? (
                <CategoryDonut categories={d.categories} total={d.totals.expense} />
              ) : (
                <Empty title="이번 달 지출이 없어요" />
              )}
            </Card>

            {/* 8: 최근 거래 */}
            <Card>
              <CardHeader
                title="최근 거래"
                action={
                  <Link href="/transactions" className="text-[13px] font-semibold text-brand-700">
                    전체
                  </Link>
                }
              />
              {d.recentTransactions.length ? (
                <div className="-mx-2">
                  {d.recentTransactions.map((t) => (
                    <TransactionItem
                      key={t.id}
                      t={t}
                      onClick={() => setForm({ open: true, tx: t })}
                    />
                  ))}
                </div>
              ) : (
                <Empty
                  title="아직 거래가 없어요"
                  desc="직접 입력하거나 은행·카드를 연결하면 자동으로 쌓여요."
                  action={
                    <Button size="sm" onClick={() => setForm({ open: true, tx: null })}>
                      첫 거래 등록
                    </Button>
                  }
                />
              )}
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* 9: 다가오는 고정 지출 */}
            <Card>
              <CardHeader
                title="다가오는 고정 지출"
                desc="14일 이내"
                action={
                  <Link href="/recurring" className="text-[13px] font-semibold text-brand-700">
                    관리
                  </Link>
                }
              />
              {d.upcoming.length ? (
                <ul className="space-y-2">
                  {d.upcoming.map((u) => (
                    <li key={u.id} className="flex items-center justify-between text-[14px]">
                      <span className="flex items-center gap-2">
                        <span aria-hidden>{u.category?.icon ?? '🔁'}</span>
                        <span className="font-semibold">{u.name}</span>
                        {u.isSubscription && <Badge tone="mint">구독</Badge>}
                      </span>
                      <span className="text-right">
                        <Money value={u.amount} type={u.type} className="font-bold" />
                        <span className="block text-[12px] text-ink-500">
                          {u.daysLeft === 0 ? '오늘' : `D-${u.daysLeft}`} ·{' '}
                          {formatKstDate(u.nextDate).slice(5)}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty
                  title="예정된 고정 지출이 없어요"
                  desc="월세·통신비·구독을 등록하면 결제일 전에 알려드려요."
                />
              )}
            </Card>

            {/* 10: 금융 연동 상태 */}
            <Card>
              <CardHeader
                title="금융 연동 상태"
                action={
                  <Link
                    href="/settings/connections"
                    className="text-[13px] font-semibold text-brand-700"
                  >
                    관리
                  </Link>
                }
              />
              {d.connections.length ? (
                <ul className="space-y-2">
                  {d.connections.map((c) => (
                    <li key={c.id} className="flex items-center justify-between text-[14px]">
                      <span className="flex items-center gap-2 font-semibold">
                        <Link2 className="h-4 w-4 text-ink-400" /> {c.institutionName}
                        {c.isMock && <Badge tone="yellow">Mock</Badge>}
                      </span>
                      <span className="flex items-center gap-2">
                        <Badge tone={STATUS_LABEL[c.status].tone}>
                          {STATUS_LABEL[c.status].label}
                        </Badge>
                        {c.guideId ? (
                          <Link
                            href={`/settings/troubleshooting#${c.guideId}`}
                            className="text-[12px] font-semibold text-danger"
                          >
                            <AlertCircle className="inline h-3.5 w-3.5" /> 해결 방법
                          </Link>
                        ) : (
                          <span className="text-[12px] text-ink-500">
                            {c.lastSyncedAt ? formatKstDateTime(c.lastSyncedAt).slice(5) : '-'}
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty
                  title="연결된 금융기관이 없어요"
                  action={
                    <Link href="/settings/connections">
                      <Button size="sm" variant="secondary">
                        은행·카드 연결
                      </Button>
                    </Link>
                  }
                />
              )}
              <p className="mt-3 border-t border-ink-100 pt-3 text-[12px] text-ink-500">
                문자 수집 {d.capture.smsConsent ? 'ON' : 'OFF'} · 알림 수집{' '}
                {d.capture.notificationConsent ? 'ON' : 'OFF'}
                {d.capture.lastCapturedAt &&
                  ` · 최근 수집 ${formatKstDateTime(d.capture.lastCapturedAt).slice(5)}`}
                <button
                  onClick={() => reload()}
                  className="ml-2 inline-flex items-center gap-1 font-semibold text-brand-700"
                >
                  <RefreshCw className="h-3 w-3" /> 새로고침
                </button>
              </p>
            </Card>
          </div>
        </>
      ) : null}

      <TransactionForm
        open={form.open}
        initial={form.tx}
        onClose={() => setForm({ open: false, tx: null })}
        onSaved={reload}
      />
    </div>
  );
}
