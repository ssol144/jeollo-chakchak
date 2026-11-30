import { useState } from 'react';
import { Text, TextInput } from 'react-native';
import {
  INGEST_STATUS_LABEL,
  formatKRW,
  formatKstDateTime,
  type IngestResult,
} from '@jeollo/shared';
import { api, errorMessage } from '../src/lib/api';
import { Button, Card, Notice, Screen, s } from '../src/components/ui';

/** iPhone 등 자동 수집이 불가능한 환경의 대체 수단: 문자 복사 → 붙여넣기 */
export default function Paste() {
  const [text, setText] = useState('');
  const [parsed, setParsed] = useState<any | null | undefined>(undefined);
  const [result, setResult] = useState<IngestResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Screen>
      <Notice>
        카드·은행 문자를 길게 눌러 복사한 뒤 붙여넣으면 금액·가맹점·일시를 자동으로 읽어요.
      </Notice>
      <Card>
        <TextInput
          multiline
          value={text}
          onChangeText={(v) => {
            setText(v);
            setParsed(undefined);
            setResult(null);
          }}
          placeholder="문자 내용을 붙여넣으세요"
          style={[s.input, { height: 120, textAlignVertical: 'top', paddingTop: 10 }]}
          accessibilityLabel="문자 내용"
        />
        <Button
          title="분석하기"
          variant="secondary"
          disabled={!text.trim()}
          onPress={async () => {
            try {
              setParsed(
                (await api.post<{ parsed: unknown }>('/api/ingest/parse', { text })).parsed,
              );
            } catch (e) {
              setErr(errorMessage(e));
            }
          }}
        />
      </Card>
      {err && <Notice tone="error">{err}</Notice>}
      {parsed === null && (
        <Notice tone="warning" title="금융 거래 문자로 인식하지 못했어요">
          카드 승인·입출금 문자인지 확인해 주세요.
        </Notice>
      )}
      {parsed && (
        <Card title="분석 결과">
          <Text>
            구분:{' '}
            {parsed.isCancel
              ? '승인 취소'
              : parsed.transactionType === 'INCOME'
                ? '입금(수입)'
                : '출금·결제(지출)'}
          </Text>
          <Text>금액: {formatKRW(parsed.amount)}</Text>
          <Text>일시: {formatKstDateTime(parsed.occurredAt)}</Text>
          <Text>
            거래처: {parsed.merchant ?? '-'} · {parsed.institution ?? '-'}
          </Text>
          {result ? (
            <Notice tone="success">{INGEST_STATUS_LABEL[result.status]}</Notice>
          ) : (
            <Button
              title="이대로 등록"
              onPress={async () => {
                const r = await api.request<{ results: IngestResult[] }>('/api/ingest/messages', {
                  method: 'POST',
                  query: { manual: true },
                  body: {
                    messages: [{ source: 'SMS', text, receivedAt: new Date().toISOString() }],
                  },
                });
                setResult(r.results[0]);
              }}
            />
          )}
        </Card>
      )}
    </Screen>
  );
}
