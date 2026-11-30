import { useState } from 'react';
import { Alert } from 'react-native';
import { api, errorMessage } from '../../src/lib/api';
import { useAuth } from '../../src/lib/auth';
import { Button, Card, Field, Notice, Screen } from '../../src/components/ui';

export default function Security() {
  const { logout } = useAuth();
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [del, setDel] = useState({ password: '', confirm: '' });
  return (
    <Screen>
      <Card title="비밀번호 변경" style={{ gap: 10 }}>
        <Field
          label="현재 비밀번호"
          secureTextEntry
          value={pw.currentPassword}
          onChangeText={(v) => setPw({ ...pw, currentPassword: v })}
        />
        <Field
          label="새 비밀번호"
          secureTextEntry
          value={pw.newPassword}
          onChangeText={(v) => setPw({ ...pw, newPassword: v })}
          hint="8자 이상, 영문·숫자 포함"
        />
        <Button
          title="변경"
          onPress={async () => {
            try {
              await api.post('/api/me/password', pw);
              Alert.alert('완료', '다른 기기는 로그아웃됐어요.');
              setPw({ currentPassword: '', newPassword: '' });
            } catch (e) {
              Alert.alert('실패', errorMessage(e));
            }
          }}
        />
      </Card>
      <Card title="로그인 관리">
        <Button
          title="모든 기기에서 로그아웃"
          variant="outline"
          onPress={async () => {
            await api.post('/api/me/logout-all').catch(() => undefined);
            await logout();
          }}
        />
      </Card>
      <Card title="계정 탈퇴" style={{ gap: 10 }}>
        <Notice tone="warning">
          모든 데이터가 즉시 삭제되며 복구할 수 없어요. 필요하면 먼저 백업하세요.
        </Notice>
        <Field
          label="비밀번호"
          secureTextEntry
          value={del.password}
          onChangeText={(v) => setDel({ ...del, password: v })}
        />
        <Field
          label="'탈퇴합니다' 입력"
          value={del.confirm}
          onChangeText={(v) => setDel({ ...del, confirm: v })}
        />
        <Button
          title="계정 영구 삭제"
          variant="danger"
          disabled={del.confirm !== '탈퇴합니다' || !del.password}
          onPress={async () => {
            try {
              await api.del('/api/me', del);
              await logout();
            } catch (e) {
              Alert.alert('실패', errorMessage(e));
            }
          }}
        />
      </Card>
    </Screen>
  );
}
