'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  GUIDE_CATEGORY_LABEL,
  TROUBLESHOOTING_GUIDES,
  formatKstDateTime,
  type GuideCategory,
} from '@jeollo/shared';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Card, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, Badge, Segmented } from '@/components/ui/misc';
import { useToast } from '@/components/ui/toast';
import { GuideCard } from '@/components/guide-card';

interface Status {
  bankMode: 'MOCK' | 'LIVE';
  connections: Array<{
    id: string;
    institutionName: string;
    status: string;
    errorCode: string | null;
    errorMessage: string | null;
    lastSyncedAt: string | null;
    guideId: string | null;
  }>;
  capture: {
    smsConsentAt: string | null;
    notificationConsentAt: string | null;
    lastCapture: { at: string; summary: string | null } | null;
  };
  lastImportFailure: {
    at: string;
    fileName: string;
    errorCode: string | null;
    guideId: string | null;
  } | null;
  lastDeviceSync: { at: string; status: string } | null;
}

type Filter = 'ALL' | GuideCategory;

export default function TroubleshootingPage() {
  const toast = useToast();
  const { data: s, reload } = useApi<Status>('/api/troubleshooting/status');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [hash, setHash] = useState('');
  useEffect(() => {
    const h = window.location.hash.slice(1);
    setHash(h);
    if (h)
      setTimeout(() => document.getElementById(h)?.scrollIntoView({ behavior: 'smooth' }), 100);
  }, []);
  const guides = TROUBLESHOOTING_GUIDES.filter((g) => filter === 'ALL' || g.category === filter);
  const problems = (s?.connections ?? []).filter((c) => c.errorCode);

  const statusFor = (category: GuideCategory): React.ReactNode => {
    if (!s) return null;
    if (category === 'BANK_API') {
      return (
        <div className="space-y-1 text-[13px]">
          <p>
            연동 모드: <b>{s.bankMode === 'MOCK' ? 'Mock(모의)' : '실서비스'}</b>
          </p>
          {s.connections.length ? (
            s.connections.map((c) => (
              <p key={c.id}>
                {c.institutionName}:{' '}
                <Badge tone={c.errorCode ? 'red' : 'green'}>
                  {c.errorCode ? c.errorMessage : '정상'}
                </Badge>{' '}
                {c.lastSyncedAt && (
                  <span className="text-ink-500">
                    최근 동기화 {formatKstDateTime(c.lastSyncedAt)}
                  </span>
                )}
              </p>
            ))
          ) : (
            <p className="text-ink-500">연결된 금융기관 없음</p>
          )}
        </div>
      );
    }
    if (category === 'SMS' || category === 'NOTIFICATION') {
      const at = category === 'SMS' ? s.capture.smsConsentAt : s.capture.notificationConsentAt;
      return (
        <div className="space-y-1 text-[13px]">
          <p>
            서버에 기록된 수집 동의:{' '}
            <b>{at ? `동의함 (${formatKstDateTime(at)})` : '동의 안 함'}</b>
          </p>
          <p>
            최근 수집:{' '}
            {s.capture.lastCapture ? formatKstDateTime(s.capture.lastCapture.at) : '기록 없음'}
          </p>
          <p className="text-ink-500">
            휴대폰의 실제 권한 허용 여부는 Android 앱에서만 확인할 수 있어 웹에서는 표시하지 않아요.
          </p>
        </div>
      );
    }
    if (category === 'EXCEL') {
      return (
        <p className="text-[13px]">
          {s.lastImportFailure
            ? `최근 실패: ${s.lastImportFailure.fileName} (${formatKstDateTime(s.lastImportFailure.at)})`
            : '최근 실패 기록 없음'}
        </p>
      );
    }
    if (category === 'SYNC')
      return (
        <p className="text-[13px]">
          {s.lastDeviceSync
            ? `최근 기기 동기화: ${formatKstDateTime(s.lastDeviceSync.at)} · ${s.lastDeviceSync.status}`
            : '기록 없음'}
        </p>
      );
    return null;
  };

  return (
    <div className="space-y-4">
      <h1 className="page-title">연동 문제 해결 센터</h1>
      <p className="text-[14px] text-ink-600">
        연동이 안 되면 원인과 해결 방법을 단계별로 안내해 드려요.
      </p>
      {problems.length > 0 ? (
        <Card>
          <CardHeader title="지금 해결이 필요한 문제" />
          <ul className="space-y-2">
            {problems.map((c) => (
              <li
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-red-50 p-3 text-[14px]"
              >
                <span>
                  <b>{c.institutionName}</b> · {c.errorMessage}
                </span>
                <span className="flex gap-2">
                  {c.guideId && (
                    <a
                      href={`#${c.guideId}`}
                      className="font-semibold text-brand-700"
                      onClick={() => {
                        setFilter('ALL');
                        setHash(c.guideId!);
                      }}
                    >
                      해결 방법
                    </a>
                  )}
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      const r = await api
                        .post<{
                          sync?: { ok: boolean; message?: string };
                        }>(
                          `/api/connections/${c.id}/${c.errorCode === 'AUTH_EXPIRED' ? 'reconnect' : 'sync'}`,
                        )
                        .catch(() => null);
                      toast(
                        r?.sync?.ok
                          ? '다시 연결되었어요'
                          : `아직 실패: ${r?.sync?.message ?? '잠시 후 다시 시도해 주세요'}`,
                        r?.sync?.ok ? 'default' : 'error',
                      );
                      reload();
                    }}
                  >
                    다시 연결하기
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        s && <Alert tone="success">현재 서버에서 확인된 연동 오류가 없어요.</Alert>
      )}
      <div className="overflow-x-auto">
        <Segmented<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'ALL', label: '전체' },
            ...(Object.keys(GUIDE_CATEGORY_LABEL) as GuideCategory[]).map((k) => ({
              value: k,
              label: GUIDE_CATEGORY_LABEL[k],
            })),
          ]}
        />
      </div>
      <div className="space-y-3">
        {guides.map((g) => (
          <GuideCard
            key={g.id}
            guide={g}
            defaultOpen={hash === g.id}
            status={statusFor(g.category)}
            actions={
              <>
                {g.actions.includes('RECONNECT') || g.actions.includes('RETRY_SYNC') ? (
                  <Link href="/settings/connections">
                    <Button size="sm">연동 화면으로</Button>
                  </Link>
                ) : null}
                {g.actions.includes('GO_EXCEL_IMPORT') || g.actions.includes('UPLOAD_AGAIN') ? (
                  <Link href="/settings/excel">
                    <Button size="sm" variant="secondary">
                      엑셀 가져오기
                    </Button>
                  </Link>
                ) : null}
                {(g.actions.includes('OPEN_APP_SETTINGS') ||
                  g.actions.includes('OPEN_NOTIFICATION_LISTENER_SETTINGS')) && (
                  <span className="text-[12px] text-ink-500">
                    ‘설정 열기’ 버튼은 Android 앱의 같은 화면에서 제공돼요.
                  </span>
                )}
                <Link href="/settings/support">
                  <Button size="sm" variant="outline">
                    고객지원 문의
                  </Button>
                </Link>
              </>
            }
          />
        ))}
      </div>
    </div>
  );
}
