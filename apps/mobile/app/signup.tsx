import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { useAuth } from '../src/lib/auth';
import { errorMessage } from '../src/lib/api';
import { Button, Card, Field, Notice, Screen } from '../src/components/ui';
import { t } from '../src/theme';

export default function Signup() {
  const { signup } = useAuth();
  const [f, setF] = useState({ name: '', email: '', pw: '' });
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Screen>
      <Card style={{ gap: 12 }}>
        {err && <Notice tone="error">{err}</Notice>}
        <Field
          label="이름"
          value={f.name}
          onChangeText={(name) => setF({ ...f, name })}
          hint="내 계좌 간 이체를 알아보는 데에도 사용돼요."
        />
        <Field
          label="이메일"
          value={f.email}
          onChangeText={(email) => setF({ ...f, email })}
          autoCapitalize="none"
          keyboardType="email-address"
        />
        <Field
          label="비밀번호"
          value={f.pw}
          onChangeText={(pw) => setF({ ...f, pw })}
          secureTextEntry
          hint="8자 이상, 영문과 숫자 포함"
        />
        <Pressable
          onPress={() => setAgree(!agree)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: agree }}
          style={{ flexDirection: 'row', gap: 8 }}
        >
          <Text style={{ fontSize: 18, color: agree ? t.brand : t.sub }}>{agree ? '☑' : '☐'}</Text>
          <Text style={{ flex: 1, fontSize: 13, color: t.text }}>
            [필수] 이용약관 및 개인정보 수집·이용에 동의합니다. 금융정보는 동의한 범위에서만
            수집됩니다.
          </Text>
        </Pressable>
        <Button
          title="가입하고 시작하기"
          disabled={!agree}
          loading={busy}
          onPress={async () => {
            setBusy(true);
            setErr(null);
            try {
              await signup(f.name.trim(), f.email.trim(), f.pw);
            } catch (e) {
              setErr(errorMessage(e));
            } finally {
              setBusy(false);
            }
          }}
        />
      </Card>
    </Screen>
  );
}
