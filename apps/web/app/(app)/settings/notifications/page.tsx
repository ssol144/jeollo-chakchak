'use client';
import { NOTIFICATION_TYPES, NOTIFICATION_TYPE_LABEL, type SettingsDTO } from '@jeollo/shared';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Card, CardHeader } from '@/components/ui/card';
import { Alert, Switch } from '@/components/ui/misc';

const DESC: Record<string, string> = {
  BUDGET_70: '월·카테고리 예산의 70%를 쓰면 알려요',
  BUDGET_90: '예산의 90%를 쓰면 알려요',
  BUDGET_OVER: '예산을 넘기면 알려요',
  RECURRING_DUE: '정기결제·구독 3일 전에 알려요',
  CARD_PAYMENT: '카드 결제일(부채에 등록한 납부일) 3일 전에 알려요',
  MONTHLY_REPORT: '매월 초 지난달 소비 리포트를 보내요',
  SYNC_FAILED: '은행·카드 연동이 실패하면 원인과 해결 방법을 알려요',
  DATA_SYNC_FAILED: '앱 데이터 전송이 실패하면 알려요',
};

export default function NotificationSettingsPage() {
  const { data, setData } = useApi<SettingsDTO>('/api/settings');
  return (
    <div className="space-y-4">
      <h1 className="page-title">알림 설정</h1>
      <Alert tone="info">
        알림은 앱·웹의 알림함에 표시돼요. 휴대폰 푸시 알림은 FCM/APNs 발송 설정 후 제공됩니다(현재
        미설정).
      </Alert>
      <Card className="p-2">
        <CardHeader className="px-3 pt-3" title="알림별 받기" />
        <ul className="divide-y divide-ink-100">
          {NOTIFICATION_TYPES.map((t) => (
            <li key={t} className="flex items-center justify-between gap-3 px-3 py-3">
              <span>
                <span className="block font-semibold">{NOTIFICATION_TYPE_LABEL[t]}</span>
                <span className="text-[12px] text-ink-500">{DESC[t]}</span>
              </span>
              <Switch
                label={NOTIFICATION_TYPE_LABEL[t]}
                checked={data?.notificationPrefs[t] !== false}
                disabled={!data}
                onChange={async (v) => {
                  const r = await api.patch<SettingsDTO>('/api/settings', {
                    notificationPrefs: { [t]: v },
                  });
                  setData(r);
                }}
              />
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
