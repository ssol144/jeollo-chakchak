export type InstitutionType = 'BANK' | 'CARD' | 'SECURITIES' | 'EASY_PAY' | 'SAVINGS';

export interface Institution {
  code: string;
  name: string;
  type: InstitutionType;
  /** 문자/알림 본문에서 기관을 식별할 때 쓰는 패턴 (우선순위: 배열 순서) */
  patterns: RegExp[];
}

/**
 * 국내 주요 금융기관 목록.
 * code 는 내부 식별용이며 금융결제원 표준 기관코드와 반드시 일치하지는 않는다.
 * (오픈뱅킹 연동 시에는 어댑터에서 표준코드로 변환)
 */
export const INSTITUTIONS: Institution[] = [
  // 카드사 - "KB국민카드" 가 "KB" 은행보다 먼저 매칭되도록 카드사를 앞에 둔다
  { code: 'CARD_SHINHAN', name: '신한카드', type: 'CARD', patterns: [/신한카드/, /신한\s*체크/] },
  {
    code: 'CARD_KB',
    name: 'KB국민카드',
    type: 'CARD',
    patterns: [/KB\s*국민\s*카드/i, /국민카드/, /KB\s*카드/i],
  },
  { code: 'CARD_SAMSUNG', name: '삼성카드', type: 'CARD', patterns: [/삼성카드/] },
  { code: 'CARD_HYUNDAI', name: '현대카드', type: 'CARD', patterns: [/현대카드/] },
  { code: 'CARD_LOTTE', name: '롯데카드', type: 'CARD', patterns: [/롯데카드/] },
  { code: 'CARD_WOORI', name: '우리카드', type: 'CARD', patterns: [/우리카드/] },
  { code: 'CARD_HANA', name: '하나카드', type: 'CARD', patterns: [/하나카드/] },
  { code: 'CARD_BC', name: 'BC카드', type: 'CARD', patterns: [/BC\s*카드/i, /비씨카드/] },
  {
    code: 'CARD_NH',
    name: 'NH농협카드',
    type: 'CARD',
    patterns: [/NH\s*농협\s*카드/i, /농협카드/, /NH\s*카드/i],
  },
  { code: 'CARD_IBK', name: 'IBK기업카드', type: 'CARD', patterns: [/IBK\s*카드/i, /기업카드/] },
  {
    code: 'CARD_KAKAOBANK',
    name: '카카오뱅크카드',
    type: 'CARD',
    patterns: [/카카오뱅크\s*카드/, /카뱅\s*카드/],
  },
  {
    code: 'CARD_TOSS',
    name: '토스뱅크카드',
    type: 'CARD',
    patterns: [/토스뱅크\s*카드/, /토스\s*카드/],
  },
  // 은행
  {
    code: 'BANK_KB',
    name: 'KB국민은행',
    type: 'BANK',
    patterns: [/KB\s*국민\s*은행/i, /국민은행/, /\[KB\]/i, /^KB\b/i],
  },
  {
    code: 'BANK_SHINHAN',
    name: '신한은행',
    type: 'BANK',
    patterns: [/신한은행/, /\[신한\]/, /^신한\b/],
  },
  {
    code: 'BANK_WOORI',
    name: '우리은행',
    type: 'BANK',
    patterns: [/우리은행/, /\[우리\]/, /^우리\b/],
  },
  {
    code: 'BANK_HANA',
    name: '하나은행',
    type: 'BANK',
    patterns: [/하나은행/, /\[하나\]/, /^하나\b/],
  },
  {
    code: 'BANK_NH',
    name: 'NH농협은행',
    type: 'BANK',
    patterns: [/농협/, /NH\s*농협/i, /\[NH\]/i],
  },
  { code: 'BANK_IBK', name: 'IBK기업은행', type: 'BANK', patterns: [/기업은행/, /IBK/i] },
  { code: 'BANK_KAKAO', name: '카카오뱅크', type: 'BANK', patterns: [/카카오뱅크/, /카뱅/] },
  { code: 'BANK_TOSS', name: '토스뱅크', type: 'BANK', patterns: [/토스뱅크/] },
  { code: 'BANK_KBANK', name: '케이뱅크', type: 'BANK', patterns: [/케이뱅크/, /K\s*뱅크/i] },
  { code: 'BANK_SC', name: 'SC제일은행', type: 'BANK', patterns: [/SC\s*제일/i, /제일은행/] },
  { code: 'BANK_IM', name: 'iM뱅크', type: 'BANK', patterns: [/iM\s*뱅크/i, /대구은행/] },
  { code: 'BANK_BNK', name: '부산은행', type: 'BANK', patterns: [/부산은행/] },
  { code: 'BANK_KN', name: '경남은행', type: 'BANK', patterns: [/경남은행/] },
  { code: 'BANK_POST', name: '우체국', type: 'BANK', patterns: [/우체국/] },
  { code: 'BANK_MG', name: '새마을금고', type: 'BANK', patterns: [/새마을금고/, /MG/] },
  { code: 'BANK_CU', name: '신협', type: 'BANK', patterns: [/신협/] },
  // 간편결제
  { code: 'PAY_KAKAO', name: '카카오페이', type: 'EASY_PAY', patterns: [/카카오페이/] },
  { code: 'PAY_NAVER', name: '네이버페이', type: 'EASY_PAY', patterns: [/네이버페이/, /N\s*pay/i] },
  { code: 'PAY_TOSS', name: '토스페이', type: 'EASY_PAY', patterns: [/토스페이/, /^토스\b/] },
  { code: 'PAY_PAYCO', name: '페이코', type: 'EASY_PAY', patterns: [/페이코/, /PAYCO/i] },
  // 증권
  { code: 'SEC_MIRAE', name: '미래에셋증권', type: 'SECURITIES', patterns: [/미래에셋/] },
  { code: 'SEC_KIWOOM', name: '키움증권', type: 'SECURITIES', patterns: [/키움/] },
  { code: 'SEC_SAMSUNG', name: '삼성증권', type: 'SECURITIES', patterns: [/삼성증권/] },
  { code: 'SEC_KOREA', name: '한국투자증권', type: 'SECURITIES', patterns: [/한국투자/] },
];

export function findInstitutionByCode(code: string): Institution | undefined {
  return INSTITUTIONS.find((i) => i.code === code);
}

export function detectInstitution(text: string): Institution | undefined {
  const firstLines = text.split('\n').slice(0, 3).join('\n');
  // 앞부분(발신자 표기 위치)에서 먼저 찾고, 없으면 전체에서 찾는다
  for (const scope of [firstLines, text]) {
    for (const inst of INSTITUTIONS) {
      if (inst.patterns.some((p) => p.test(scope))) return inst;
    }
  }
  return undefined;
}

/**
 * Android 알림 수집 대상 금융 앱 패키지명 (허용 목록).
 * 이 목록에 없는 앱의 알림은 기기에서 즉시 버린다 (개인정보 최소 수집).
 * 패키지명은 각 금융사 정책에 따라 바뀔 수 있으므로 운영 중 주기적으로 점검해야 한다.
 */
export const FINANCIAL_APP_PACKAGES: Record<string, string> = {
  'com.shcard.smartpay': '신한카드',
  'com.kbcard.cxh.appcard': 'KB국민카드',
  'kr.co.samsungcard.mpocket': '삼성카드',
  'com.hyundaicard.appcard': '현대카드',
  'com.lcacApp': '롯데카드',
  'com.wooricard.smartapp': '우리카드',
  'com.hanaskcard.paycla': '하나카드',
  'com.bccard.android.mobilebcpaybook': 'BC카드',
  'nh.smart.nhallonepay': 'NH농협카드',
  'com.kbstar.kbbank': 'KB국민은행',
  'com.shinhan.sbanking': '신한은행',
  'com.wooribank.smart.npib': '우리은행',
  'com.kebhana.hanapush': '하나은행',
  'nh.smart.banking': 'NH농협은행',
  'com.ibk.android.ionebank': 'IBK기업은행',
  'com.kakaobank.channel': '카카오뱅크',
  'viva.republica.toss': '토스',
  'com.kbankwithu.smartbank': '케이뱅크',
  'com.kakaopay.app': '카카오페이',
  'com.nhn.android.search': '네이버페이',
};
