'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Plus, Search, MessageSquareText, Download } from 'lucide-react';
import {
  SOURCE_LABEL,
  dayKey,
  formatKRW,
  monthKey,
  monthRange,
  type CategoryDTO,
  type Paginated,
  type TransactionDTO,
  type TxSource,
} from '@jeollo/shared';
import { useApi } from '@/lib/hooks';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/form';
import { Alert, Empty, Spinner } from '@/components/ui/misc';
import { MonthPicker } from '@/components/month-picker';
import { TransactionItem } from '@/components/transaction-item';
import { TransactionForm } from '@/components/transaction-form';

export default function TransactionsPage() {
  const [month, setMonth] = useState(monthKey(new Date()));
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [source, setSource] = useState('');
  const [page, setPage] = useState(1);
  const range = monthRange(month);
  const { data, loading, error, reload } = useApi<Paginated<TransactionDTO>>('/api/transactions', {
    from: search ? undefined : range.start.toISOString(),
    to: search ? undefined : range.end.toISOString(),
    q: search || undefined,
    type: type || undefined,
    categoryId: categoryId || undefined,
    source: source || undefined,
    page,
    pageSize: 50,
  });
  const { data: cats } = useApi<CategoryDTO[]>('/api/categories');
  const [form, setForm] = useState<{ open: boolean; tx: TransactionDTO | null }>({
    open: false,
    tx: null,
  });

  const groups = useMemo(() => {
    const m = new Map<string, TransactionDTO[]>();
    for (const t of data?.items ?? []) {
      const k = dayKey(new Date(t.occurredAt));
      m.set(k, [...(m.get(k) ?? []), t]);
    }
    return [...m.entries()];
  }, [data]);

  const exportHref = `/api/exports/transactions?format=xlsx&from=${encodeURIComponent(range.start.toISOString())}&to=${encodeURIComponent(range.end.toISOString())}${categoryId ? `&categoryId=${categoryId}` : ''}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="page-title">거래내역</h1>
        <div className="flex gap-2">
          <Link href="/transactions/paste">
            <Button variant="outline" size="sm">
              <MessageSquareText className="h-4 w-4" /> 문자 붙여넣기
            </Button>
          </Link>
          <a href={exportHref}>
            <Button variant="outline" size="sm">
              <Download className="h-4 w-4" /> 엑셀
            </Button>
          </a>
          <Button size="sm" onClick={() => setForm({ open: true, tx: null })}>
            <Plus className="h-4 w-4" /> 등록
          </Button>
        </div>
      </div>

      <Card className="space-y-3 p-4">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setSearch(q.trim());
          }}
        >
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3 h-5 w-5 text-ink-400" aria-hidden />
            <Input
              className="pl-10"
              placeholder="거래처·메모·카테고리 검색 (전체 기간)"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="거래 검색"
            />
          </div>
          <Button type="submit" variant="secondary">
            검색
          </Button>
        </form>
        <div className="grid grid-cols-3 gap-2">
          <Select
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
            aria-label="유형"
          >
            <option value="">전체 유형</option>
            <option value="EXPENSE">지출</option>
            <option value="INCOME">수입</option>
            <option value="TRANSFER">이체</option>
          </Select>
          <Select
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
            aria-label="카테고리"
          >
            <option value="">전체 카테고리</option>
            {(cats ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.name}
              </option>
            ))}
          </Select>
          <Select
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              setPage(1);
            }}
            aria-label="출처"
          >
            <option value="">전체 출처</option>
            {(Object.keys(SOURCE_LABEL) as TxSource[]).map((s) => (
              <option key={s} value={s}>
                {SOURCE_LABEL[s]}
              </option>
            ))}
          </Select>
        </div>
        {search ? (
          <div className="flex items-center justify-between text-[13px]">
            <span>
              “{search}” 검색 결과 {data?.total ?? 0}건
            </span>
            <button
              className="font-semibold text-brand-700"
              onClick={() => {
                setSearch('');
                setQ('');
              }}
            >
              검색 해제
            </button>
          </div>
        ) : (
          <MonthPicker
            month={month}
            onChange={(m) => {
              setMonth(m);
              setPage(1);
            }}
          />
        )}
      </Card>

      {error && <Alert tone="error">{error}</Alert>}
      <Card className="p-3">
        {loading && !data ? (
          <Spinner />
        ) : groups.length ? (
          groups.map(([day, items]) => {
            const exp = items
              .filter((t) => t.type === 'EXPENSE' && !t.excludedReason && t.status === 'ACTIVE')
              .reduce((s, t) => s + Number(t.amount), 0);
            return (
              <section key={day} className="mb-2">
                <h2 className="flex justify-between px-2 pb-1 pt-2 text-[12px] font-semibold text-ink-500">
                  <span>{day.slice(5).replace('-', '월 ')}일</span>
                  {exp > 0 && <span className="num">지출 {formatKRW(exp)}</span>}
                </h2>
                {items.map((t) => (
                  <TransactionItem
                    key={t.id}
                    t={t}
                    onClick={() => setForm({ open: true, tx: t })}
                  />
                ))}
              </section>
            );
          })
        ) : (
          <Empty
            title="거래내역이 없어요"
            desc="거래를 직접 등록하거나, 엑셀 가져오기·은행 연동을 이용해 보세요."
          />
        )}
        {data && data.total > data.pageSize && (
          <div className="flex items-center justify-center gap-3 pt-3 text-[13px]">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              이전
            </Button>
            <span>
              {page} / {Math.ceil(data.total / data.pageSize)}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={page * data.pageSize >= data.total}
              onClick={() => setPage(page + 1)}
            >
              다음
            </Button>
          </div>
        )}
      </Card>
      <TransactionForm
        open={form.open}
        initial={form.tx}
        onClose={() => setForm({ open: false, tx: null })}
        onSaved={reload}
      />
    </div>
  );
}
