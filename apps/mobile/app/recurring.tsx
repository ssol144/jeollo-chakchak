import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { formatKRW, formatKstDate } from '@jeollo/shared';
import { api, errorMessage } from '../src/lib/api';
import { useApi } from '../src/lib/hooks';
import { Button, Card, Empty, Field, Screen, Toggle, s } from '../src/components/ui';
import { t } from '../src/theme';

interface Rec {
  id: string;
  name: string;
  amount: string;
  type: string;
  frequency: string;
  dayOfPeriod: number;
  nextDate: string;
  isSubscription: boolean;
  isActive: boolean;
}

export default function Recurring() {
  const { data, reload } = useApi<{ items: Rec[]; monthlySubscriptionTotal: string }>(
    '/api/recurring',
  );
  const [f, setF] = useState<{ name: string; amount: string; day: string; sub: boolean } | null>(
    null,
  );
  return (
    <Screen onRefresh={reload}>
      {data && (
        <Card>
          <Text style={{ fontWeight: '800' }}>
            구독 월 환산 {formatKRW(data.monthlySubscriptionTotal)}
          </Text>
        </Card>
      )}
      <Card
        title="정기 지출·구독"
        action={
          <Text
            style={{ color: t.brand, fontWeight: '700' }}
            onPress={() => setF({ name: '', amount: '', day: '1', sub: false })}
          >
            + 추가
          </Text>
        }
      >
        {data?.items.length ? (
          data.items.map((r) => (
            <Pressable
              key={r.id}
              onLongPress={() =>
                Alert.alert('삭제', `${r.name}을(를) 삭제할까요?`, [
                  { text: '취소' },
                  {
                    text: '삭제',
                    style: 'destructive',
                    onPress: async () => {
                      await api.del(`/api/recurring/${r.id}`);
                      reload();
                    },
                  },
                ])
              }
              style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}
            >
              <View>
                <Text style={{ fontWeight: '700' }}>
                  {r.name} {r.isSubscription ? '· 구독' : ''}
                </Text>
                <Text style={s.sub}>
                  {r.frequency === 'MONTHLY'
                    ? `매월 ${r.dayOfPeriod}일`
                    : r.frequency === 'WEEKLY'
                      ? '매주'
                      : '매년'}{' '}
                  · 다음 {formatKstDate(r.nextDate)}
                </Text>
              </View>
              <Text style={{ fontWeight: '800' }}>{formatKRW(r.amount)}</Text>
            </Pressable>
          ))
        ) : (
          <Empty title="등록된 정기 지출이 없어요" />
        )}
      </Card>
      {f && (
        <Card title="매월 정기 지출 추가" style={{ gap: 10 }}>
          <Field
            label="이름"
            value={f.name}
            onChangeText={(name) => setF({ ...f, name })}
            placeholder="예: 넷플릭스"
          />
          <Field
            label="금액"
            keyboardType="number-pad"
            value={f.amount}
            onChangeText={(v) => setF({ ...f, amount: v.replace(/\D/g, '') })}
          />
          <Field
            label="결제일 (매월)"
            keyboardType="number-pad"
            value={f.day}
            onChangeText={(v) => setF({ ...f, day: v.replace(/\D/g, '') })}
          />
          <Toggle label="구독 서비스" value={f.sub} onChange={(sub) => setF({ ...f, sub })} />
          <Button
            title="저장"
            disabled={!f.name || !f.amount}
            onPress={async () => {
              try {
                await api.post('/api/recurring', {
                  name: f.name,
                  amount: f.amount,
                  type: 'EXPENSE',
                  frequency: 'MONTHLY',
                  dayOfPeriod: f.day || '1',
                  isSubscription: f.sub,
                });
                setF(null);
                reload();
              } catch (e) {
                Alert.alert('저장 실패', errorMessage(e));
              }
            }}
          />
        </Card>
      )}
    </Screen>
  );
}
