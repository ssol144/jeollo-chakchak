'use client';
import { useEffect, useState } from 'react';
import {
  EXCLUDED_REASON_LABEL,
  PAYMENT_METHODS,
  SOURCE_LABEL,
  type AccountDTO,
  type CategoryDTO,
  type TransactionDTO,
} from '@jeollo/shared';
import { Button } from './ui/button';
import { Dialog, Alert, Segmented, Switch } from './ui/misc';
import { Field, Input, Select, Textarea } from './ui/form';
import { useToast } from './ui/toast';
import { api, errorMessage } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { fromLocalInput, toLocalInput } from '@/lib/utils';

type TxType = 'EXPENSE' | 'INCOME' | 'TRANSFER';

export function TransactionForm({
  open,
  onClose,
  onSaved,
  initial,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  initial?: TransactionDTO | null;
}) {
  const toast = useToast();
  const { data: categories } = useApi<CategoryDTO[]>(open ? '/api/categories' : null);
  const { data: accounts } = useApi<AccountDTO[]>(open ? '/api/accounts' : null);
  const [type, setType] = useState<TxType>('EXPENSE');
  const [f, setF] = useState({
    amount: '',
    occurredAt: toLocalInput(),
    merchant: '',
    categoryId: '',
    paymentMethod: '',
    accountId: '',
    memo: '',
    repeat: '',
    isSubscription: false,
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setFile(null);
    if (initial) {
      setType(initial.type);
      setF({
        amount: String(Number(initial.amount)),
        occurredAt: toLocalInput(initial.occurredAt),
        merchant: initial.merchant ?? '',
        categoryId: initial.categoryId ?? '',
        paymentMethod: initial.paymentMethod ?? '',
        accountId: initial.accountId ?? '',
        memo: (initial.memo ?? '').replace(/\[(card|acct):[^\]]+\]/g, '').trim(),
        repeat: '',
        isSubscription: false,
      });
    } else {
      setType('EXPENSE');
      setF({
        amount: '',
        occurredAt: toLocalInput(),
        merchant: '',
        categoryId: '',
        paymentMethod: '',
        accountId: '',
        memo: '',
        repeat: '',
        isSubscription: false,
      });
    }
  }, [open, initial]);

  const cats = (categories ?? []).filter(
    (c) => c.kind === (type === 'INCOME' ? 'INCOME' : 'EXPENSE'),
  );

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const body = {
        type,
        amount: f.amount,
        occurredAt: fromLocalInput(f.occurredAt),
        merchant: f.merchant || null,
        categoryId: type === 'TRANSFER' ? null : f.categoryId || null,
        paymentMethod: f.paymentMethod || null,
        accountId: f.accountId || null,
        memo: f.memo || null,
      };
      let saved: TransactionDTO;
      if (initial) saved = await api.patch<TransactionDTO>(`/api/transactions/${initial.id}`, body);
      else
        saved = await api.post<TransactionDTO>('/api/transactions', {
          ...body,
          clientRequestId: crypto.randomUUID(),
          repeat: f.repeat ? { frequency: f.repeat, isSubscription: f.isSubscription } : null,
        });
      if (file) {
        const form = new FormData();
        form.append('file', file);
        await api.upload(`/api/transactions/${saved.id}/receipt`, form);
      }
      toast(initial ? '수정했어요' : '등록했어요');
      onSaved();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!initial || !confirm('이 거래를 삭제할까요?')) return;
    try {
      await api.del(`/api/transactions/${initial.id}`);
      toast('삭제했어요');
      onSaved();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function toggleStats(include: boolean) {
    if (!initial) return;
    await api.patch(`/api/transactions/${initial.id}`, { includeInStats: include });
    toast(include ? '통계에 포함했어요' : '통계에서 제외했어요');
    onSaved();
    onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={initial ? '거래 수정' : '거래 등록'}
      footer={
        <>
          {initial && (
            <Button variant="outline" onClick={remove} className="text-danger">
              삭제
            </Button>
          )}
          <Button className="flex-1" size="lg" onClick={save} loading={saving} disabled={!f.amount}>
            저장
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        {initial && initial.source !== 'MANUAL' && (
          <Alert tone="info">
            {SOURCE_LABEL[initial.source]}(으)로 자동 등록된 거래입니다. 카테고리를 바꾸면 같은
            거래처는 다음부터 자동으로 분류돼요.
          </Alert>
        )}
        {initial?.excludedReason && (
          <div className="flex items-center justify-between rounded-xl bg-ink-50 p-3 text-[13px]">
            <span>
              <b>{EXCLUDED_REASON_LABEL[initial.excludedReason] ?? '통계 제외'}</b>로 판단되어
              수입·지출 통계에서 빠져 있어요.
            </span>
            <Button size="sm" variant="secondary" onClick={() => toggleStats(true)}>
              통계에 포함
            </Button>
          </div>
        )}
        <Segmented<TxType>
          value={type}
          onChange={(v) => {
            setType(v);
            setF((s) => ({ ...s, categoryId: '' }));
          }}
          options={[
            { value: 'EXPENSE', label: '지출' },
            { value: 'INCOME', label: '수입' },
            { value: 'TRANSFER', label: '이체' },
          ]}
          className="w-full [&>button]:flex-1"
        />
        {type === 'TRANSFER' && (
          <p className="text-[12px] text-ink-500">
            이체는 내 계좌 사이에서 돈을 옮긴 기록으로, 수입·지출 통계에 포함되지 않아요.
          </p>
        )}
        <Field label="금액" htmlFor="amount">
          <Input
            id="amount"
            inputMode="numeric"
            placeholder="0"
            value={f.amount}
            onChange={(e) => setF({ ...f, amount: e.target.value.replace(/[^\d.]/g, '') })}
            className="text-lg font-bold"
            autoFocus
          />
        </Field>
        <Field label="거래일시" htmlFor="at">
          <Input
            id="at"
            type="datetime-local"
            value={f.occurredAt}
            onChange={(e) => setF({ ...f, occurredAt: e.target.value })}
          />
        </Field>
        <Field
          label="거래처"
          htmlFor="merchant"
          hint={!initial ? '카테고리를 비워두면 거래처로 자동 분류해요.' : undefined}
        >
          <Input
            id="merchant"
            value={f.merchant}
            onChange={(e) => setF({ ...f, merchant: e.target.value })}
            placeholder="예: 스타벅스"
          />
        </Field>
        {type !== 'TRANSFER' && (
          <Field label="카테고리" htmlFor="cat">
            <Select
              id="cat"
              value={f.categoryId}
              onChange={(e) => setF({ ...f, categoryId: e.target.value })}
            >
              <option value="">자동 분류</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {c.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="결제수단" htmlFor="pm">
            <Select
              id="pm"
              value={f.paymentMethod}
              onChange={(e) => setF({ ...f, paymentMethod: e.target.value })}
            >
              <option value="">선택 안 함</option>
              {PAYMENT_METHODS.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </Select>
          </Field>
          <Field label="계좌/카드" htmlFor="acc">
            <Select
              id="acc"
              value={f.accountId}
              onChange={(e) => setF({ ...f, accountId: e.target.value })}
            >
              <option value="">선택 안 함</option>
              {(accounts ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="메모" htmlFor="memo">
          <Textarea
            id="memo"
            value={f.memo}
            onChange={(e) => setF({ ...f, memo: e.target.value })}
            maxLength={500}
          />
        </Field>
        <Field
          label="사진·영수증"
          htmlFor="receipt"
          hint={
            initial?.hasReceipt
              ? '이미 첨부된 영수증이 있어요. 새로 올리면 교체됩니다.'
              : 'JPG, PNG, PDF (10MB 이하)'
          }
        >
          <input
            id="receipt"
            type="file"
            accept="image/*,application/pdf"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-[13px] file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:font-semibold file:text-brand-800"
          />
          {initial?.hasReceipt && (
            <a
              href={`/api/transactions/${initial.id}/receipt`}
              target="_blank"
              rel="noreferrer"
              className="text-[13px] font-semibold text-brand-700"
            >
              첨부된 영수증 보기
            </a>
          )}
        </Field>
        {!initial && type !== 'TRANSFER' && (
          <div className="space-y-3 rounded-xl bg-ink-50 p-3">
            <Field label="반복" htmlFor="repeat">
              <Select
                id="repeat"
                value={f.repeat}
                onChange={(e) => setF({ ...f, repeat: e.target.value })}
              >
                <option value="">반복 안 함</option>
                <option value="WEEKLY">매주</option>
                <option value="MONTHLY">매월</option>
                <option value="YEARLY">매년</option>
              </Select>
            </Field>
            {f.repeat && (
              <label className="flex items-center justify-between text-[13px] font-semibold text-ink-700">
                구독 서비스로 관리
                <Switch
                  label="구독"
                  checked={f.isSubscription}
                  onChange={(v) => setF({ ...f, isSubscription: v })}
                />
              </label>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}
