'use client';
import Link from 'next/link';
import {
  FINANCIAL_APP_PACKAGES,
  formatKstDateTime,
  getGuide,
  type SettingsDTO,
} from '@jeollo/shared';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Card, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, Switch } from '@/components/ui/misc';
import { GuideCard } from '@/components/guide-card';
import { CaptureLogs, TransferSetting } from '@/components/capture-widgets';

export default function NotificationCapturePage() {
  const { data: s, reload } = useApi<SettingsDTO>('/api/settings');
  return (
    <div className="space-y-4">
      <h1 className="page-title">알림 연동</h1>
      <Alert tone="info" title="Android 앱 전용 기능">
        카드·은행 앱의 결제·입출금 푸시 알림을 읽어 자동 기록합니다. 휴대폰의 &apos;알림 접근&apos;
        권한은 Android 앱에서 허용해야 해요. iPhone은 다른 앱의 알림을 읽을 수 없어{' '}
        <Link className="font-semibold underline" href="/settings/connections">
          은행·카드 연동
        </Link>{' '}
        또는{' '}
        <Link className="font-semibold underline" href="/settings/excel">
          엑셀 가져오기
        </Link>
        를 이용해 주세요.
      </Alert>
      <Card>
        <CardHeader title="알림 수집 동의" />
        <label className="flex items-center justify-between gap-3 text-[14px]">
          <span>
            금융 앱 알림 수집에 동의합니다.
            <span className="block text-[12px] text-ink-500">
              아래 금융 앱의 알림만 분석하고, 다른 앱(메신저 등) 알림은 기기에서 즉시 무시해요.
            </span>
          </span>
          <Switch
            label="알림 수집 동의"
            checked={Boolean(s?.notificationCaptureConsentAt)}
            onChange={async (v) => {
              await api.patch('/api/settings', { notificationCaptureConsent: v });
              reload();
            }}
          />
        </label>
        {s?.notificationCaptureConsentAt && (
          <p className="mt-2 text-[12px] text-ink-500">
            동의 일시: {formatKstDateTime(s.notificationCaptureConsentAt)}
          </p>
        )}
        <details className="mt-3 text-[13px]">
          <summary className="cursor-pointer font-semibold text-ink-600">
            지원하는 금융 앱 ({Object.keys(FINANCIAL_APP_PACKAGES).length}개)
          </summary>
          <p className="mt-2 text-ink-600">
            {[...new Set(Object.values(FINANCIAL_APP_PACKAGES))].join(', ')}
          </p>
        </details>
      </Card>
      <TransferSetting />
      <CaptureLogs />
      <h2 className="section-title pt-2">알림 연동이 안 될 때</h2>
      <GuideCard
        guide={getGuide('notification-access-denied')!}
        actions={
          <Link href="/settings/support">
            <Button size="sm" variant="outline">
              고객지원 문의
            </Button>
          </Link>
        }
      />
      <GuideCard guide={getGuide('ios-capture-unavailable')!} />
    </div>
  );
}
