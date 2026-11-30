'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form';
import { Alert } from '@/components/ui/misc';
import { api, errorMessage } from '@/lib/api';

export default function SignupPage() {
  const router = useRouter();
  const [f, setF] = useState({ name: '', email: '', password: '', agree: false });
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
          await api.post('/api/auth/signup', {
            name: f.name,
            email: f.email,
            password: f.password,
            agreeTerms: f.agree,
            platform: 'web',
          });
          router.replace('/');
        } catch (err) {
          setError(errorMessage(err));
        } finally {
          setLoading(false);
        }
      }}
    >
      <h1 className="text-lg font-bold">회원가입</h1>
      {error && <Alert tone="error">{error}</Alert>}
      <Field label="이름" htmlFor="name" hint="내 계좌 간 이체를 알아보는 데에도 사용돼요.">
        <Input
          id="name"
          required
          value={f.name}
          onChange={(e) => setF({ ...f, name: e.target.value })}
          placeholder="홍길동"
          autoComplete="name"
        />
      </Field>
      <Field label="이메일" htmlFor="email">
        <Input
          id="email"
          type="email"
          required
          value={f.email}
          onChange={(e) => setF({ ...f, email: e.target.value })}
          autoComplete="email"
        />
      </Field>
      <Field label="비밀번호" htmlFor="password" hint="8자 이상, 영문과 숫자를 포함해 주세요.">
        <Input
          id="password"
          type="password"
          required
          value={f.password}
          onChange={(e) => setF({ ...f, password: e.target.value })}
          autoComplete="new-password"
        />
      </Field>
      <label className="flex items-start gap-2 text-[13px] text-ink-700">
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4 accent-brand-700"
          checked={f.agree}
          onChange={(e) => setF({ ...f, agree: e.target.checked })}
        />
        <span>
          [필수] 이용약관 및 개인정보 수집·이용에 동의합니다. 금융정보는 동의한 범위에서만 수집되며
          언제든 연동을 해제할 수 있습니다.
        </span>
      </label>
      <Button type="submit" size="lg" className="w-full" loading={loading}>
        가입하고 시작하기
      </Button>
      <p className="text-center text-[13px] text-ink-500">
        이미 계정이 있나요?{' '}
        <Link href="/login" className="font-semibold text-brand-700">
          로그인
        </Link>
      </p>
    </form>
  );
}
