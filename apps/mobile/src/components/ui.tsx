import * as React from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch as RNSwitch,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { formatKRW } from '@jeollo/shared';
import { t } from '../theme';

export function Screen({
  children,
  onRefresh,
  refreshing,
}: {
  children: React.ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.bg }}
      contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 12 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={Boolean(refreshing)}
            onRefresh={onRefresh}
            tintColor={t.brand}
          />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  );
}

export function Card({
  children,
  style,
  title,
  action,
}: {
  children?: React.ReactNode;
  style?: ViewStyle;
  title?: string;
  action?: React.ReactNode;
}) {
  return (
    <View style={[s.card, style]}>
      {(title || action) && (
        <View style={s.cardHead}>
          {title ? <Text style={s.cardTitle}>{title}</Text> : <View />}
          {action}
        </View>
      )}
      {children}
    </View>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  small,
}: {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'accent';
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
}) {
  const bg = {
    primary: t.brand,
    secondary: t.brandSoft,
    outline: '#fff',
    danger: t.danger,
    accent: t.accent,
  }[variant];
  const fg = {
    primary: '#fff',
    secondary: t.brand,
    outline: t.text,
    danger: '#fff',
    accent: t.text,
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        s.btn,
        small && s.btnSmall,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        variant === 'outline' && { borderWidth: 1, borderColor: t.border },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text style={[s.btnText, small && { fontSize: 13 }, { color: fg }]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Field({
  label,
  hint,
  error,
  ...p
}: TextInputProps & { label: string; hint?: string; error?: string | null }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor="#B0B8C1" style={s.input} {...p} />
      {error ? (
        <Text style={{ color: t.danger, fontSize: 12 }}>{error}</Text>
      ) : hint ? (
        <Text style={s.sub}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function Money({
  value,
  type,
  style,
  sign,
}: {
  value: string;
  type?: string;
  style?: object;
  sign?: boolean;
}) {
  const prefix = sign && type === 'INCOME' ? '+' : sign && type === 'EXPENSE' ? '-' : '';
  const color = type === 'INCOME' ? t.income : type === 'TRANSFER' ? t.sub : t.text;
  return (
    <Text style={[{ color, fontWeight: '700', fontVariant: ['tabular-nums'] }, style]}>
      {prefix}
      {formatKRW(value)}
    </Text>
  );
}

export function Badge({
  text,
  tone = 'gray',
}: {
  text: string;
  tone?: 'gray' | 'green' | 'red' | 'yellow' | 'mint';
}) {
  const c = {
    gray: ['#F1F3F5', '#4E5968'],
    green: ['#ECFDF5', '#095842'],
    red: ['#FEF2F2', '#B91C1C'],
    yellow: ['#FEF3C7', '#92400E'],
    mint: ['#CCFBF1', '#115E59'],
  }[tone];
  return (
    <View
      style={{
        backgroundColor: c[0],
        borderRadius: 6,
        paddingHorizontal: 6,
        paddingVertical: 2,
        alignSelf: 'flex-start',
      }}
    >
      <Text style={{ color: c[1], fontSize: 11, fontWeight: '700' }}>{text}</Text>
    </View>
  );
}

export function ProgressBar({ ratio, level }: { ratio: number; level?: string }) {
  const color =
    level === 'OVER'
      ? t.danger
      : level === 'WARN_90'
        ? '#F97316'
        : level === 'WARN_70'
          ? t.accent
          : t.brand;
  return (
    <View
      style={{ height: 8, backgroundColor: '#F1F3F5', borderRadius: 99, overflow: 'hidden' }}
      accessibilityRole="progressbar"
      accessibilityValue={{ now: Math.round(ratio * 100), min: 0, max: 100 }}
    >
      <View
        style={{
          width: `${Math.min(100, ratio * 100)}%`,
          height: '100%',
          backgroundColor: color,
          borderRadius: 99,
        }}
      />
    </View>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: string }>;
}) {
  return (
    <View style={s.seg}>
      {options.map((o) => (
        <Pressable
          key={o.value}
          onPress={() => onChange(o.value)}
          style={[s.segItem, value === o.value && s.segActive]}
          accessibilityRole="tab"
          accessibilityState={{ selected: value === o.value }}
        >
          <Text
            style={{ fontWeight: '700', fontSize: 13, color: value === o.value ? t.text : t.sub }}
          >
            {o.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Toggle({
  label,
  desc,
  value,
  onChange,
  disabled,
}: {
  label: string;
  desc?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '700', color: t.text }}>{label}</Text>
        {desc && <Text style={s.sub}>{desc}</Text>}
      </View>
      <RNSwitch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: t.brand, false: '#D1D6DB' }}
        accessibilityLabel={label}
      />
    </View>
  );
}

export function Notice({
  tone = 'info',
  title,
  children,
}: {
  tone?: 'info' | 'error' | 'success' | 'warning';
  title?: string;
  children?: React.ReactNode;
}) {
  const c = {
    info: ['#EFF6FF', '#1E3A8A'],
    error: ['#FEF2F2', '#7F1D1D'],
    success: ['#ECFDF5', '#073F30'],
    warning: ['#FFFBEB', '#78350F'],
  }[tone];
  return (
    <View style={{ backgroundColor: c[0], borderRadius: 12, padding: 12, gap: 2 }}>
      {title && <Text style={{ color: c[1], fontWeight: '800' }}>{title}</Text>}
      {typeof children === 'string' ? (
        <Text style={{ color: c[1], fontSize: 13, lineHeight: 19 }}>{children}</Text>
      ) : (
        children
      )}
    </View>
  );
}

export function Empty({ title, desc }: { title: string; desc?: string }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 24, gap: 4 }}>
      <Text style={{ fontSize: 28 }}>🌱</Text>
      <Text style={{ fontWeight: '700', color: t.text }}>{title}</Text>
      {desc && <Text style={[s.sub, { textAlign: 'center' }]}>{desc}</Text>}
    </View>
  );
}

export function Loading() {
  return <ActivityIndicator style={{ paddingVertical: 32 }} color={t.brand} />;
}

export function Row({
  label,
  value,
  onPress,
}: {
  label: string;
  value?: React.ReactNode;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [s.row, pressed && onPress && { backgroundColor: '#F7F8FA' }]}
      accessibilityRole={onPress ? 'button' : undefined}
    >
      <Text style={{ flex: 1, fontSize: 15, fontWeight: '600', color: t.text }}>{label}</Text>
      {typeof value === 'string' ? <Text style={s.sub}>{value}</Text> : value}
      {onPress && <Text style={{ color: '#B0B8C1', fontSize: 18 }}>›</Text>}
    </Pressable>
  );
}

export const s = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 16,
    gap: 8,
    shadowColor: '#191F28',
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  cardHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: t.text },
  btn: {
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  btnSmall: { height: 34, borderRadius: 10, paddingHorizontal: 12 },
  btnText: { fontSize: 15, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '700', color: '#4E5968' },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: t.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    fontSize: 16,
    color: t.text,
    backgroundColor: '#fff',
  },
  sub: { fontSize: 12, color: t.sub },
  seg: { flexDirection: 'row', backgroundColor: '#F1F3F5', borderRadius: 12, padding: 4 },
  segItem: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 9 },
  segActive: { backgroundColor: '#fff' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 4,
  },
  h1: { fontSize: 22, fontWeight: '800', color: t.text },
});
