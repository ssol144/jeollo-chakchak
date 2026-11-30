'use client';
import { useEffect, useState } from 'react';
import { formatKRW, monthKey, shiftMonth, type BudgetDTO, type CategoryDTO } from '@jeollo/shared';
import { api, errorMessage } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Card, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/form';
import { Alert, Dialog, Empty, Progress, Spinner } from '@/components/ui/misc';
import { useToast } from '@/components/ui/toast';
import { MonthPicker } from '@/components/month-picker';
import { TrendBars } from '@/components/charts';
import { Money } from '@/components/money';

const LEVEL_TEXT = { OK: '', WARN_70: '70% 도달', WARN_90: '90% 도달', OVER: '초과' } as const;

export default function BudgetPage() {
  const toast = useToast();
  const [month, setMonth] = useState(monthKey(new Date()));
  const { data, loading, reload, error } = useApi<BudgetDTO>('/api/budgets', { month });
  const { data: cats } = useApi<CategoryDTO[]>('/api/categories');
  const [edit, setEdit] = useState(false);
  const [total, setTotal] = useState('');
  const [byCat, setByCat] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!edit || !data) return;
    setTotal(data.total ? String(Number(data.total.budget)) : '');
    setByCat(
      Object.fromEntries(data.categories.map((c) => [c.categoryId, String(Number(c.budget))])),
    );
  }, [edit, data]);

  const expenseCats = (cats ?? []).filter((c) => c.kind === 'EXPENSE');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="page-title">예산</h1>
        <MonthPicker month={month} onChange={setMonth} />
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      {loading && !data ? (
        <Spinner />
      ) : (
        data && (
          <>
            <Card>
              <CardHeader
                title={`${Number(month.slice(5))}월 전체 예산`}
                action={
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        try {
                          await api.post('/api/budgets/copy', {
                            from: shiftMonth(month, -1),
                            to: month,
                          });
                          toast('지난달 예산을 복사했어요');
                          reload();
                        } catch (e) {
                          toast(errorMessage(e), 'error');
                        }
                      }}
                    >
                      전월 복사
                    </Button>
                    <Button size="sm" onClick={() => setEdit(true)}>
                      예산 설정
                    </Button>
                  </div>
                }
              />
              {data.total ? (
                <>
                  <div className="flex items-end justify-between">
                    <p>
                      <Money value={data.total.spent} className="text-2xl font-extrabold" />{' '}
                      <span className="text-ink-500">/ {formatKRW(data.total.budget)}</span>
                    </p>
                    <span
                      className={
                        data.total.level === 'OVER' ? 'font-bold text-danger' : 'font-bold'
                      }
                    >
                      {Math.round(data.total.ratio * 100)}%
                    </span>
                  </div>
                  <Progress
                    className="mt-3 h-3"
                    value={data.total.ratio}
                    level={data.total.level}
                  />
                  <div className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
                    <div className="rounded-xl bg-ink-50 p-3">
                      <p className="text-ink-500">남은 예산</p>
                      <Money
                        value={data.total.remaining}
                        className={
                          Number(data.total.remaining) < 0 ? 'font-bold text-danger' : 'font-bold'
                        }
                      />
                    </div>
                    <div className="rounded-xl bg-ink-50 p-3">
                      <p className="text-ink-500">하루 사용 가능</p>
                      <p className="num font-bold">
                        {data.total.dailyAllowance ? formatKRW(data.total.dailyAllowance) : '-'}
                      </p>
                      <p className="text-[11px] text-ink-400">남은 {data.total.daysLeft}일 기준</p>
                    </div>
                  </div>
                </>
              ) : (
                <Empty
                  title="이 달의 예산이 없어요"
                  desc="전체 예산과 카테고리별 예산을 정해 보세요."
                />
              )}
            </Card>
            <Card>
              <CardHeader title="카테고리별 예산" />
              {data.categories.length ? (
                <ul className="space-y-4">
                  {data.categories.map((c) => (
                    <li key={c.id}>
                      <div className="flex items-center justify-between text-[14px]">
                        <span className="font-semibold">
                          {c.icon} {c.categoryName}{' '}
                          {c.level !== 'OK' && (
                            <span
                              className={c.level === 'OVER' ? 'text-danger' : 'text-orange-600'}
                            >
                              · {LEVEL_TEXT[c.level]}
                            </span>
                          )}
                        </span>
                        <span className="num text-ink-600">
                          <b className="text-ink-900">{formatKRW(c.spent)}</b> /{' '}
                          {formatKRW(c.budget)}
                        </span>
                      </div>
                      <Progress className="mt-1.5" value={c.ratio} level={c.level} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13px] text-ink-500">카테고리별 예산이 없어요.</p>
              )}
              {data.unbudgeted.length > 0 && (
                <div className="mt-4 border-t border-ink-100 pt-3">
                  <p className="mb-2 text-[12px] font-semibold text-ink-500">
                    예산 없이 쓴 카테고리
                  </p>
                  <ul className="space-y-1 text-[13px]">
                    {data.unbudgeted.map((u) => (
                      <li key={u.categoryName} className="flex justify-between">
                        <span>{u.categoryName}</span>
                        <span className="num">{formatKRW(u.spent)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
            <Card>
              <CardHeader title="일별 지출" />
              {data.daily.length ? (
                <TrendBars
                  data={data.daily}
                  labelFormat={(k) => `${Number(k.slice(8))}일`}
                  showIncome={false}
                />
              ) : (
                <Empty title="이번 달 지출이 없어요" />
              )}
            </Card>
          </>
        )
      )}
      <Dialog
        open={edit}
        onClose={() => setEdit(false)}
        title={`${month} 예산 설정`}
        footer={
          <Button
            className="flex-1"
            size="lg"
            loading={saving}
            onClick={async () => {
              setSaving(true);
              setErr(null);
              try {
                await api.put('/api/budgets', {
                  month,
                  total: total || '0',
                  categories: expenseCats
                    .filter((c) => byCat[c.id] !== undefined)
                    .map((c) => ({ categoryId: c.id, amount: byCat[c.id] || '0' })),
                });
                toast('예산을 저장했어요');
                setEdit(false);
                reload();
              } catch (e) {
                setErr(errorMessage(e));
              } finally {
                setSaving(false);
              }
            }}
          >
            저장
          </Button>
        }
      >
        <div className="space-y-3">
          {err && <Alert tone="error">{err}</Alert>}
          <label className="block text-[13px] font-semibold">
            한 달 전체 예산
            <Input
              inputMode="numeric"
              value={total}
              onChange={(e) => setTotal(e.target.value.replace(/\D/g, ''))}
              placeholder="예: 1500000"
              className="mt-1"
            />
          </label>
          <p className="pt-2 text-[13px] font-semibold">카테고리별 (비워두면 설정 안 함)</p>
          {expenseCats.map((c) => (
            <label key={c.id} className="flex items-center gap-3 text-[14px]">
              <span className="w-24 shrink-0">
                {c.icon} {c.name}
              </span>
              <Input
                inputMode="numeric"
                value={byCat[c.id] ?? ''}
                onChange={(e) => setByCat({ ...byCat, [c.id]: e.target.value.replace(/\D/g, '') })}
                placeholder="0"
              />
            </label>
          ))}
        </div>
      </Dialog>
    </div>
  );
}
