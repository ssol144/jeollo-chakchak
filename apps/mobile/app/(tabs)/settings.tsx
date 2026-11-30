import { Alert } from 'react-native';
import { router, type Href } from 'expo-router';
import { useAuth } from '../../src/lib/auth';
import { Card, Row, Screen, s } from '../../src/components/ui';
import { Text } from 'react-native';

const GROUPS: Array<Array<[string, Href]>> = [
  [
    ['자산·부채 관리', '/assets'],
    ['정기 지출·구독', '/recurring'],
    ['알림함', '/notifications'],
  ],
  [
    ['은행 및 카드 연동', '/settings/connections'],
    ['문자 연동', '/settings/capture'],
    ['알림 연동', '/settings/capture'],
    ['엑셀 연동', '/settings/excel'],
  ],
  [
    ['카테고리 관리', '/settings/categories'],
    ['알림 설정', '/settings/notifications'],
    ['보안 설정', '/settings/security'],
    ['데이터 백업', '/settings/backup'],
    ['데이터 복원', '/settings/backup'],
  ],
  [
    ['연동 문제 해결 센터', '/settings/troubleshooting'],
    ['고객지원', '/settings/support'],
  ],
];

export default function Settings() {
  const { user, logout } = useAuth();
  return (
    <Screen>
      <Card>
        <Text style={{ fontWeight: '800', fontSize: 17 }}>{user?.name}</Text>
        <Text style={s.sub}>{user?.email} · 내 프로필은 웹에서도 수정할 수 있어요</Text>
      </Card>
      {GROUPS.map((g, i) => (
        <Card key={i} style={{ paddingVertical: 4 }}>
          {g.map(([label, href]) => (
            <Row key={label} label={label} onPress={() => router.push(href)} />
          ))}
        </Card>
      ))}
      <Card style={{ paddingVertical: 4 }}>
        <Row
          label="로그아웃"
          onPress={() =>
            Alert.alert('로그아웃', '로그아웃할까요?', [
              { text: '취소' },
              { text: '로그아웃', style: 'destructive', onPress: () => void logout() },
            ])
          }
        />
      </Card>
    </Screen>
  );
}
