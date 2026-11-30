'use client';
import { useState } from 'react';
import {
  INGEST_STATUS_LABEL,
  formatKRW,
  formatKstDateTime,
  type IngestResult,
  type ParsedFinancialMessage,
} from '@jeollo/shared';
import { api, errorMessage } from '@/lib/api';
import { Card, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/form';
import { Alert } from '@/components/ui/misc';

type Parsed = Omit<ParsedFinancialMessage, 'occurredAt'> & { occurredAt: string };

export default function PastePage() {
  const [text, setText] = useState('');
  const [parsed, setParsed] = useState<Parsed | null | undefined>(undefined);
  const [result, setResult] = useState<IngestResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="space-y-4">
      <h1 className="page-title">문자 붙여넣기로 등록</h1>
      <Alert tone="info">
        iPhone처럼 문자 자동 수집이 안 되는 환경에서 사용하세요. 카드·은행 문자를 길게 눌러 복사한
        뒤 아래에 붙여넣으면 금액·가맹점·일시를 자동으로 읽어요. 여러 건은 한 건씩 등록해 주세요.
      </Alert>
      <Card>
        <Textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setParsed(undefined);
            setResult(null);
          }}
          placeholder={
            '예) [Web발신]\n신한카드(1234)승인 홍*동 12,500원(일시불)11/24 12:30 스타벅스'
          }
          className="min-h-[140px]"
          aria-label="문자 내용"
        />
        <div className="mt-3 flex gap-2">
          <Button
            variant="secondary"
            disabled={!text.trim()}
            loading={busy && parsed === undefined}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                const r = await api.post<{ parsed: Parsed | null }>('/api/ingest/parse', { text });
                setParsed(r.parsed);
              } catch (e) {
                setError(errorMessage(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            분석하기
          </Button>
        </div>
      </Card>
      {error && <Alert tone="error">{error}</Alert>}
      {parsed === null && (
        <Alert tone="warning" title="금융 거래 문자로 인식하지 못했어요">
          카드 승인·입출금 문자인지 확인해 주세요. 인식되지 않는 형식은 거래를 직접 등록할 수
          있어요.
        </Alert>
      )}
      {parsed && (
        <Card>
          <CardHeader title="분석 결과" desc="저장 전에 확인해 주세요" />
          <dl className="grid grid-cols-[88px_1fr] gap-y-2 text-[14px]">
            <dt className="text-ink-500">구분</dt>
            <dd className="font-semibold">
              {parsed.isCancel
                ? '승인 취소'
                : parsed.transactionType === 'INCOME'
                  ? '입금(수입)'
                  : '출금·결제(지출)'}
            </dd>
            <dt className="text-ink-500">금액</dt>
            <dd className="num font-bold">{formatKRW(parsed.amount)}</dd>
            <dt className="text-ink-500">일시</dt>
            <dd>
              {formatKstDateTime(parsed.occurredAt)}
              {!parsed.hasExplicitTime && ' (시각 정보 없음)'}
            </dd>
            <dt className="text-ink-500">거래처</dt>
            <dd>{parsed.merchant ?? '-'}</dd>
            <dt className="text-ink-500">금융기관</dt>
            <dd>
              {parsed.institution ?? '-'} {parsed.cardLast4 && `(${parsed.cardLast4})`}
            </dd>
          </dl>
          {result ? (
            <Alert tone={result.status === 'CREATED' ? 'success' : 'info'} className="mt-4">
              {INGEST_STATUS_LABEL[result.status]}
            </Alert>
          ) : (
            <Button
              className="mt-4 w-full"
              loading={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const r = await api.request<{ results: IngestResult[] }>('/api/ingest/messages', {
                    method: 'POST',
                    query: { manual: true },
                    body: {
                      messages: [{ source: 'SMS', text, receivedAt: new Date().toISOString() }],
                    },
                  });
                  setResult(r.results[0]);
                } catch (e) {
                  setError(errorMessage(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              이대로 등록
            </Button>
          )}
        </Card>
      )}
    </div>
  );
}
