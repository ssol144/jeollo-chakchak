import { NOTIFICATION_TYPES, NOTIFICATION_TYPE_LABEL, type SettingsDTO } from '@jeollo/shared';
import { api } from '../../src/lib/api';
import { useApi } from '../../src/lib/hooks';
import { Card, Notice, Screen, Toggle } from '../../src/components/ui';

export default function NotificationSettings() {
  const { data, setData } = useApi<SettingsDTO>('/api/settings');
  return (
    <Screen>
      <Notice>
        알림은 앱·웹 알림함에 표시돼요. 휴대폰 푸시 알림은 FCM/APNs 설정 후 제공됩니다(현재 미설정).
      </Notice>
      <Card>
        {NOTIFICATION_TYPES.map((t) => (
          <Toggle
            key={t}
            label={NOTIFICATION_TYPE_LABEL[t]}
            value={data?.notificationPrefs[t] !== false}
            disabled={!data}
            onChange={async (v) =>
              setData(
                await api.patch<SettingsDTO>('/api/settings', { notificationPrefs: { [t]: v } }),
              )
            }
          />
        ))}
      </Card>
    </Screen>
  );
}
