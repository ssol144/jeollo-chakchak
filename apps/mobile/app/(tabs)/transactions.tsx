import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import {
  monthKey,
  monthRange,
  shiftMonth,
  type Paginated,
  type TransactionDTO,
} from '@jeollo/shared';
import { useApi } from '../../src/lib/hooks';
import { Button, Card, Empty, Loading, Screen, Segmented, s } from '../../src/components/ui';
import { TxItem } from '../../src/components/tx-item';
import { t } from '../../src/theme';

export default function Transactions() {
  const [month, setMonth] = useState(monthKey(new Date()));
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [type, setType] = useState<'ALL' | 'EXPENSE' | 'INCOME' | 'TRANSFER'>('ALL');
  const r = monthRange(month);
  const { data, loading, reload } = useApi<Paginated<TransactionDTO>>('/api/transactions', {
    from: search ? undefined : r.start.toISOString(),
    to: search ? undefined : r.end.toISOString(),
    q: search || undefined,
    type: type === 'ALL' ? undefined : type,
    pageSize: 200,
  });
  return (
    <Screen onRefresh={reload} refreshing={loading}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput
          value={q}
          onChangeText={setQ}
          onSubmitEditing={() => setSearch(q.trim())}
          placeholder="거래처·메모 검색 (전체 기간)"
          returnKeyType="search"
          style={[s.input, { flex: 1 }]}
          accessibilityLabel="거래 검색"
        />
        <Button small title="검색" variant="secondary" onPress={() => setSearch(q.trim())} />
      </View>
      {search ? (
        <Text
          style={{ color: t.brand, fontWeight: '700' }}
          onPress={() => {
            setSearch('');
            setQ('');
          }}
        >
          “{search}” 결과 {data?.total ?? 0}건 · 검색 해제
        </Text>
      ) : (
        <View
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 }}
        >
          <Text
            style={{ fontSize: 22, color: t.sub }}
            onPress={() => setMonth(shiftMonth(month, -1))}
            accessibilityLabel="이전 달"
          >
            ‹
          </Text>
          <Text style={{ fontWeight: '800', fontSize: 16 }}>
            {month.slice(0, 4)}년 {Number(month.slice(5))}월
          </Text>
          <Text
            style={{ fontSize: 22, color: month >= monthKey(new Date()) ? '#E5E8EB' : t.sub }}
            onPress={() => month < monthKey(new Date()) && setMonth(shiftMonth(month, 1))}
            accessibilityLabel="다음 달"
          >
            ›
          </Text>
        </View>
      )}
      <Segmented
        value={type}
        onChange={setType}
        options={[
          { value: 'ALL', label: '전체' },
          { value: 'EXPENSE', label: '지출' },
          { value: 'INCOME', label: '수입' },
          { value: 'TRANSFER', label: '이체' },
        ]}
      />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button title="+ 거래 등록" onPress={() => router.push('/tx/new')} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="문자 붙여넣기" variant="outline" onPress={() => router.push('/paste')} />
        </View>
      </View>
      <Card>
        {!data ? (
          <Loading />
        ) : data.items.length ? (
          data.items.map((tx) => (
            <TxItem key={tx.id} tx={tx} onPress={() => router.push(`/tx/${tx.id}`)} />
          ))
        ) : (
          <Empty title="거래내역이 없어요" />
        )}
      </Card>
    </Screen>
  );
}
