import { FINANCIAL_APP_PACKAGES } from '../institutions';
import { parseFinancialMessage, type ParsedFinancialMessage } from './sms';

export interface CapturedNotification {
  packageName: string;
  title?: string | null;
  text: string;
  postedAt: Date;
}

/** 허용된 금융 앱의 알림인지 확인 (기기에서 1차 필터) */
export function isFinancialAppPackage(packageName: string): boolean {
  return Object.prototype.hasOwnProperty.call(FINANCIAL_APP_PACKAGES, packageName);
}

/**
 * 금융 앱 푸시 알림을 거래 정보로 변환한다.
 * 알림은 보통 제목에 금융사/거래유형, 본문에 금액·가맹점이 있어 둘을 합쳐 분석한다.
 */
export function parseFinancialNotification(n: CapturedNotification): ParsedFinancialMessage | null {
  if (!isFinancialAppPackage(n.packageName)) return null;
  const appName = FINANCIAL_APP_PACKAGES[n.packageName];
  const merged = [n.title ?? '', n.text].filter(Boolean).join('\n');
  // 본문에 기관명이 없으면 앱 이름을 앞에 붙여 기관을 식별한다
  const text = merged.includes(appName.replace(/은행|카드/, '')) ? merged : `${appName}\n${merged}`;
  return parseFinancialMessage(text, n.postedAt);
}
