'use client';
import { useState } from 'react';
import { useAuth } from '@/lib/auth';
import { Card, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Select, Textarea } from '@/components/ui/form';
import { Alert } from '@/components/ui/misc';

const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@example.com';
const FAQ = [
  [
    'iPhone에서 문자 자동 기록이 되나요?',
    'iOS 정책상 다른 앱의 문자·알림을 읽을 수 없어요. 은행·카드 연동, 엑셀 가져오기, 문자 붙여넣기를 이용해 주세요.',
  ],
  [
    '내 계좌끼리 옮긴 돈이 지출로 잡혀요.',
    '출금·입금이 모두 들어오면 자동으로 제외돼요. 한쪽만 들어온 경우 거래를 눌러 유형을 "이체"로 바꾸거나 통계에서 제외할 수 있어요.',
  ],
  [
    '같은 결제가 두 번 기록됐어요.',
    '문자와 알림, 엑셀 등으로 같은 거래가 들어오면 중복 차단하지만, 금액·시각이 다르게 기록된 경우 놓칠 수 있어요. 하나를 삭제해 주세요.',
  ],
  [
    '은행 비밀번호를 입력해야 하나요?',
    '아니요. 절로착착은 은행 비밀번호를 받지 않아요. 금융기관 공식 인증 화면에서만 인증합니다.',
  ],
];

export default function SupportPage() {
  const { user } = useAuth();
  const [topic, setTopic] = useState('연동 문제');
  const [body, setBody] = useState('');
  const mailto = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`[절로착착 문의] ${topic}`)}&body=${encodeURIComponent(`${body}\n\n---\n계정: ${user?.email ?? ''}\n브라우저: ${typeof navigator !== 'undefined' ? navigator.userAgent : ''}`)}`;
  return (
    <div className="space-y-4">
      <h1 className="page-title">고객지원</h1>
      <Card>
        <CardHeader title="자주 묻는 질문" />
        <div className="space-y-2">
          {FAQ.map(([q, a]) => (
            <details key={q} className="rounded-xl bg-ink-50 p-3 text-[14px]">
              <summary className="cursor-pointer font-semibold">{q}</summary>
              <p className="mt-2 text-ink-700">{a}</p>
            </details>
          ))}
        </div>
      </Card>
      <Card>
        <CardHeader title="문의하기" desc="메일 앱이 열리며 아래 내용이 채워져요." />
        <Alert tone="warning" className="mb-3">
          문의 내용에 카드번호·계좌번호·비밀번호 등 민감정보를 적지 마세요. 문자 형식 문의는
          금액·이름을 가려서 보내 주세요.
        </Alert>
        <div className="space-y-3">
          <Field label="문의 유형" htmlFor="tp">
            <Select id="tp" value={topic} onChange={(e) => setTopic(e.target.value)}>
              {[
                '연동 문제',
                '문자·알림 인식',
                '엑셀 가져오기',
                '계정·보안',
                '기능 제안',
                '기타',
              ].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          </Field>
          <Field label="내용" htmlFor="bd">
            <Textarea id="bd" value={body} onChange={(e) => setBody(e.target.value)} />
          </Field>
          <a href={mailto}>
            <Button className="w-full" disabled={!body.trim()}>
              메일로 문의 보내기
            </Button>
          </a>
          <p className="text-[12px] text-ink-500">
            운영 시 NEXT_PUBLIC_SUPPORT_EMAIL 환경변수로 실제 고객센터 주소를 설정하세요. (현재:{' '}
            {SUPPORT_EMAIL})
          </p>
        </div>
      </Card>
    </div>
  );
}
