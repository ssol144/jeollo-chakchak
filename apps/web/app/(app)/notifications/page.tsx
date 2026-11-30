'use client';
import Link from 'next/link';
import { formatKstDateTime, type NotificationDTO } from '@jeollo/shared';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Empty, Spinner } from '@/components/ui/misc';
import { cn } from '@/lib/utils';

const ICON: Record<string, string> = {
  BUDGET_70: '🟡',
  BUDGET_90: '🟠',
  BUDGET_OVER: '🔴',
  RECURRING_DUE: '📅',
  CARD_PAYMENT: '💳',
  MONTHLY_REPORT: '📊',
  SYNC_FAILED: '⚠️',
  DATA_SYNC_FAILED: '⚠️',
};

export default function NotificationsPage() {
  const { data, loading, reload } = useApi<NotificationDTO[]>('/api/notifications');
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="page-title">알림</h1>
        <div className="flex gap-2">
          <Link href="/settings/notifications">
            <Button size="sm" variant="outline">
              알림 설정
            </Button>
          </Link>
          <Button
            size="sm"
            variant="secondary"
            onClick={async () => {
              await api.post('/api/notifications/read-all');
              reload();
            }}
          >
            모두 읽음
          </Button>
        </div>
      </div>
      <Card className="p-2">
        {loading && !data ? (
          <Spinner />
        ) : data?.length ? (
          <ul>
            {data.map((n) => {
              const guideId = (n.data?.guideId as string | undefined) ?? null;
              return (
                <li
                  key={n.id}
                  className={cn('flex gap-3 rounded-xl p-3', !n.readAt && 'bg-brand-50/60')}
                  onClick={async () => {
                    if (!n.readAt) {
                      await api.post(`/api/notifications/${n.id}/read`);
                      reload();
                    }
                  }}
                >
                  <span className="text-xl" aria-hidden>
                    {ICON[n.type] ?? '🔔'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{n.title}</p>
                    <p className="whitespace-pre-line text-[13px] text-ink-600">{n.body}</p>
                    <p className="mt-1 text-[11px] text-ink-400">
                      {formatKstDateTime(n.createdAt)}
                    </p>
                    {guideId && (
                      <Link
                        href={`/settings/troubleshooting#${guideId}`}
                        className="text-[13px] font-semibold text-brand-700"
                      >
                        해결 방법 보기 →
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty
            title="새 알림이 없어요"
            desc="예산 경고, 정기결제 예정, 연동 실패 등을 알려드려요."
          />
        )}
      </Card>
    </div>
  );
}
