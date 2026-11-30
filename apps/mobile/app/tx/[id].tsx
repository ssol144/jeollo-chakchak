import { useEffect, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import {
  EXCLUDED_REASON_LABEL,
  PAYMENT_METHODS,
  SOURCE_LABEL,
  type CategoryDTO,
  type TransactionDTO,
} from '@jeollo/shared';
import { api, ApiError, errorMessage } from '../../src/lib/api';
import { queueTransaction } from '../../src/lib/offline';
import { useApi } from '../../src/lib/hooks';
import { Button, Card, Field, Notice, Screen, Segmented, s } from '../../src/components/ui';
import { t } from '../../src/theme';

const pad = (n: number) => String(n).padStart(2, '0');
/** KST 'YYYY-MM-DD HH:mm' ↔ ISO */
const toKst = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 9 * 3600e3);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
};
const fromKst = (v: string) => {
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})$/);
  return m ? new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00+09:00`).toISOString() : null;
};
const uuid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export default function TxForm() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const { data: tx } = useApi<TransactionDTO>(isNew ? null : `/api/transactions/${id}`);
  const { data: cats } = useApi<CategoryDTO[]>('/api/categories');
  const [type, setType] = useState<'EXPENSE' | 'INCOME' | 'TRANSFER'>('EXPENSE');
  const [f, setF] = useState({
    amount: '',
    at: toKst(new Date().toISOString()),
    merchant: '',
    categoryId: '',
    paymentMethod: '',
    memo: '',
  });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!tx) return;
    setType(tx.type);
    setF({
      amount: String(Number(tx.amount)),
      at: toKst(tx.occurredAt),
      merchant: tx.merchant ?? '',
      categoryId: tx.categoryId ?? '',
      paymentMethod: tx.paymentMethod ?? '',
      memo: (tx.memo ?? '').replace(/\[(card|acct):[^\]]+\]/g, '').trim(),
    });
  }, [tx]);

  async function save() {
    const occurredAt = fromKst(f.at);
    if (!occurredAt) return setErr('거래일시는 2026-11-24 12:30 형식으로 입력해 주세요.');
    const body = {
      type,
      amount: f.amount,
      occurredAt,
      merchant: f.merchant || null,
      categoryId: type === 'TRANSFER' ? null : f.categoryId || null,
      paymentMethod: f.paymentMethod || null,
      memo: f.memo || null,
    };
    setBusy(true);
    setErr(null);
    try {
      if (isNew) await api.post('/api/transactions', { ...body, clientRequestId: uuid() });
      else await api.patch(`/api/transactions/${id}`, body);
      router.back();
    } catch (e) {
      // 오프라인이면 기기에 임시 저장 후 연결되면 자동 전송
      if (isNew && e instanceof ApiError && e.status === 0) {
        await queueTransaction({ ...body, clientRequestId: uuid() });
        Alert.alert('오프라인 저장', '인터넷이 연결되면 자동으로 서버에 저장돼요.');
        router.back();
      } else setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function attach() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    const form = new FormData();
    form.append('file', {
      uri: a.uri,
      name: a.fileName ?? 'receipt.jpg',
      type: a.mimeType ?? 'image/jpeg',
    } as unknown as Blob);
    try {
      await api.upload(`/api/transactions/${id}/receipt`, form);
      Alert.alert('첨부 완료', '영수증을 첨부했어요.');
    } catch (e) {
      Alert.alert('첨부 실패', errorMessage(e));
    }
  }

  const list = (cats ?? []).filter((c) => c.kind === (type === 'INCOME' ? 'INCOME' : 'EXPENSE'));
  return (
    <Screen>
      {err && <Notice tone="error">{err}</Notice>}
      {tx && tx.source !== 'MANUAL' && (
        <Notice>{`${SOURCE_LABEL[tx.source]}(으)로 자동 등록된 거래예요. 카테고리를 바꾸면 같은 거래처는 다음부터 자동 분류돼요.`}</Notice>
      )}
      {tx?.excludedReason && (
        <Card>
          <Text>
            {EXCLUDED_REASON_LABEL[tx.excludedReason] ?? '통계 제외'}로 판단되어 통계에서 빠져
            있어요.
          </Text>
          <Button
            small
            variant="secondary"
            title="통계에 포함"
            onPress={async () => {
              await api.patch(`/api/transactions/${id}`, { includeInStats: true });
              router.back();
            }}
          />
        </Card>
      )}
      <Card style={{ gap: 12 }}>
        <Segmented
          value={type}
          onChange={(v) => {
            setType(v);
            setF({ ...f, categoryId: '' });
          }}
          options={[
            { value: 'EXPENSE', label: '지출' },
            { value: 'INCOME', label: '수입' },
            { value: 'TRANSFER', label: '이체' },
          ]}
        />
        <Field
          label="금액"
          keyboardType="number-pad"
          value={f.amount}
          onChangeText={(v) => setF({ ...f, amount: v.replace(/[^\d]/g, '') })}
          placeholder="0"
        />
        <Field
          label="거래일시"
          value={f.at}
          onChangeText={(at) => setF({ ...f, at })}
          hint="예: 2026-11-24 12:30"
        />
        <Field
          label="거래처"
          value={f.merchant}
          onChangeText={(merchant) => setF({ ...f, merchant })}
          hint={isNew ? '카테고리를 고르지 않으면 거래처로 자동 분류해요.' : undefined}
        />
        {type !== 'TRANSFER' && (
          <View style={{ gap: 6 }}>
            <Text style={s.label}>카테고리</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {[{ id: '', name: '자동 분류', icon: '✨' }, ...list].map((c) => (
                <Pressable
                  key={c.id}
                  onPress={() => setF({ ...f, categoryId: c.id })}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: f.categoryId === c.id ? t.brand : t.border,
                    backgroundColor: f.categoryId === c.id ? t.brandSoft : '#fff',
                  }}
                >
                  <Text style={{ fontSize: 13, fontWeight: '600' }}>
                    {c.icon} {c.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
        <View style={{ gap: 6 }}>
          <Text style={s.label}>결제수단</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {PAYMENT_METHODS.map((p) => (
              <Pressable
                key={p}
                onPress={() => setF({ ...f, paymentMethod: f.paymentMethod === p ? '' : p })}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 7,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: f.paymentMethod === p ? t.brand : t.border,
                }}
              >
                <Text style={{ fontSize: 13 }}>{p}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <Field
          label="메모"
          value={f.memo}
          onChangeText={(memo) => setF({ ...f, memo })}
          multiline
          style={[s.input, { height: 80, textAlignVertical: 'top', paddingTop: 10 }]}
        />
        <Button title="저장" loading={busy} disabled={!f.amount} onPress={save} />
        {!isNew && <Button title="영수증 사진 첨부" variant="outline" onPress={attach} />}
        {!isNew && (
          <Button
            title="삭제"
            variant="outline"
            onPress={() =>
              Alert.alert('삭제', '이 거래를 삭제할까요?', [
                { text: '취소' },
                {
                  text: '삭제',
                  style: 'destructive',
                  onPress: async () => {
                    await api.del(`/api/transactions/${id}`);
                    router.back();
                  },
                },
              ])
            }
          />
        )}
      </Card>
    </Screen>
  );
}
