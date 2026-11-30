/**
 * Android 금융 문자·알림 수집 네이티브 모듈 JS 래퍼
 * - Expo Go, iOS, 웹에서는 네이티브 모듈이 없으므로 available=false 로 동작 (앱이 죽지 않음)
 * - 실제 수집은 개발 빌드(npx expo run:android 또는 EAS Build)에서만 동작
 */
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

export interface CapturedItem {
  id: string;
  source: 'SMS' | 'NOTIFICATION';
  text: string;
  title?: string | null;
  packageName?: string | null;
  receivedAt: number; // epoch ms
}

interface NativeModule {
  setEnabled(sms: boolean, notification: boolean): void;
  isNotificationAccessGranted(): boolean;
  openNotificationAccessSettings(): void;
  getPendingCount(): number;
  drainQueue(): string; // JSON 배열
  setAllowedPackages(packages: string[]): void;
}

const native =
  Platform.OS === 'android' ? requireOptionalNativeModule<NativeModule>('JeolloCapture') : null;

export const captureAvailable = Boolean(native);

export function setCaptureEnabled(sms: boolean, notification: boolean) {
  native?.setEnabled(sms, notification);
}

/** 알림 접근 권한 허용 여부. 확인할 수 없는 환경이면 null (추측하지 않음) */
export function isNotificationAccessGranted(): boolean | null {
  return native ? native.isNotificationAccessGranted() : null;
}

export function openNotificationAccessSettings() {
  native?.openNotificationAccessSettings();
}

export function setAllowedPackages(packages: string[]) {
  native?.setAllowedPackages(packages);
}

export function pendingCount(): number {
  return native ? native.getPendingCount() : 0;
}

/** 기기에 쌓인 수집 대기 항목을 꺼낸다 (꺼낸 항목은 기기에서 삭제) */
export function drainQueue(): CapturedItem[] {
  if (!native) return [];
  try {
    return JSON.parse(native.drainQueue()) as CapturedItem[];
  } catch {
    return [];
  }
}
