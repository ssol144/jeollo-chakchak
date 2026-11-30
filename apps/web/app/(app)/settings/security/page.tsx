'use client';
import { useState } from 'react';
import { formatKstDateTime } from '@jeollo/shared';
import { api, errorMessage } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Card, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { Alert, Badge } from '@/components/ui/misc';
import { useToast } from '@/components/ui/toast';

export default function SecurityPage() {
  const toast = useToast();
  const { data: sessions } = useApi<
    Array<{
      id: string;
      platform: string | null;
      userAgent: string | null;
      createdAt: string;
      current: boolean;
    }>
  >('/api/me/sessions');
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [del, setDel] = useState({ password: '', confirm: '' });
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <h1 className="page-title">보안 설정</h1>
      <Card>
        <CardHeader title="비밀번호 변경" desc="변경하면 다른 기기에서는 로그아웃돼요." />
        {err && (
          <Alert tone="error" className="mb-3">
            {err}
          </Alert>
        )}
        <div className="space-y-3">
          <Field label="현재 비밀번호" htmlFor="cp">
            <Input
              id="cp"
              type="password"
              autoComplete="current-password"
              value={pw.currentPassword}
              onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })}
            />
          </Field>
          <Field label="새 비밀번호" htmlFor="np" hint="8자 이상, 영문과 숫자 포함">
            <Input
              id="np"
              type="password"
              autoComplete="new-password"
              value={pw.newPassword}
              onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
            />
          </Field>
          <Button
            onClick={async () => {
              setErr(null);
              try {
                await api.post('/api/me/password', pw);
                setPw({ currentPassword: '', newPassword: '' });
                toast('비밀번호를 변경했어요');
              } catch (e) {
                setErr(errorMessage(e));
              }
            }}
          >
            변경
          </Button>
        </div>
      </Card>
      <Card>
        <CardHeader
          title="로그인된 기기"
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                if (!confirm('모든 기기에서 로그아웃할까요?')) return;
                await api.post('/api/me/logout-all');
                window.location.href = '/login';
              }}
            >
              전체 로그아웃
            </Button>
          }
        />
        <ul className="divide-y divide-ink-100 text-[13px]">
          {(sessions ?? []).map((s) => (
            <li key={s.id} className="py-2.5">
              <p className="font-semibold">
                {s.platform === 'web'
                  ? '웹 브라우저'
                  : s.platform === 'ios'
                    ? 'iPhone 앱'
                    : s.platform === 'android'
                      ? 'Android 앱'
                      : '기기'}{' '}
                {s.current && <Badge tone="green">현재 기기</Badge>}
              </p>
              <p className="truncate text-ink-500">
                {s.userAgent ?? '-'} · {formatKstDateTime(s.createdAt)} 로그인
              </p>
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <CardHeader title="개인정보 보호" />
        <ul className="list-disc space-y-1 pl-5 text-[13px] text-ink-700">
          <li>비밀번호는 bcrypt 해시로만 저장되며 누구도 원문을 볼 수 없어요.</li>
          <li>
            은행·카드 비밀번호는 받거나 저장하지 않아요. 금융 연동 토큰은 AES-256으로 암호화해
            보관해요.
          </li>
          <li>문자·알림 원문은 기본적으로 저장하지 않아요. (설정 → 문자 연동에서 변경)</li>
          <li>연동 해제 시 금융 토큰은 즉시 삭제돼요.</li>
        </ul>
      </Card>
      <Card className="border border-red-100">
        <CardHeader
          title="계정 탈퇴"
          desc="모든 거래·예산·자산·연동 정보가 즉시 삭제되며 복구할 수 없어요. 필요하면 먼저 데이터 백업을 받아 두세요."
        />
        <div className="space-y-3">
          <Field label="비밀번호" htmlFor="dp">
            <Input
              id="dp"
              type="password"
              value={del.password}
              onChange={(e) => setDel({ ...del, password: e.target.value })}
            />
          </Field>
          <Field label="확인을 위해 '탈퇴합니다'를 입력하세요" htmlFor="dc">
            <Input
              id="dc"
              value={del.confirm}
              onChange={(e) => setDel({ ...del, confirm: e.target.value })}
            />
          </Field>
          <Button
            variant="danger"
            disabled={del.confirm !== '탈퇴합니다' || !del.password}
            onClick={async () => {
              try {
                await api.del('/api/me', del);
                window.location.href = '/signup';
              } catch (e) {
                toast(errorMessage(e), 'error');
              }
            }}
          >
            계정 영구 삭제
          </Button>
        </div>
      </Card>
    </div>
  );
}
