'use client';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { formatKRW, formatKstDate, type CategoryDTO } from '@jeollo/shared';
import { api, errorMessage } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Card, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/form';
import { Alert, Badge, Dialog, Empty, Switch } from '@/components/ui/misc';
import { useToast } from '@/components/ui/toast';

interface Rec {
  id: string;
  name: string;
  amount: string;
  type: 'INCOME' | 'EXPENSE';
  categoryId: string | null;
  category: { name: string; icon: string | null } | null;
  merchant: string | null;
  frequency: 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  dayOfPeriod: number;
  monthOfYear: number | null;
  nextDate: string;
  isSubscription: boolean;
  autoCreate: boolean;
  isActive: boolean;
}
const FREQ = { WEEKLY: '매주', MONTHLY: '매월', YEARLY: '매년' };
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

export default function RecurringPage() {
  const toast = useToast();
  const { data, reload } = useApi<{ items: Rec[]; monthlySubscriptionTotal: string }>(
    '/api/recurring',
  );
  const { data: sugg, reload: reloadSugg } = useApi<
    Array<{ merchant: string; amount: string; months: number; dayOfMonth: number }>
  >('/api/recurring/suggestions');
  const { data: cats } = useApi<CategoryDTO[]>('/api/categories');
  const [dlg, setDlg] = useState<Rec | 'new' | null>(null);
  const [f, setF] = useState({
    name: '',
    amount: '',
    type: 'EXPENSE',
    categoryId: '',
    frequency: 'MONTHLY',
    dayOfPeriod: '1',
    monthOfYear: '1',
    isSubscription: false,
    autoCreate: true,
    isActive: true,
  });
  const [err, setErr] = useState<string | null>(null);

  const open = (r: Rec | null, preset?: Partial<typeof f>) => {
    setErr(null);
    setDlg(r ?? 'new');
    setF(
      r
        ? {
            name: r.name,
            amount: String(Number(r.amount)),
            type: r.type,
            categoryId: r.categoryId ?? '',
            frequency: r.frequency,
            dayOfPeriod: String(r.dayOfPeriod),
            monthOfYear: String(r.monthOfYear ?? 1),
            isSubscription: r.isSubscription,
            autoCreate: r.autoCreate,
            isActive: r.isActive,
          }
        : {
            name: '',
            amount: '',
            type: 'EXPENSE',
            categoryId: '',
            frequency: 'MONTHLY',
            dayOfPeriod: '1',
            monthOfYear: '1',
            isSubscription: false,
            autoCreate: true,
            isActive: true,
            ...preset,
          },
    );
  };

  async function save() {
    const body = {
      ...f,
      categoryId: f.categoryId || null,
      merchant: f.name,
      monthOfYear: f.frequency === 'YEARLY' ? f.monthOfYear : null,
    };
    try {
      if (dlg && dlg !== 'new') await api.patch(`/api/recurring/${dlg.id}`, body);
      else await api.post('/api/recurring', body);
      toast('저장했어요');
      setDlg(null);
      reload();
      reloadSugg();
    } catch (e) {
      setErr(errorMessage(e));
    }
  }

  const subs = data?.items.filter((r) => r.isSubscription) ?? [];
  const fixed = data?.items.filter((r) => !r.isSubscription) ?? [];
  const list = (items: Rec[]) =>
    items.length ? (
      <ul className="divide-y divide-ink-100">
        {items.map((r) => (
          <li key={r.id}>
            <button
              className="flex w-full items-center justify-between py-3 text-left"
              onClick={() => open(r)}
            >
              <span>
                <span className="font-semibold">
                  {r.category?.icon} {r.name}
                </span>{' '}
                {!r.isActive && <Badge>중지</Badge>}
                <span className="block text-[12px] text-ink-500">
                  {FREQ[r.frequency]}{' '}
                  {r.frequency === 'WEEKLY'
                    ? `${WEEK[r.dayOfPeriod]}요일`
                    : `${r.frequency === 'YEARLY' ? `${r.monthOfYear}월 ` : ''}${r.dayOfPeriod}일`}{' '}
                  · 다음 {formatKstDate(r.nextDate)}
                </span>
              </span>
              <span className={`num font-bold ${r.type === 'INCOME' ? 'text-income' : ''}`}>
                {formatKRW(r.amount)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    ) : (
      <Empty title="등록된 항목이 없어요" />
    );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="page-title">정기 지출·구독</h1>
        <Button size="sm" onClick={() => open(null)}>
          <Plus className="h-4 w-4" /> 추가
        </Button>
      </div>
      {sugg && sugg.length > 0 && (
        <Card className="bg-sun-50">
          <CardHeader
            title="구독으로 보이는 지출이 있어요"
            desc="최근 거래에서 매달 반복되는 결제를 찾았어요."
          />
          <ul className="space-y-2">
            {sugg.slice(0, 5).map((s) => (
              <li key={s.merchant} className="flex items-center justify-between text-[14px]">
                <span>
                  {s.merchant}{' '}
                  <span className="text-ink-500">
                    · {s.months}개월 · {formatKRW(s.amount)}
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    open(null, {
                      name: s.merchant,
                      amount: String(Number(s.amount)),
                      dayOfPeriod: String(s.dayOfMonth),
                      isSubscription: true,
                      autoCreate: false,
                    })
                  }
                >
                  등록
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card>
        <CardHeader
          title="구독"
          desc={data ? `월 환산 ${formatKRW(data.monthlySubscriptionTotal)}` : undefined}
        />
        {list(subs)}
      </Card>
      <Card>
        <CardHeader title="고정 수입·지출" desc="월세, 통신비, 보험료, 급여 등" />
        {list(fixed)}
      </Card>
      <Dialog
        open={Boolean(dlg)}
        onClose={() => setDlg(null)}
        title={dlg === 'new' ? '정기 거래 추가' : '정기 거래 수정'}
        footer={
          <>
            {dlg && dlg !== 'new' && (
              <Button
                variant="outline"
                className="text-danger"
                onClick={async () => {
                  if (!confirm('삭제할까요?')) return;
                  await api.del(`/api/recurring/${dlg.id}`);
                  setDlg(null);
                  reload();
                }}
              >
                삭제
              </Button>
            )}
            <Button className="flex-1" onClick={save} disabled={!f.name || !f.amount}>
              저장
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {err && <Alert tone="error">{err}</Alert>}
          <Field label="이름" htmlFor="rn">
            <Input
              id="rn"
              value={f.name}
              onChange={(e) => setF({ ...f, name: e.target.value })}
              placeholder="예: 넷플릭스"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="구분" htmlFor="rt">
              <Select
                id="rt"
                value={f.type}
                onChange={(e) => setF({ ...f, type: e.target.value, categoryId: '' })}
              >
                <option value="EXPENSE">지출</option>
                <option value="INCOME">수입</option>
              </Select>
            </Field>
            <Field label="금액" htmlFor="ra">
              <Input
                id="ra"
                inputMode="numeric"
                value={f.amount}
                onChange={(e) => setF({ ...f, amount: e.target.value.replace(/\D/g, '') })}
              />
            </Field>
          </div>
          <Field label="카테고리" htmlFor="rc">
            <Select
              id="rc"
              value={f.categoryId}
              onChange={(e) => setF({ ...f, categoryId: e.target.value })}
            >
              <option value="">선택 안 함</option>
              {(cats ?? [])
                .filter((c) => c.kind === f.type)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name}
                  </option>
                ))}
            </Select>
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="주기" htmlFor="rf">
              <Select
                id="rf"
                value={f.frequency}
                onChange={(e) =>
                  setF({
                    ...f,
                    frequency: e.target.value,
                    dayOfPeriod: e.target.value === 'WEEKLY' ? '1' : '1',
                  })
                }
              >
                <option value="WEEKLY">매주</option>
                <option value="MONTHLY">매월</option>
                <option value="YEARLY">매년</option>
              </Select>
            </Field>
            {f.frequency === 'YEARLY' && (
              <Field label="월" htmlFor="rm">
                <Input
                  id="rm"
                  inputMode="numeric"
                  value={f.monthOfYear}
                  onChange={(e) => setF({ ...f, monthOfYear: e.target.value.replace(/\D/g, '') })}
                />
              </Field>
            )}
            <Field label={f.frequency === 'WEEKLY' ? '요일' : '일'} htmlFor="rd">
              {f.frequency === 'WEEKLY' ? (
                <Select
                  id="rd"
                  value={f.dayOfPeriod}
                  onChange={(e) => setF({ ...f, dayOfPeriod: e.target.value })}
                >
                  {WEEK.map((w, i) => (
                    <option key={w} value={i}>
                      {w}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input
                  id="rd"
                  inputMode="numeric"
                  value={f.dayOfPeriod}
                  onChange={(e) => setF({ ...f, dayOfPeriod: e.target.value.replace(/\D/g, '') })}
                />
              )}
            </Field>
          </div>
          {[
            ['isSubscription', '구독 서비스'],
            ['autoCreate', '예정일에 거래 자동 등록'],
            ['isActive', '사용 중'],
          ].map(([k, l]) => (
            <label key={k} className="flex items-center justify-between text-[14px] font-semibold">
              {l}
              <Switch label={l} checked={(f as any)[k]} onChange={(v) => setF({ ...f, [k]: v })} />
            </label>
          ))}
        </div>
      </Dialog>
    </div>
  );
}
