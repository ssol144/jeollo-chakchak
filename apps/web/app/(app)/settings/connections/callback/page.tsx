'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { api, errorMessage, ApiError } from '@/lib/api';
import { Alert, Spinner } from '@/components/ui/misc';
import { Card } from '@/components/ui/card';

/** 금융결제원 오픈뱅킹 인증 후 돌아오는 페이지 (LIVE 모드) */
function Callback() {
  const sp = useSearchParams();
  const [state, setState] = useState<{ ok: boolean; msg: string; guideId?: string } | null>(null);
  useEffect(() => {
    const code = sp.get('code');
    const st = sp.get('state');
    const connectionId = sessionStorage.getItem('jc_conn_pending');
    if (!code || !st || !connectionId) {
      setState({
        ok: false,
        msg: sp.get('error_description') ?? '인증이 취소되었거나 올바르지 않은 접근입니다.',
      });
      return;
    }
    api
      .post('/api/connections/callback', { code, state: st, connectionId })
      .then(() => setState({ ok: true, msg: '연결이 완료되었습니다.' }))
      .catch((e) =>
        setState({
          ok: false,
          msg: errorMessage(e),
          guideId: e instanceof ApiError ? e.guideId : undefined,
        }),
      )
      .finally(() => sessionStorage.removeItem('jc_conn_pending'));
  }, [sp]);
  if (!state) return <Spinner />;
  return (
    <Card className="space-y-3">
      <Alert tone={state.ok ? 'success' : 'error'}>{state.msg}</Alert>
      {state.guideId && (
        <Link
          className="font-semibold text-brand-700"
          href={`/settings/troubleshooting#${state.guideId}`}
        >
          해결 방법 보기
        </Link>
      )}
      <Link className="block font-semibold text-brand-700" href="/settings/connections">
        연동 화면으로
      </Link>
    </Card>
  );
}

export default function CallbackPage() {
  return (
    <Suspense>
      <Callback />
    </Suspense>
  );
}
