import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { formatKstDateTime, type NotificationDTO } from '@jeollo/shared';
import { api } from '../src/lib/api';
import { useApi } from '../src/lib/hooks';
import { Button, Card, Empty, Loading, Screen, s } from '../src/components/ui';
import { t } from '../src/theme';

export default function Notifications() {
  const { data, reload } = useApi<NotificationDTO[]>('/api/notifications');
  return (
    <Screen onRefresh={reload}>
      <Button
        small
        variant="secondary"
        title="모두 읽음"
        onPress={async () => {
          await api.post('/api/notifications/read-all');
          reload();
        }}
      />
      <Card>
        {!data ? (
          <Loading />
        ) : data.length ? (
          data.map((n) => (
            <View
              key={n.id}
              style={{
                paddingVertical: 10,
                borderBottomWidth: 1,
                borderBottomColor: '#F1F3F5',
                opacity: n.readAt ? 0.6 : 1,
              }}
            >
              <Text style={{ fontWeight: '800' }}>{n.title}</Text>
              <Text style={{ color: t.text, lineHeight: 20 }}>{n.body}</Text>
              <Text style={s.sub}>{formatKstDateTime(n.createdAt)}</Text>
              {typeof n.data?.guideId === 'string' && (
                <Text
                  style={{ color: t.brand, fontWeight: '700' }}
                  onPress={() =>
                    router.push({
                      pathname: '/settings/troubleshooting',
                      params: { guide: n.data!.guideId as string },
                    })
                  }
                >
                  해결 방법 보기 ›
                </Text>
              )}
            </View>
          ))
        ) : (
          <Empty title="새 알림이 없어요" />
        )}
      </Card>
    </Screen>
  );
}
