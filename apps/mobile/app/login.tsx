import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { BRAND } from '@jeollo/ui';
import { useAuth } from '../src/lib/auth';
import { errorMessage } from '../src/lib/api';
import { API_URL } from '../src/lib/config';
import { Button, Card, Field, Notice, s } from '../src/components/ui';
import { t } from '../src/theme';

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: t.brandSoft, justifyContent: 'center', padding: 20 }}
    >
      <View style={{ alignItems: 'center', marginBottom: 20 }}>
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: 16,
            backgroundColor: t.brand,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontSize: 30, color: t.accent, fontWeight: '900' }}>✓</Text>
        </View>
        <Text style={[s.h1, { marginTop: 10, color: t.brand }]}>{BRAND.name}</Text>
        <Text style={{ color: t.brand, fontWeight: '700', marginTop: 4 }}>{BRAND.slogan}</Text>
      </View>
      <Card style={{ gap: 12 }}>
        {err && <Notice tone="error">{err}</Notice>}
        <Field
          label="이메일"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
        />
        <Field
          label="비밀번호"
          value={pw}
          onChangeText={setPw}
          secureTextEntry
          autoComplete="password"
        />
        <Button
          title="로그인"
          loading={busy}
          onPress={async () => {
            setBusy(true);
            setErr(null);
            try {
              await login(email.trim(), pw);
            } catch (e) {
              setErr(errorMessage(e));
            } finally {
              setBusy(false);
            }
          }}
        />
        <Link
          href="/signup"
          style={{ textAlign: 'center', color: t.brand, fontWeight: '700', paddingVertical: 6 }}
        >
          회원가입
        </Link>
        <Text style={[s.sub, { textAlign: 'center' }]}>
          비밀번호 찾기는 웹에서 이용할 수 있어요 · 서버 {API_URL}
        </Text>
      </Card>
    </KeyboardAvoidingView>
  );
}
