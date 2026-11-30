/**
 * 문자·알림 연동 (Android)
 * - 권한 요청 전에 사용 목적을 먼저 설명한다
 * - 실제 OS 권한 상태를 확인할 수 있을 때만 '현재 상태'를 표시한다 (확인 불가 시 추측하지 않음)
 * - 거부되면 단계별 설정 안내 + 설정 화면 바로가기
 * - iOS / Expo Go 는 기능을 쓸 수 없음을 명확히 안내하고 대체 수단을 제시한다
 */
import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Linking, Platform, Text, View } from 'react-native';
import { router } from 'expo-router';
import { INGEST_STATUS_LABEL, getGuide, type SettingsDTO } from '@jeollo/shared';
import { api } from '../../src/lib/api';
import { useApi } from '../../src/lib/hooks';
import {
  Capture,
  applyCaptureSettings,
  checkSmsPermission,
  requestSmsPermission,
  uploadCaptured,
  type SmsPermission,
} from '../../src/lib/capture';
import { Badge, Button, Card, Notice, Screen, Toggle, s } from '../../src/components/ui';
import { GuideView } from '../../src/components/guide-view';

const PERM_LABEL: Record<SmsPermission, [string, 'green' | 'red' | 'gray']> = {
  granted: ['허용됨', 'green'],
  denied: ['허용 안 됨', 'red'],
  never_ask_again: ['거부됨 (다시 묻지 않음)', 'red'],
  unavailable: ['확인 불가', 'gray'],
};

export default function CaptureScreen() {
  const { data: settings, reload } = useApi<SettingsDTO>('/api/settings');
  const [sms, setSms] = useState<SmsPermission>('unavailable');
  const [noti, setNoti] = useState<boolean | null>(null);
  const [pending, setPending] = useState(0);
  const [testing, setTesting] = useState(false);

  const refresh = useCallback(async () => {
    setSms(await checkSmsPermission());
    setNoti(Capture.isNotificationAccessGranted());
    setPending(Capture.pendingCount());
  }, []);

  useEffect(() => {
    void refresh();
    // 설정 화면에서 돌아오면 권한 상태 다시 확인
    const sub = AppState.addEventListener('change', (st) => st === 'active' && void refresh());
    return () => sub.remove();
  }, [refresh]);

  useEffect(() => {
    if (settings)
      applyCaptureSettings(
        Boolean(settings.smsCaptureConsentAt),
        Boolean(settings.notificationCaptureConsentAt),
      );
  }, [settings]);

  if (Platform.OS !== 'android') {
    return (
      <Screen>
        <GuideView
          guide={getGuide('ios-capture-unavailable')!}
          defaultOpen
          actions={
            <>
              <Button title="은행·카드 연동" onPress={() => router.push('/settings/connections')} />
              <Button
                title="엑셀 가져오기"
                variant="secondary"
                onPress={() => router.push('/settings/excel')}
              />
              <Button
                title="문자 붙여넣기"
                variant="outline"
                onPress={() => router.push('/paste')}
              />
            </>
          }
        />
      </Screen>
    );
  }

  const enableSms = async (on: boolean) => {
    if (!on) {
      await api.patch('/api/settings', { smsCaptureConsent: false });
      return reload();
    }
    // 1) 목적 설명 → 2) 권한 요청 → 3) 동의 저장
    Alert.alert(
      '금융 문자 자동 기록',
      '카드 승인·취소, 입출금 문자에서 금액·가맹점·일시만 읽어 가계부에 기록합니다.\n\n• 금융 문자가 아닌 개인 문자는 저장·전송하지 않아요\n• 문자 원문은 기본적으로 저장하지 않아요\n• 언제든 이 화면에서 끌 수 있어요',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '계속',
          onPress: async () => {
            const r = await requestSmsPermission();
            setSms(r);
            if (r === 'granted') {
              await api.patch('/api/settings', { smsCaptureConsent: true });
              reload();
            }
          },
        },
      ],
    );
  };

  const enableNoti = async (on: boolean) => {
    if (!on) {
      await api.patch('/api/settings', { notificationCaptureConsent: false });
      return reload();
    }
    Alert.alert(
      '금융 앱 알림 자동 기록',
      '카드·은행 앱의 결제·입출금 알림을 읽어 가계부에 기록합니다. 메신저 등 금융 앱이 아닌 알림은 읽자마자 버려요.\n\n다음 화면에서 "절로착착"의 알림 접근을 허용해 주세요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '설정으로 이동',
          onPress: async () => {
            await api.patch('/api/settings', { notificationCaptureConsent: true });
            reload();
            Capture.openNotificationAccessSettings();
          },
        },
      ],
    );
  };

  const smsGuide = getGuide('sms-permission-denied')!;
  const notiGuide = getGuide('notification-access-denied')!;

  return (
    <Screen
      onRefresh={() => {
        void refresh();
        reload();
      }}
    >
      {!Capture.captureAvailable && (
        <Notice tone="warning" title="개발 빌드가 필요해요">
          문자·알림 수집은 네이티브 기능이라 Expo Go 에서는 동작하지 않아요. `npx expo run:android`
          또는 EAS 개발 빌드로 설치하면 사용할 수 있어요. (권한 안내 화면은 그대로 확인할 수 있어요)
        </Notice>
      )}

      <Card title="문자 연동">
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={s.sub}>휴대폰 문자 권한</Text>
          <Badge text={PERM_LABEL[sms][0]} tone={PERM_LABEL[sms][1]} />
        </View>
        <Toggle
          label="금융 문자 자동 기록"
          desc="새로 도착하는 카드·은행 문자만 읽어요 (과거 문자는 읽지 않음)"
          value={Boolean(settings?.smsCaptureConsentAt) && sms === 'granted'}
          onChange={enableSms}
          disabled={!settings}
        />
        {sms !== 'granted' && settings?.smsCaptureConsentAt && (
          <Notice tone="error">
            수집에 동의했지만 휴대폰 권한이 꺼져 있어 문자를 읽을 수 없어요. 아래 안내를 따라 권한을
            허용해 주세요.
          </Notice>
        )}
      </Card>

      <Card title="알림 연동">
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={s.sub}>알림 접근 권한</Text>
          <Badge
            text={noti === null ? '확인 불가' : noti ? '허용됨' : '허용 안 됨'}
            tone={noti === null ? 'gray' : noti ? 'green' : 'red'}
          />
        </View>
        <Toggle
          label="금융 앱 알림 자동 기록"
          desc="카드·은행·간편결제 앱 알림만 읽어요"
          value={Boolean(settings?.notificationCaptureConsentAt) && noti === true}
          onChange={enableNoti}
          disabled={!settings}
        />
        {noti === false && settings?.notificationCaptureConsentAt && (
          <Notice tone="error">
            알림 접근 권한이 꺼져 있어요. "알림 접근 설정 열기"를 눌러 절로착착을 허용해 주세요.
          </Notice>
        )}
      </Card>

      <Card title="연결 테스트">
        <Text style={s.sub}>기기에 대기 중인 금융 메시지 {pending}건</Text>
        <Button
          title="지금 가져오기"
          variant="secondary"
          loading={testing}
          onPress={async () => {
            setTesting(true);
            try {
              const r = await uploadCaptured();
              const counts = r.reduce<Record<string, number>>(
                (a, x) => ({ ...a, [x.status]: (a[x.status] ?? 0) + 1 }),
                {},
              );
              Alert.alert(
                '연결 테스트',
                r.length
                  ? Object.entries(counts)
                      .map(
                        ([k, v]) =>
                          `${INGEST_STATUS_LABEL[k as keyof typeof INGEST_STATUS_LABEL]} ${v}건`,
                      )
                      .join('\n')
                  : `새로 수집된 금융 메시지가 없어요.\n\n문자 권한: ${PERM_LABEL[sms][0]}\n알림 접근: ${noti === null ? '확인 불가' : noti ? '허용됨' : '허용 안 됨'}`,
              );
            } catch (e) {
              Alert.alert('전송 실패', String(e));
            } finally {
              setTesting(false);
              void refresh();
            }
          }}
        />
      </Card>

      {settings && (
        <Card title="내 계좌 간 이체">
          <Toggle
            label="자동 기록하지 않기"
            desc="A은행 → B은행처럼 내 돈을 옮긴 출금·입금 짝은 기록하지 않아요. 끄면 '이체'로 기록하고 통계에서만 제외해요."
            value={settings.selfTransferMode === 'SKIP'}
            onChange={async (v) => {
              await api.patch('/api/settings', {
                selfTransferMode: v ? 'SKIP' : 'RECORD_AS_TRANSFER',
              });
              reload();
            }}
          />
        </Card>
      )}

      <Text style={[s.cardTitle, { marginTop: 8 }]}>연동이 안 될 때</Text>
      <GuideView
        guide={smsGuide}
        defaultOpen={sms === 'denied' || sms === 'never_ask_again'}
        status={
          <Text>
            문자 권한: {PERM_LABEL[sms][0]} · 서버 수집 동의:{' '}
            {settings?.smsCaptureConsentAt ? '동의함' : '동의 안 함'}
          </Text>
        }
        actions={
          <>
            {sms !== 'never_ask_again' && (
              <Button title="문자 권한 요청" onPress={() => void enableSms(true)} />
            )}
            <Button
              title="앱 설정 열기"
              variant="secondary"
              onPress={() => void Linking.openSettings()}
            />
            <Button title="연결 테스트" variant="outline" onPress={() => void refresh()} />
          </>
        }
      />
      <GuideView
        guide={notiGuide}
        defaultOpen={noti === false && Boolean(settings?.notificationCaptureConsentAt)}
        status={
          <Text>
            알림 접근:{' '}
            {noti === null ? '확인 불가 (개발 빌드 필요)' : noti ? '허용됨' : '허용 안 됨'}
          </Text>
        }
        actions={
          <>
            <Button
              title="알림 접근 설정 열기"
              onPress={() => Capture.openNotificationAccessSettings()}
              disabled={!Capture.captureAvailable}
            />
            <Button
              title="앱 설정 열기 (배터리·제한된 설정)"
              variant="secondary"
              onPress={() => void Linking.openSettings()}
            />
          </>
        }
      />
      <Button
        title="연동 문제 해결 센터"
        variant="outline"
        onPress={() => router.push('/settings/troubleshooting')}
      />
    </Screen>
  );
}
