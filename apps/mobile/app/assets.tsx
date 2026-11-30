import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import {
  ACCOUNT_TYPE_LABEL,
  ASSET_TYPES,
  ASSET_TYPE_LABEL,
  LIABILITY_TYPES,
  LIABILITY_TYPE_LABEL,
  formatKRW,
  type AccountDTO,
  type NetWorthDTO,
} from '@jeollo/shared';
import { api, errorMessage } from '../src/lib/api';
import { useApi } from '../src/lib/hooks';
import { Button, Card, Field, Money, Screen, s } from '../src/components/ui';
import { t } from '../src/theme';

type Item = { id: string; name: string; type: string; value?: string; balance?: string };

export default function Assets() {
  const nw = useApi<NetWorthDTO>('/api/networth');
  const acc = useApi<AccountDTO[]>('/api/accounts');
  const assets = useApi<Item[]>('/api/assets');
  const liab = useApi<Item[]>('/api/liabilities');
  const [form, setForm] = useState<{
    kind: 'asset' | 'liability';
    name: string;
    type: string;
    amount: string;
  } | null>(null);
  const reload = () => {
    nw.reload();
    acc.reload();
    assets.reload();
    liab.reload();
  };
  const del = (path: string) =>
    Alert.alert('삭제', '삭제할까요?', [
      { text: '취소' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: async () => {
          await api.del(path);
          reload();
        },
      },
    ]);
  return (
    <Screen onRefresh={reload}>
      {nw.data && (
        <View style={{ backgroundColor: t.brand, borderRadius: 20, padding: 18, gap: 4 }}>
          <Text style={{ color: '#D1FAE5' }}>순자산</Text>
          <Text style={{ color: '#fff', fontSize: 26, fontWeight: '800' }}>
            {formatKRW(nw.data.netWorth)}
          </Text>
          <Text style={{ color: '#D1FAE5' }}>
            총자산 {formatKRW(nw.data.totalAssets)} · 총부채 {formatKRW(nw.data.totalLiabilities)}
          </Text>
        </View>
      )}
      <Card title="계좌·카드·현금">
        {(acc.data ?? []).map((a) => (
          <View key={a.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text>
              {a.name}{' '}
              <Text style={s.sub}>
                {ACCOUNT_TYPE_LABEL[a.type as keyof typeof ACCOUNT_TYPE_LABEL]}
              </Text>
            </Text>
            <Money
              value={a.balance}
              style={a.type === 'CREDIT_CARD' ? { color: t.expense } : undefined}
            />
          </View>
        ))}
      </Card>
      {(['asset', 'liability'] as const).map((kind) => (
        <Card
          key={kind}
          title={kind === 'asset' ? '기타 자산' : '부채'}
          action={
            <Text
              style={{ color: t.brand, fontWeight: '700' }}
              onPress={() =>
                setForm({
                  kind,
                  name: '',
                  type: kind === 'asset' ? 'INVESTMENT' : 'LOAN',
                  amount: '',
                })
              }
            >
              + 추가
            </Text>
          }
        >
          {((kind === 'asset' ? assets.data : liab.data) ?? []).map((i) => (
            <Pressable
              key={i.id}
              onLongPress={() => del(`/api/${kind === 'asset' ? 'assets' : 'liabilities'}/${i.id}`)}
              style={{ flexDirection: 'row', justifyContent: 'space-between' }}
            >
              <Text>
                {i.name}{' '}
                <Text style={s.sub}>
                  {kind === 'asset'
                    ? ASSET_TYPE_LABEL[i.type as keyof typeof ASSET_TYPE_LABEL]
                    : LIABILITY_TYPE_LABEL[i.type as keyof typeof LIABILITY_TYPE_LABEL]}
                </Text>
              </Text>
              <Money
                value={i.value ?? i.balance ?? '0'}
                style={kind === 'liability' ? { color: t.expense } : undefined}
              />
            </Pressable>
          ))}
          <Text style={s.sub}>항목을 길게 누르면 삭제할 수 있어요.</Text>
        </Card>
      ))}
      {form && (
        <Card title={form.kind === 'asset' ? '자산 추가' : '부채 추가'} style={{ gap: 10 }}>
          <Field
            label="이름"
            value={form.name}
            onChangeText={(name) => setForm({ ...form, name })}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {(form.kind === 'asset'
              ? ASSET_TYPES.map((x) => [x, ASSET_TYPE_LABEL[x]])
              : LIABILITY_TYPES.map((x) => [x, LIABILITY_TYPE_LABEL[x]])
            ).map(([v, l]) => (
              <Pressable
                key={v}
                onPress={() => setForm({ ...form, type: v })}
                style={{
                  padding: 8,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: form.type === v ? t.brand : t.border,
                }}
              >
                <Text style={{ fontSize: 13 }}>{l}</Text>
              </Pressable>
            ))}
          </View>
          <Field
            label="금액"
            keyboardType="number-pad"
            value={form.amount}
            onChangeText={(v) => setForm({ ...form, amount: v.replace(/\D/g, '') })}
          />
          <Button
            title="저장"
            disabled={!form.name}
            onPress={async () => {
              try {
                await api.post(
                  form.kind === 'asset' ? '/api/assets' : '/api/liabilities',
                  form.kind === 'asset'
                    ? { name: form.name, type: form.type, value: form.amount || '0' }
                    : { name: form.name, type: form.type, balance: form.amount || '0' },
                );
                setForm(null);
                reload();
              } catch (e) {
                Alert.alert('저장 실패', errorMessage(e));
              }
            }}
          />
          <Button title="취소" variant="outline" onPress={() => setForm(null)} />
        </Card>
      )}
    </Screen>
  );
}
