'use client';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import {
  ACCOUNT_TYPES,
  ACCOUNT_TYPE_LABEL,
  ASSET_TYPES,
  ASSET_TYPE_LABEL,
  LIABILITY_TYPES,
  LIABILITY_TYPE_LABEL,
  formatKRW,
  type AccountDTO,
  type NetWorthDTO,
} from '@jeollo/shared';
import { api, errorMessage } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Card, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/form';
import { Alert, Badge, Dialog, Empty } from '@/components/ui/misc';
import { useToast } from '@/components/ui/toast';
import { Money } from '@/components/money';

type Kind = 'account' | 'asset' | 'liability';
interface Item {
  id: string;
  name: string;
  type: string;
  value?: string;
  balance?: string;
  memo?: string | null;
  dueDay?: number | null;
  interestRate?: string | null;
  maskedNumber?: string | null;
  institution?: string | null;
  connectionId?: string | null;
}

const TYPES: Record<Kind, Array<[string, string]>> = {
  account: ACCOUNT_TYPES.map((t) => [t, ACCOUNT_TYPE_LABEL[t]]),
  asset: ASSET_TYPES.map((t) => [t, ASSET_TYPE_LABEL[t]]),
  liability: LIABILITY_TYPES.map((t) => [t, LIABILITY_TYPE_LABEL[t]]),
};
const PATH: Record<Kind, string> = {
  account: '/api/accounts',
  asset: '/api/assets',
  liability: '/api/liabilities',
};
const TITLE: Record<Kind, string> = {
  account: '계좌·카드·현금',
  asset: '기타 자산',
  liability: '부채',
};

export default function AssetsPage() {
  const toast = useToast();
  const nw = useApi<NetWorthDTO>('/api/networth');
  const accounts = useApi<AccountDTO[]>('/api/accounts');
  const assets = useApi<Item[]>('/api/assets');
  const liabilities = useApi<Item[]>('/api/liabilities');
  const [dlg, setDlg] = useState<{ kind: Kind; item: Item | null } | null>(null);
  const [f, setF] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const reloadAll = () => {
    nw.reload();
    accounts.reload();
    assets.reload();
    liabilities.reload();
  };

  const open = (kind: Kind, item: Item | null) => {
    setErr(null);
    setDlg({ kind, item });
    setF({
      name: item?.name ?? '',
      type: item?.type ?? TYPES[kind][0][0],
      amount: item ? String(Number(item.value ?? item.balance ?? 0)) : '',
      memo: item?.memo ?? '',
      dueDay: item?.dueDay ? String(item.dueDay) : '',
      interestRate: item?.interestRate ?? '',
      institution: item?.institution ?? '',
      maskedNumber: item?.maskedNumber ?? '',
    });
  };

  async function save() {
    if (!dlg) return;
    const { kind, item } = dlg;
    const body: Record<string, unknown> =
      kind === 'account'
        ? {
            name: f.name,
            type: f.type,
            institution: f.institution || null,
            maskedNumber: f.maskedNumber || null,
            ...(item?.connectionId ? {} : { balance: f.amount || '0' }),
          }
        : kind === 'asset'
          ? { name: f.name, type: f.type, value: f.amount || '0', memo: f.memo || null }
          : {
              name: f.name,
              type: f.type,
              balance: f.amount || '0',
              memo: f.memo || null,
              dueDay: f.dueDay || null,
              interestRate: f.interestRate || null,
            };
    if (item?.connectionId) delete body.type;
    try {
      if (item) await api.patch(`${PATH[kind]}/${item.id}`, body);
      else await api.post(PATH[kind], body);
      toast('저장했어요');
      setDlg(null);
      reloadAll();
    } catch (e) {
      setErr(errorMessage(e));
    }
  }

  async function remove() {
    if (!dlg?.item || !confirm('삭제할까요? (거래내역은 유지됩니다)')) return;
    await api.del(`${PATH[dlg.kind]}/${dlg.item.id}`);
    setDlg(null);
    reloadAll();
  }

  const section = (kind: Kind, items: Item[] | null) => (
    <Card>
      <CardHeader
        title={TITLE[kind]}
        action={
          <Button size="sm" variant="secondary" onClick={() => open(kind, null)}>
            <Plus className="h-4 w-4" /> 추가
          </Button>
        }
      />
      {items?.length ? (
        <ul className="divide-y divide-ink-100">
          {items.map((it) => (
            <li key={it.id}>
              <button
                className="flex w-full items-center justify-between py-3 text-left"
                onClick={() => open(kind, it)}
              >
                <span>
                  <span className="font-semibold">{it.name}</span>{' '}
                  {it.connectionId && <Badge tone="mint">연동</Badge>}
                  <span className="block text-[12px] text-ink-500">
                    {TYPES[kind].find(([v]) => v === it.type)?.[1]}
                    {it.maskedNumber ? ` · ${it.maskedNumber}` : ''}
                    {it.dueDay ? ` · 매월 ${it.dueDay}일` : ''}
                  </span>
                </span>
                <Money
                  value={it.value ?? it.balance ?? '0'}
                  className={
                    kind === 'liability' || it.type === 'CREDIT_CARD'
                      ? 'font-bold text-expense'
                      : 'font-bold'
                  }
                />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="등록된 항목이 없어요" />
      )}
    </Card>
  );

  return (
    <div className="space-y-4">
      <h1 className="page-title">자산·부채</h1>
      {nw.data && (
        <Card className="bg-brand-800 text-white">
          <p className="text-[13px] text-brand-100">순자산 (총자산 - 총부채)</p>
          <Money value={nw.data.netWorth} className="mt-1 block text-3xl font-extrabold" />
          <div className="mt-4 grid grid-cols-2 gap-3 text-[13px]">
            <div className="rounded-xl bg-white/10 p-3">
              <p className="text-brand-100">총자산</p>
              <p className="num text-[15px] font-bold">{formatKRW(nw.data.totalAssets)}</p>
            </div>
            <div className="rounded-xl bg-white/10 p-3">
              <p className="text-brand-100">총부채</p>
              <p className="num text-[15px] font-bold">{formatKRW(nw.data.totalLiabilities)}</p>
            </div>
          </div>
          <ul className="mt-3 space-y-1 text-[12px] text-brand-50">
            {nw.data.breakdown.map((b) => (
              <li key={`${b.kind}${b.label}`} className="flex justify-between">
                <span>
                  {b.kind === 'ASSET' ? '자산' : '부채'} · {b.label}
                </span>
                <span className="num">{formatKRW(b.amount)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <p className="text-[12px] text-ink-500">
        신용카드 계좌의 잔액은 결제 예정(미결제) 금액으로 보고 부채에 포함돼요.
      </p>
      {section('account', accounts.data as unknown as Item[] | null)}
      {section('asset', assets.data)}
      {section('liability', liabilities.data)}
      <Dialog
        open={Boolean(dlg)}
        onClose={() => setDlg(null)}
        title={dlg ? `${TITLE[dlg.kind]} ${dlg.item ? '수정' : '추가'}` : ''}
        footer={
          <>
            {dlg?.item && (
              <Button variant="outline" className="text-danger" onClick={remove}>
                삭제
              </Button>
            )}
            <Button className="flex-1" onClick={save} disabled={!f.name}>
              저장
            </Button>
          </>
        }
      >
        {dlg && (
          <div className="space-y-3">
            {err && <Alert tone="error">{err}</Alert>}
            {dlg.item?.connectionId && (
              <Alert tone="info">금융 연동 계좌는 잔액이 동기화로 자동 갱신돼요.</Alert>
            )}
            <Field label="이름" htmlFor="n">
              <Input id="n" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            </Field>
            {!dlg.item?.connectionId && (
              <Field label="유형" htmlFor="t">
                <Select
                  id="t"
                  value={f.type}
                  onChange={(e) => setF({ ...f, type: e.target.value })}
                >
                  {TYPES[dlg.kind].map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            {!dlg.item?.connectionId && (
              <Field
                label={
                  dlg.kind === 'asset'
                    ? '평가 금액'
                    : dlg.kind === 'liability'
                      ? '남은 금액'
                      : f.type === 'CREDIT_CARD'
                        ? '미결제 금액'
                        : '잔액'
                }
                htmlFor="a"
              >
                <Input
                  id="a"
                  inputMode="numeric"
                  value={f.amount}
                  onChange={(e) => setF({ ...f, amount: e.target.value.replace(/[^\d.-]/g, '') })}
                />
              </Field>
            )}
            {dlg.kind === 'account' && (
              <>
                <Field label="금융기관" htmlFor="i">
                  <Input
                    id="i"
                    value={f.institution}
                    onChange={(e) => setF({ ...f, institution: e.target.value })}
                  />
                </Field>
                <Field
                  label="계좌/카드 끝자리"
                  htmlFor="m"
                  hint="보안을 위해 전체 번호 대신 끝 4자리만 입력하세요. (예: ****1234)"
                >
                  <Input
                    id="m"
                    value={f.maskedNumber}
                    onChange={(e) => setF({ ...f, maskedNumber: e.target.value })}
                  />
                </Field>
              </>
            )}
            {dlg.kind === 'liability' && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="금리(%)" htmlFor="r">
                  <Input
                    id="r"
                    inputMode="decimal"
                    value={f.interestRate}
                    onChange={(e) => setF({ ...f, interestRate: e.target.value })}
                  />
                </Field>
                <Field label="납부일(매월)" htmlFor="d">
                  <Input
                    id="d"
                    inputMode="numeric"
                    value={f.dueDay}
                    onChange={(e) => setF({ ...f, dueDay: e.target.value.replace(/\D/g, '') })}
                  />
                </Field>
              </div>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );
}
