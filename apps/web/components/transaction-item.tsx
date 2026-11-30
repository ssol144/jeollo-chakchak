import {
  EXCLUDED_REASON_LABEL,
  SOURCE_LABEL,
  formatKstDateTime,
  type TransactionDTO,
} from '@jeollo/shared';
import { Paperclip } from 'lucide-react';
import { Money } from './money';
import { Badge } from './ui/misc';
import { cn } from '@/lib/utils';

export function TransactionItem({ t, onClick }: { t: TransactionDTO; onClick?: () => void }) {
  const excluded = Boolean(t.excludedReason) || t.type === 'TRANSFER';
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-ink-50"
      data-testid="tx-item"
    >
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg"
        style={{ background: `${t.category?.color ?? '#94A3B8'}1f` }}
        aria-hidden
      >
        {excluded ? '🔁' : (t.category?.icon ?? '📦')}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block truncate text-[15px] font-semibold',
            t.status === 'CANCELLED' && 'text-ink-400 line-through',
          )}
        >
          {t.merchant || t.category?.name || '거래'}
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-1 text-[12px] text-ink-500">
          <span>{formatKstDateTime(t.occurredAt).slice(5)}</span>
          <span>· {t.category?.name ?? (excluded ? '이체' : '미분류')}</span>
          {t.source !== 'MANUAL' && <Badge tone="mint">{SOURCE_LABEL[t.source]}</Badge>}
          {t.status === 'CANCELLED' && <Badge tone="red">취소</Badge>}
          {t.excludedReason && (
            <Badge tone="gray">{EXCLUDED_REASON_LABEL[t.excludedReason] ?? '통계 제외'}</Badge>
          )}
          {t.hasReceipt && <Paperclip className="h-3 w-3" aria-label="영수증 첨부됨" />}
        </span>
      </span>
      <Money
        value={t.amount}
        type={excluded ? 'TRANSFER' : t.type}
        sign
        className={cn(
          'text-[15px] font-bold',
          t.status === 'CANCELLED' && 'text-ink-400 line-through',
        )}
      />
    </button>
  );
}
