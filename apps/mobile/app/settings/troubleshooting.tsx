import { useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  GUIDE_CATEGORY_LABEL,
  TROUBLESHOOTING_GUIDES,
  formatKstDateTime,
  type GuideCategory,
} from '@jeollo/shared';
import { api } from '../../src/lib/api';
import { useApi } from '../../src/lib/hooks';
import { Capture } from '../../src/lib/capture';
import { Button, Card, Notice, Screen, s } from '../../src/components/ui';
import { GuideView } from '../../src/components/guide-view';
import { t } from '../../src/theme';

interface Status {
  bankMode: string;
  connections: Array<{
    id: string;
    institutionName: string;
    errorCode: string | null;
    errorMessage: string | null;
    guideId: string | null;
  }>;
  capture: {
    smsConsentAt: string | null;
    notificationConsentAt: string | null;
    lastCapture: { at: string } | null;
  };
}

export default function Troubleshooting() {
  const { guide } = useLocalSearchParams<{ guide?: string }>();
  const { data: st, reload } = useApi<Status>('/api/troubleshooting/status');
  const [cat, setCat] = useState<'ALL' | GuideCategory>('ALL');
  const problems = (st?.connections ?? []).filter((c) => c.errorCode);
  const cats: Array<'ALL' | GuideCategory> = [
    'ALL',
    ...(Object.keys(GUIDE_CATEGORY_LABEL) as GuideCategory[]),
  ];
  const guides = TROUBLESHOOTING_GUIDES.filter(
    (g) =>
      (cat === 'ALL' || g.category === cat) &&
      !(Platform.OS === 'ios' && (g.category === 'SMS' || g.category === 'NOTIFICATION')),
  );
  return (
    <Screen onRefresh={reload}>
      {problems.length ? (
        <Card title="지금 해결이 필요한 문제">
          {problems.map((c) => (
            <View key={c.id} style={{ gap: 6 }}>
              <Text style={{ fontWeight: '700' }}>
                {c.institutionName}: {c.errorMessage}
              </Text>
              <Button
                small
                title="다시 연결하기"
                onPress={async () => {
                  await api
                    .post(
                      `/api/connections/${c.id}/${c.errorCode === 'AUTH_EXPIRED' ? 'reconnect' : 'sync'}`,
                    )
                    .catch(() => undefined);
                  reload();
                }}
              />
            </View>
          ))}
        </Card>
      ) : st ? (
        <Notice tone="success">서버에서 확인된 연동 오류가 없어요.</Notice>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {cats.map((c) => (
          <Pressable
            key={c}
            onPress={() => setCat(c)}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 10,
              backgroundColor: cat === c ? t.brand : '#F1F3F5',
            }}
          >
            <Text style={{ color: cat === c ? '#fff' : t.text, fontWeight: '700', fontSize: 12 }}>
              {c === 'ALL' ? '전체' : GUIDE_CATEGORY_LABEL[c]}
            </Text>
          </Pressable>
        ))}
      </View>
      {guides.map((g) => (
        <GuideView
          key={g.id}
          guide={g}
          defaultOpen={guide === g.id}
          status={
            g.category === 'BANK_API' ? (
              <Text style={s.sub}>
                연동 모드 {st?.bankMode} · 연결 {st?.connections.length ?? 0}개
              </Text>
            ) : g.category === 'SMS' || g.category === 'NOTIFICATION' ? (
              <Text style={s.sub}>
                수집 동의(서버):{' '}
                {(
                  g.category === 'SMS'
                    ? st?.capture.smsConsentAt
                    : st?.capture.notificationConsentAt
                )
                  ? '동의함'
                  : '동의 안 함'}{' '}
                · 최근 수집{' '}
                {st?.capture.lastCapture ? formatKstDateTime(st.capture.lastCapture.at) : '없음'}
                {'\n'}실제 권한 상태는 '문자·알림 연동' 화면에서 기기로 확인해요.
              </Text>
            ) : undefined
          }
          actions={
            <>
              {(g.actions.includes('OPEN_APP_SETTINGS') ||
                g.actions.includes('OPEN_BATTERY_SETTINGS')) && (
                <Button title="앱 설정 열기" onPress={() => void Linking.openSettings()} />
              )}
              {g.actions.includes('OPEN_NOTIFICATION_LISTENER_SETTINGS') &&
                Capture.captureAvailable && (
                  <Button
                    title="알림 접근 설정 열기"
                    onPress={() => Capture.openNotificationAccessSettings()}
                  />
                )}
              {(g.category === 'SMS' || g.category === 'NOTIFICATION') && (
                <Button
                  title="권한 상태 확인·연결 테스트"
                  variant="secondary"
                  onPress={() => router.push('/settings/capture')}
                />
              )}
              {(g.actions.includes('RECONNECT') || g.actions.includes('RETRY_SYNC')) && (
                <Button
                  title="연동 화면으로"
                  variant="secondary"
                  onPress={() => router.push('/settings/connections')}
                />
              )}
              {(g.actions.includes('UPLOAD_AGAIN') || g.actions.includes('GO_EXCEL_IMPORT')) && (
                <Button
                  title="엑셀 가져오기"
                  variant="secondary"
                  onPress={() => router.push('/settings/excel')}
                />
              )}
              <Button
                title="고객지원 문의"
                variant="outline"
                onPress={() => router.push('/settings/support')}
              />
            </>
          }
        />
      ))}
    </Screen>
  );
}
