'use client';
import Link from 'next/link';
import { formatKstDateTime, getGuide, type SettingsDTO } from '@jeollo/shared';
import { CaptureLogs, TransferSetting } from '@/components/capture-widgets';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Card, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, Switch } from '@/components/ui/misc';
import { GuideCard } from '@/components/guide-card';

export default function SmsPage() {
  const { data: s, reload } = useApi<SettingsDTO>('/api/settings');
  const g = getGuide('sms-permission-denied')!;
  return (
    <div className="space-y-4">
      <h1 className="page-title">문자 연동</h1>
      <Alert tone="info" title="Android 앱 전용 기능">
        카드 승인·입출금 문자를 자동으로 읽어 가계부에 기록합니다. 휴대폰 권한은{' '}
        <b>절로착착 Android 앱</b>에서 허용해야 하며, 웹 브라우저에서는 문자에 접근할 수 없습니다.
        iPhone은 운영체제 정책상 다른 앱의 문자를 읽을 수 없어요 →{' '}
        <Link href="/transactions/paste" className="font-semibold underline">
          문자 붙여넣기
        </Link>
        를 이용하세요.
      </Alert>
      <Card>
        <CardHeader title="문자 수집 동의" />
        <label className="flex items-center justify-between gap-3 text-[14px]">
          <span>
            금융 거래 문자 수집에 동의합니다.
            <span className="block text-[12px] text-ink-500">
              카드사·은행 문자만 분석하며 개인 문자는 기기에서 바로 버립니다. 원문은 기본적으로
              저장하지 않아요.
            </span>
          </span>
          <Switch
            label="문자 수집 동의"
            checked={Boolean(s?.smsCaptureConsentAt)}
            onChange={async (v) => {
              await api.patch('/api/settings', { smsCaptureConsent: v });
              reload();
            }}
          />
        </label>
        {s?.smsCaptureConsentAt && (
          <p className="mt-2 text-[12px] text-ink-500">
            동의 일시: {formatKstDateTime(s.smsCaptureConsentAt)}
          </p>
        )}
        <label className="mt-4 flex items-center justify-between gap-3 border-t border-ink-100 pt-4 text-[14px]">
          <span>
            문자 원문 보관
            <span className="block text-[12px] text-ink-500">
              켜면 원문을 암호화해 보관해요(인식 오류 확인용). 끄면 저장된 원문도 즉시 삭제돼요.
            </span>
          </span>
          <Switch
            label="원문 보관"
            checked={Boolean(s?.storeRawMessages)}
            onChange={async (v) => {
              await api.patch('/api/settings', { storeRawMessages: v });
              reload();
            }}
          />
        </label>
      </Card>
      <TransferSetting />
      <CaptureLogs />
      <h2 className="section-title pt-2">문자 연동이 안 될 때</h2>
      <GuideCard
        guide={g}
        status={
          <p className="text-[13px] text-ink-600">
            휴대폰의 실제 권한 상태는 Android 앱에서만 확인할 수 있어요. 웹에서는 서버에 기록된 수집
            동의 상태만 표시합니다: <b>{s?.smsCaptureConsentAt ? '동의함' : '동의 안 함'}</b>
          </p>
        }
        actions={
          <Link href="/settings/support">
            <Button size="sm" variant="outline">
              고객지원 문의
            </Button>
          </Link>
        }
      />
      <GuideCard guide={getGuide('sms-not-recognized')!} />
    </div>
  );
}
