import { useState } from 'react';
import { Alert, Text, TextInput, View } from 'react-native';
import { formatKRW, monthKey, shiftMonth, type BudgetDTO, type CategoryDTO } from '@jeollo/shared';
import { api, errorMessage } from '../../src/lib/api';
import { useApi } from '../../src/lib/hooks';
import {
  Button,
  Card,
  Empty,
  Loading,
  Money,
  ProgressBar,
  Screen,
  s,
} from '../../src/components/ui';
import { t } from '../../src/theme';

export default function Budget() {
  const month = monthKey(new Date());
  const { data, reload, loading } = useApi<BudgetDTO>('/api/budgets', { month });
  const { data: cats } = useApi<CategoryDTO[]>('/api/categories');
  const [edit, setEdit] = useState(false);
  const [total, setTotal] = useState('');
  const [byCat, setByCat] = useState<Record<string, string>>({});
  const startEdit = () => {
    setTotal(data?.total ? String(Number(data.total.budget)) : '');
    setByCat(
      Object.fromEntries(
        (data?.categories ?? []).map((c) => [c.categoryId, String(Number(c.budget))]),
      ),
    );
    setEdit(true);
  };
  return (
    <Screen onRefresh={reload} refreshing={loading}>
      {!data ? (
        <Loading />
      ) : edit ? (
        <Card title={`${month} 예산 설정`}>
          <Text style={s.label}>한 달 전체 예산</Text>
          <TextInput
            style={s.input}
            keyboardType="number-pad"
            value={total}
            onChangeText={(v) => setTotal(v.replace(/\D/g, ''))}
            placeholder="예: 1500000"
          />
          <Text style={[s.label, { marginTop: 8 }]}>카테고리별 (비워두면 설정 안 함)</Text>
          {(cats ?? [])
            .filter((c) => c.kind === 'EXPENSE')
            .map((c) => (
              <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ width: 90 }}>
                  {c.icon} {c.name}
                </Text>
                <TextInput
                  style={[s.input, { flex: 1, height: 42 }]}
                  keyboardType="number-pad"
                  value={byCat[c.id] ?? ''}
                  onChangeText={(v) => setByCat({ ...byCat, [c.id]: v.replace(/\D/g, '') })}
                  placeholder="0"
                />
              </View>
            ))}
          <Button
            title="저장"
            onPress={async () => {
              try {
                await api.put('/api/budgets', {
                  month,
                  total: total || '0',
                  categories: Object.entries(byCat).map(([categoryId, amount]) => ({
                    categoryId,
                    amount: amount || '0',
                  })),
                });
                setEdit(false);
                reload();
              } catch (e) {
                Alert.alert('저장 실패', errorMessage(e));
              }
            }}
          />
          <Button title="취소" variant="outline" onPress={() => setEdit(false)} />
        </Card>
      ) : (
        <>
          <Card
            title={`${Number(month.slice(5))}월 전체 예산`}
            action={
              <Text onPress={startEdit} style={{ color: t.brand, fontWeight: '700' }}>
                설정
              </Text>
            }
          >
            {data.total ? (
              <>
                <Text>
                  <Money value={data.total.spent} style={{ fontSize: 22 }} />{' '}
                  <Text style={s.sub}>/ {formatKRW(data.total.budget)}</Text>
                </Text>
                <ProgressBar ratio={data.total.ratio} level={data.total.level} />
                <Text style={s.sub}>
                  남은 예산 {formatKRW(data.total.remaining)} · 하루{' '}
                  {data.total.dailyAllowance ? formatKRW(data.total.dailyAllowance) : '-'} (
                  {data.total.daysLeft}일 남음)
                </Text>
              </>
            ) : (
              <Empty title="이 달의 예산이 없어요" />
            )}
          </Card>
          <Button
            variant="outline"
            title="지난달 예산 복사"
            onPress={async () => {
              try {
                await api.post('/api/budgets/copy', { from: shiftMonth(month, -1), to: month });
                reload();
              } catch (e) {
                Alert.alert('복사 실패', errorMessage(e));
              }
            }}
          />
          <Card title="카테고리별 예산">
            {data.categories.length ? (
              data.categories.map((c) => (
                <View key={c.id} style={{ gap: 4, marginBottom: 6 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text
                      style={{ fontWeight: '700', color: c.level === 'OVER' ? t.danger : t.text }}
                    >
                      {c.icon} {c.categoryName}
                      {c.level === 'OVER'
                        ? ' · 초과'
                        : c.level === 'WARN_90'
                          ? ' · 90%'
                          : c.level === 'WARN_70'
                            ? ' · 70%'
                            : ''}
                    </Text>
                    <Text style={s.sub}>
                      {formatKRW(c.spent)} / {formatKRW(c.budget)}
                    </Text>
                  </View>
                  <ProgressBar ratio={c.ratio} level={c.level} />
                </View>
              ))
            ) : (
              <Text style={s.sub}>카테고리별 예산이 없어요.</Text>
            )}
          </Card>
        </>
      )}
    </Screen>
  );
}
