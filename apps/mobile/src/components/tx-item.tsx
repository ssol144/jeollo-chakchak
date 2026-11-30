import { Pressable, Text, View } from 'react-native';
import {
  EXCLUDED_REASON_LABEL,
  SOURCE_LABEL,
  formatKstDateTime,
  type TransactionDTO,
} from '@jeollo/shared';
import { Badge, Money } from './ui';
import { t } from '../theme';

export function TxItem({ tx, onPress }: { tx: TransactionDTO; onPress?: () => void }) {
  const excluded = Boolean(tx.excludedReason) || tx.type === 'TRANSFER';
  const cancelled = tx.status === 'CANCELLED';
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
        pressed && { opacity: 0.7 },
      ]}
      accessibilityRole="button"
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: `${tx.category?.color ?? '#94A3B8'}22`,
        }}
      >
        <Text style={{ fontSize: 18 }}>{excluded ? '🔁' : (tx.category?.icon ?? '📦')}</Text>
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text
          numberOfLines={1}
          style={{
            fontSize: 15,
            fontWeight: '700',
            color: cancelled ? t.sub : t.text,
            textDecorationLine: cancelled ? 'line-through' : 'none',
          }}
        >
          {tx.merchant || tx.category?.name || '거래'}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
          <Text style={{ fontSize: 12, color: t.sub }}>
            {formatKstDateTime(tx.occurredAt).slice(5)} ·{' '}
            {tx.category?.name ?? (excluded ? '이체' : '미분류')}
          </Text>
          {tx.source !== 'MANUAL' && <Badge text={SOURCE_LABEL[tx.source]} tone="mint" />}
          {cancelled && <Badge text="취소" tone="red" />}
          {tx.excludedReason && (
            <Badge text={EXCLUDED_REASON_LABEL[tx.excludedReason] ?? '통계 제외'} />
          )}
        </View>
      </View>
      <Money
        value={tx.amount}
        type={excluded ? 'TRANSFER' : tx.type}
        sign
        style={{ fontSize: 15 }}
      />
    </Pressable>
  );
}
