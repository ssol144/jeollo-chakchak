import { Linking, Platform, Text } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Notice, Screen } from '../../src/components/ui';

const EMAIL = process.env.EXPO_PUBLIC_SUPPORT_EMAIL || 'support@example.com';

export default function Support() {
  return (
    <Screen>
      <Card title="자주 묻는 질문">
        <Text>• iPhone은 문자·알림 자동 기록이 안 돼요 → 은행 연동·엑셀·문자 붙여넣기 이용</Text>
        <Text>• 내 계좌끼리 옮긴 돈은 자동으로 통계에서 빠져요</Text>
        <Text>• 은행 비밀번호는 절대 입력받지 않아요</Text>
      </Card>
      <Button
        title="연동 문제 해결 센터"
        variant="secondary"
        onPress={() => router.push('/settings/troubleshooting')}
      />
      <Card title="문의하기">
        <Notice tone="warning">카드번호·계좌번호·비밀번호 등 민감정보는 적지 마세요.</Notice>
        <Button
          title="메일로 문의"
          onPress={() =>
            void Linking.openURL(
              `mailto:${EMAIL}?subject=${encodeURIComponent('[절로착착 문의]')}&body=${encodeURIComponent(`\n\n---\n기기: ${Platform.OS} ${Platform.Version}`)}`,
            )
          }
        />
      </Card>
    </Screen>
  );
}
