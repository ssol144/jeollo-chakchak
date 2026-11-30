'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { Alert } from '@/components/ui/misc';
import { api, errorMessage } from '@/lib/api';

function ResetForm() {
  const token = useSearchParams().get('token');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<{
    tone: 'success' | 'error' | 'info';
    text: string;
    link?: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  if (token) {
    return (
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setLoading(true);
          try {
            await api.post('/api/auth/password-reset/confirm', { token, password });
            setMsg({
              tone: 'success',
              text: '비밀번호가 변경되었습니다. 새 비밀번호로 로그인해 주세요.',
            });
          } catch (err) {
            setMsg({ tone: 'error', text: errorMessage(err) });
          } finally {
            setLoading(false);
          }
        }}
      >
        <h1 className="text-lg font-bold">새 비밀번호 설정</h1>
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
        <Field label="새 비밀번호" htmlFor="pw" hint="8자 이상, 영문과 숫자 포함">
          <Input
            id="pw"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
          />
        </Field>
        <Button type="submit" className="w-full" size="lg" loading={loading}>
          변경하기
        </Button>
        <Link href="/login" className="block text-center text-[13px] font-semibold text-brand-700">
          로그인으로
        </Link>
      </form>
    );
  }
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
          const r = await api.post<{ message: string; devResetUrl?: string }>(
            '/api/auth/password-reset/request',
            { email },
          );
          setMsg({ tone: 'info', text: r.message, link: r.devResetUrl });
        } catch (err) {
          setMsg({ tone: 'error', text: errorMessage(err) });
        } finally {
          setLoading(false);
        }
      }}
    >
      <h1 className="text-lg font-bold">비밀번호 재설정</h1>
      <p className="text-[13px] text-ink-500">
        가입한 이메일로 재설정 링크를 보내드려요. 링크는 30분간 유효합니다.
      </p>
      {msg && (
        <Alert tone={msg.tone}>
          {msg.text}
          {msg.link && (
            <span className="mt-1 block">
              [개발 모드 - 메일 서버 미설정]{' '}
              <a className="font-semibold underline" href={msg.link}>
                재설정 링크 열기
              </a>
            </span>
          )}
        </Alert>
      )}
      <Field label="이메일" htmlFor="email">
        <Input
          id="email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      <Button type="submit" className="w-full" size="lg" loading={loading}>
        재설정 링크 받기
      </Button>
      <Link href="/login" className="block text-center text-[13px] font-semibold text-brand-700">
        로그인으로
      </Link>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetForm />
    </Suspense>
  );
}
