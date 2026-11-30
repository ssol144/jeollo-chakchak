'use client';
import {
  INGEST_STATUS_LABEL,
  formatKstDateTime,
  type SettingsDTO,
  type IngestResultStatus,
} from '@jeollo/shared';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Card, CardHeader } from '@/components/ui/card';
import { Switch } from '@/components/ui/misc';

export function CaptureLogs() {
  const { data } =
    useApi<
      Array<{ id: string; at: string; summary: string | null; added: number; skipped: number }>
    >('/api/ingest/logs');
  return (
    <Card>
      <CardHeader
        title="최근 인식 결과"
        desc="문자·알림 내용은 기록하지 않고 처리 결과만 보여드려요."
      />
      {data?.length ? (
        <ul className="space-y-1.5 text-[13px]">
          {data.map((l) => (
            <li key={l.id} className="flex justify-between gap-2">
              <span className="text-ink-500">{formatKstDateTime(l.at)}</span>
              <span className="text-right">
                {(l.summary ?? '')
                  .split(',')
                  .filter(Boolean)
                  .map((p) => {
                    const [k, v] = p.split(':');
                    return `${INGEST_STATUS_LABEL[k as IngestResultStatus] ?? k} ${v}건`;
                  })
                  .join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-ink-500">아직 수집된 기록이 없어요.</p>
      )}
    </Card>
  );
}

export function TransferSetting() {
  const { data, reload } = useApi<SettingsDTO>('/api/settings');
  if (!data) return null;
  return (
    <Card>
      <CardHeader
        title="내 계좌 간 이체"
        desc="A은행 → B은행처럼 내 돈을 옮긴 거래는 수입·지출이 아니에요."
      />
      <label className="flex items-center justify-between gap-3 text-[14px]">
        <span>
          <b>자동 기록하지 않기</b>
          <span className="block text-[12px] text-ink-500">
            출금·입금 짝이 확인되면 내역에 남기지 않아요. 끄면 &apos;이체&apos;로 기록하고
            통계에서만 제외해요.
          </span>
        </span>
        <Switch
          label="내 계좌 간 이체 기록 안 함"
          checked={data.selfTransferMode === 'SKIP'}
          onChange={async (v) => {
            await api.patch('/api/settings', {
              selfTransferMode: v ? 'SKIP' : 'RECORD_AS_TRANSFER',
            });
            reload();
          }}
        />
      </label>
      <p className="mt-2 text-[12px] text-ink-500">
        한쪽만 들어왔는데 상대방이 본인 이름이면 삭제하지 않고 &apos;이체(추정)&apos;로 표시해
        통계에서 제외해요. 잘못 판단된 경우 거래를 눌러 &apos;통계에 포함&apos;할 수 있어요.
        카드대금 출금도 카드 사용분과 이중으로 계산되지 않게 제외돼요.
      </p>
    </Card>
  );
}
