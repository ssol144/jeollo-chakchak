'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { Alert } from '@/components/ui/misc';
import { api, errorMessage } from '@/lib/api';

function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get('next') || '/';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        try {
          await api.post('/api/auth/login', { email, password, platform: 'web' });
          router.replace(next.startsWith('/') && !next.startsWith('//') ? next : '/');
        } catch (err) {
          setError(errorMessage(err));
        } finally {
          setLoading(false);
        }
      }}
    >
      <h1 className="text-lg font-bold">로그인</h1>
      {error && <Alert tone="error">{error}</Alert>}
      <Field label="이메일" htmlFor="email">
        <Input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
        />
      </Field>
      <Field label="비밀번호" htmlFor="password">
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={loading}>
        로그인
      </Button>
      <div className="flex justify-between text-[13px]">
        <Link href="/signup" className="font-semibold text-brand-700">
          회원가입
        </Link>
        <Link href="/reset-password" className="text-ink-500">
          비밀번호를 잊으셨나요?
        </Link>
      </div>
      <p className="border-t border-ink-100 pt-3 text-center text-[12px] text-ink-400">
        카카오·네이버·Apple 로그인은 준비 중입니다.
      </p>
    </form>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
