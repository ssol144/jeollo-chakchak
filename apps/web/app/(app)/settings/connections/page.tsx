'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Plus, RefreshCw, Unlink, RotateCcw } from 'lucide-react';
import {
  ACCOUNT_TYPE_LABEL,
  formatKRW,
  formatKstDateTime,
  getGuide,
  type ConnectionDTO,
} from '@jeollo/shared';
import { api, errorMessage, ApiError } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Select } from '@/components/ui/form';
import { Alert, Badge, Dialog, Empty, Spinner } from '@/components/ui/misc';
import { useToast } from '@/components/ui/toast';
import { GuideCard } from '@/components/guide-card';

interface Institutions {
  mode: 'MOCK' | 'LIVE';
  notice: string;
  institutions: Array<{ code: string; name: string; type: string }>;
  simulateErrors: Array<{ code: string; label: string }>;
}
const TYPE_LABEL: Record<string, string> = {
  BANK: '은행',
  CARD: '카드',
  SECURITIES: '증권',
  EASY_PAY: '간편결제',
  SAVINGS: '저축',
};
const STATUS: Record<string, [string, 'green' | 'red' | 'yellow' | 'gray']> = {
  CONNECTED: ['연결됨', 'green'],
  SYNCING: ['동기화 중', 'yellow'],
  ERROR: ['오류', 'red'],
  EXPIRED: ['재연결 필요', 'red'],
  DISCONNECTED: ['인증 대기', 'gray'],
};

export default function ConnectionsPage() {
  const toast = useToast();
  const { data: inst } = useApi<Institutions>('/api/connections/institutions');
  const { data: conns, loading, reload } = useApi<ConnectionDTO[]>('/api/connections');
  const [adding, setAdding] = useState(false);
  const [code, setCode] = useState('');
  const [consent, setConsent] = useState(false);
  const [simulate, setSimulate] = useState('');
  const [simulateSync, setSimulateSync] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ message: string; guideId?: string } | null>(null);

  async function connect() {
    setBusy('connect');
    setFailure(null);
    try {
      const r = await api.post<{
        kind: 'REDIRECT' | 'DONE';
        url?: string;
        connectionId?: string;
        sync?: { ok: boolean; added: number; message?: string };
      }>('/api/connections', {
        institutionCode: code,
        consent,
        simulateError: simulate || undefined,
        simulateSyncError: simulateSync || undefined,
      });
      if (r.kind === 'REDIRECT' && r.url) {
        sessionStorage.setItem('jc_conn_pending', r.connectionId ?? '');
        window.location.href = r.url; // 금융결제원 인증 화면 (사용자가 직접 인증)
        return;
      }
      toast(
        r.sync?.ok ? `연결 완료 · ${r.sync.added}건 가져옴` : '연결은 되었지만 동기화에 실패했어요',
        r.sync?.ok ? 'default' : 'error',
      );
      setAdding(false);
      setCode('');
      setConsent(false);
      reload();
    } catch (e) {
      setFailure({
        message: errorMessage(e),
        guideId: e instanceof ApiError ? e.guideId : undefined,
      });
    } finally {
      setBusy(null);
    }
  }

  async function act(c: ConnectionDTO, action: 'sync' | 'reconnect' | 'disconnect') {
    if (action === 'disconnect') {
      const del = confirm(
        `${c.institutionName} 연동을 해제할까요?\n\n[확인] 연동만 해제 (가져온 거래는 유지)\n해제 후 거래도 지우려면 다음 질문에서 선택하세요.`,
      );
      if (!del) return;
      const withData = confirm('이 연동으로 가져온 거래내역도 함께 삭제할까요?');
      await api.del(`/api/connections/${c.id}${withData ? '?deleteData=true' : ''}`);
      toast('연동을 해제했어요. 금융 토큰은 즉시 삭제됩니다.');
      return reload();
    }
    setBusy(c.id);
    try {
      const r = await api.post<{
        kind?: string;
        url?: string;
        sync?: { ok: boolean; added: number; message?: string };
      }>(`/api/connections/${c.id}/${action}`);
      if (r.kind === 'REDIRECT' && r.url) {
        sessionStorage.setItem('jc_conn_pending', c.id);
        window.location.href = r.url;
        return;
      }
      toast(
        r.sync?.ok ? `동기화 완료 · 새 거래 ${r.sync.added}건` : `실패: ${r.sync?.message}`,
        r.sync?.ok ? 'default' : 'error',
      );
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(null);
      reload();
    }
  }

  const groups = (inst?.institutions ?? []).reduce<Record<string, Institutions['institutions']>>(
    (acc, i) => ({ ...acc, [i.type]: [...(acc[i.type] ?? []), i] }),
    {},
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="page-title">은행 및 카드 연동</h1>
        <Button
          size="sm"
          onClick={() => {
            setAdding(true);
            setFailure(null);
          }}
        >
          <Plus className="h-4 w-4" /> 연결 추가
        </Button>
      </div>
      {inst && (
        <Alert
          tone={inst.mode === 'MOCK' ? 'warning' : 'info'}
          title={inst.mode === 'MOCK' ? 'Mock(모의) 모드' : '오픈뱅킹 연동'}
        >
          {inst.notice}
        </Alert>
      )}
      <Alert tone="info">
        절로착착은 은행·카드 비밀번호를 받거나 저장하지 않습니다. 금융기관이 공식 제공하는 인증
        절차로만 연결하며, 발급된 접근 토큰은 암호화해 보관합니다. 연결할 수 없는 금융기관은{' '}
        <Link href="/settings/excel" className="font-semibold underline">
          엑셀 가져오기
        </Link>
        를 이용해 주세요.
      </Alert>
      {loading && !conns ? (
        <Spinner />
      ) : conns?.length ? (
        <div className="space-y-3">
          {conns.map((c) => (
            <Card key={c.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="flex items-center gap-2 text-[16px] font-bold">
                    {c.institutionName} {c.isMock && <Badge tone="yellow">Mock</Badge>}
                    <Badge tone={STATUS[c.status][1]}>{STATUS[c.status][0]}</Badge>
                  </p>
                  <p className="mt-0.5 text-[12px] text-ink-500">
                    마지막 동기화 {c.lastSyncedAt ? formatKstDateTime(c.lastSyncedAt) : '-'}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    loading={busy === c.id}
                    onClick={() => act(c, 'sync')}
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> 동기화
                  </Button>
                  {(c.status === 'EXPIRED' || c.status === 'ERROR') && (
                    <Button size="sm" variant="secondary" onClick={() => act(c, 'reconnect')}>
                      <RotateCcw className="h-3.5 w-3.5" /> 다시 연결
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => act(c, 'disconnect')}
                    aria-label="연동 해제"
                  >
                    <Unlink className="h-3.5 w-3.5" /> 해제
                  </Button>
                </div>
              </div>
              {c.lastErrorCode && (
                <Alert tone="error" className="mt-3" title={c.lastErrorMessage ?? '연동 오류'}>
                  {c.guideId && (
                    <Link
                      href={`/settings/troubleshooting#${c.guideId}`}
                      className="font-semibold underline"
                    >
                      원인과 해결 방법 보기 →
                    </Link>
                  )}
                </Alert>
              )}
              <ul className="mt-3 divide-y divide-ink-100 text-[14px]">
                {c.accounts.map((a) => (
                  <li key={a.id} className="flex justify-between py-2">
                    <span>
                      {a.name}{' '}
                      <span className="text-[12px] text-ink-500">
                        {ACCOUNT_TYPE_LABEL[a.type as keyof typeof ACCOUNT_TYPE_LABEL]} ·{' '}
                        {a.maskedNumber}
                      </span>
                    </span>
                    <span className="num font-semibold">{formatKRW(a.balance)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <Empty
            title="연결된 금융기관이 없어요"
            desc="은행·카드를 연결하면 거래내역이 자동으로 들어와요."
          />
        </Card>
      )}

      <Dialog
        open={adding}
        onClose={() => setAdding(false)}
        title="금융기관 연결"
        wide
        footer={
          <Button
            className="flex-1"
            size="lg"
            disabled={!code || !consent}
            loading={busy === 'connect'}
            onClick={connect}
          >
            연결하기
          </Button>
        }
      >
        <div className="space-y-4">
          {failure && (
            <>
              <Alert tone="error" title="연결하지 못했어요">
                {failure.message}
              </Alert>
              {failure.guideId && getGuide(failure.guideId) && (
                <GuideCard
                  guide={getGuide(failure.guideId)!}
                  defaultOpen
                  actions={
                    <Button size="sm" onClick={connect}>
                      다시 시도
                    </Button>
                  }
                />
              )}
            </>
          )}
          {Object.entries(groups).map(([type, list]) => (
            <div key={type}>
              <p className="mb-2 text-[13px] font-bold text-ink-500">{TYPE_LABEL[type] ?? type}</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {list.map((i) => {
                  const connected = conns?.some((c) => c.institutionCode === i.code);
                  return (
                    <button
                      key={i.code}
                      disabled={connected}
                      onClick={() => setCode(i.code)}
                      className={`rounded-xl border p-3 text-left text-[14px] font-semibold ${code === i.code ? 'border-brand-600 bg-brand-50' : 'border-ink-200'} disabled:opacity-40`}
                    >
                      {i.name}
                      {connected && <span className="block text-[11px] font-normal">연결됨</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <label className="flex items-start gap-2 rounded-xl bg-ink-50 p-3 text-[13px]">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-brand-700"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>
              [필수] 선택한 금융기관의 계좌·카드 목록, 잔액, 거래내역을 가계부 작성 목적으로
              조회하는 데 동의합니다. 동의는 연동 해제로 언제든 철회할 수 있습니다.
            </span>
          </label>
          {inst?.mode === 'MOCK' && (
            <details className="rounded-xl border border-dashed border-ink-200 p-3 text-[13px]">
              <summary className="cursor-pointer font-semibold text-ink-600">
                개발용: 오류 상황 시뮬레이션
              </summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="연결 시 오류" htmlFor="se">
                  <Select id="se" value={simulate} onChange={(e) => setSimulate(e.target.value)}>
                    <option value="">없음 (정상)</option>
                    {inst.simulateErrors.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="동기화 시 오류" htmlFor="ss">
                  <Select
                    id="ss"
                    value={simulateSync}
                    onChange={(e) => setSimulateSync(e.target.value)}
                  >
                    <option value="">없음 (정상)</option>
                    {inst.simulateErrors.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            </details>
          )}
        </div>
      </Dialog>
    </div>
  );
}
