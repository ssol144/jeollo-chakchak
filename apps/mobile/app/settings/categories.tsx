import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import type { CategoryDTO } from '@jeollo/shared';
import { api, errorMessage } from '../../src/lib/api';
import { useApi } from '../../src/lib/hooks';
import { Button, Card, Field, Screen, Segmented, s } from '../../src/components/ui';

export default function Categories() {
  const { data, reload } = useApi<CategoryDTO[]>('/api/categories');
  const [kind, setKind] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('');
  return (
    <Screen>
      <Segmented
        value={kind}
        onChange={setKind}
        options={[
          { value: 'EXPENSE', label: '지출' },
          { value: 'INCOME', label: '수입' },
        ]}
      />
      <Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(data ?? [])
            .filter((c) => c.kind === kind)
            .map((c) => (
              <Pressable
                key={c.id}
                onLongPress={() =>
                  Alert.alert(c.name, '이 카테고리를 삭제할까요? (거래가 있으면 숨김 처리)', [
                    { text: '취소' },
                    {
                      text: '삭제',
                      style: 'destructive',
                      onPress: async () => {
                        const r = await api.del<{ message?: string }>(`/api/categories/${c.id}`);
                        if (r?.message) Alert.alert('안내', r.message);
                        reload();
                      },
                    },
                  ])
                }
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  backgroundColor: '#F7F8FA',
                  borderRadius: 12,
                }}
              >
                <Text style={{ fontWeight: '600' }}>
                  {c.icon} {c.name}
                </Text>
              </Pressable>
            ))}
        </View>
        <Text style={s.sub}>길게 누르면 삭제할 수 있어요.</Text>
      </Card>
      <Card title="카테고리 추가" style={{ gap: 10 }}>
        <Field label="이름" value={name} onChangeText={setName} maxLength={20} />
        <Field
          label="아이콘 (이모지)"
          value={icon}
          onChangeText={setIcon}
          maxLength={4}
          placeholder="🐶"
        />
        <Button
          title="추가"
          disabled={!name.trim()}
          onPress={async () => {
            try {
              await api.post('/api/categories', { name: name.trim(), kind, icon: icon || null });
              setName('');
              setIcon('');
              reload();
            } catch (e) {
              Alert.alert('추가 실패', errorMessage(e));
            }
          }}
        />
      </Card>
    </Screen>
  );
}
