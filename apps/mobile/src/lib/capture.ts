/**
 * Android 문자·알림 수집 → 서버 전송
 * 기기 대기열(네이티브)에 쌓인 금융 메시지를 꺼내 /api/ingest/messages 로 보낸다.
 * 서버가 다시 분석해 중복·내 계좌 간 이체·취소를 처리한다.
 */
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import { FINANCIAL_APP_PACKAGES, parseFinancialMessage, type IngestResult } from '@jeollo/shared';
import * as Capture from '../../modules/jeollo-capture';
import { api } from './api';

export { Capture };

export type SmsPermission = 'granted' | 'denied' | 'never_ask_again' | 'unavailable';

/** 실제 OS 권한 상태 확인 (확인 불가능한 환경은 unavailable) */
export async function checkSmsPermission(): Promise<SmsPermission> {
  if (Platform.OS !== 'android') return 'unavailable';
  const ok = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECEIVE_SMS);
  return ok ? 'granted' : 'denied';
}

export async function requestSmsPermission(): Promise<SmsPermission> {
  if (Platform.OS !== 'android') return 'unavailable';
  const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECEIVE_SMS, {
    title: '금융 문자 자동 기록',
    message:
      '카드 승인·입출금 문자를 읽어 가계부에 자동으로 기록합니다. 금융 문자 외의 개인 문자는 저장하거나 전송하지 않습니다.',
    buttonPositive: '허용',
    buttonNegative: '거부',
  });
  return r === PermissionsAndroid.RESULTS.GRANTED
    ? 'granted'
    : r === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN
      ? 'never_ask_again'
      : 'denied';
}

export function applyCaptureSettings(sms: boolean, notification: boolean) {
  Capture.setAllowedPackages(Object.keys(FINANCIAL_APP_PACKAGES));
  Capture.setCaptureEnabled(sms, notification);
}

/** 대기열 전송. 금융 거래로 인식되지 않는 항목은 서버로 보내지 않고 버린다 */
export async function uploadCaptured(): Promise<IngestResult[]> {
  const items = Capture.drainQueue();
  const financial = items.filter((i) =>
    parseFinancialMessage(i.title ? `${i.title}\n${i.text}` : i.text, new Date(i.receivedAt)),
  );
  if (!financial.length) return [];
  const results: IngestResult[] = [];
  for (let i = 0; i < financial.length; i += 100) {
    const chunk = financial.slice(i, i + 100);
    const r = await api.post<{ results: IngestResult[] }>('/api/ingest/messages', {
      messages: chunk.map((m) => ({
        source: m.source,
        text: m.text,
        title: m.title,
        packageName: m.packageName,
        receivedAt: new Date(m.receivedAt).toISOString(),
        clientId: m.id,
      })),
    });
    results.push(...r.results);
  }
  return results;
}

let started = false;
/** 앱이 포그라운드로 올 때마다 수집분 전송 */
export function startCaptureSync() {
  if (started || !Capture.captureAvailable) return;
  started = true;
  void uploadCaptured().catch(() => undefined);
  AppState.addEventListener('change', (s) => {
    if (s === 'active') void uploadCaptured().catch(() => undefined);
  });
}
