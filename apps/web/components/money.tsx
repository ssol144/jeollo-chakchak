import { formatKRW } from '@jeollo/shared';
import { cn } from '@/lib/utils';

export function Money({
  value,
  type,
  className,
  sign,
}: {
  value: string | number;
  type?: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  className?: string;
  sign?: boolean;
}) {
  const prefix = sign && type === 'INCOME' ? '+' : sign && type === 'EXPENSE' ? '-' : '';
  return (
    <span
      className={cn(
        'num',
        type === 'INCOME' && 'text-income',
        type === 'TRANSFER' && 'text-ink-500',
        className,
      )}
    >
      {prefix}
      {formatKRW(value)}
    </span>
  );
}

export function ChangeRate({ rate, inverse }: { rate: number | null; inverse?: boolean }) {
  if (rate === null) return <span className="text-ink-400">지난달 기록 없음</span>;
  const up = rate > 0;
  // 지출 증가는 나쁜 신호(빨강), 감소는 좋은 신호(초록). inverse 면 반대.
  const good = inverse ? up : !up;
  return (
    <span
      className={cn(
        'num font-semibold',
        rate === 0 ? 'text-ink-500' : good ? 'text-income' : 'text-expense',
      )}
    >
      {up ? '▲' : rate < 0 ? '▼' : ''} {Math.abs(rate)}%
    </span>
  );
}
