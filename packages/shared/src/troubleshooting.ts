/**
 * 연동 문제 해결 센터 콘텐츠 (웹·앱 공통)
 *
 * 원칙
 * - 실패 시 "연동 실패"만 보여주지 않고 원인 → 확인 방법 → 해결 단계 → 바로가기 버튼을 제공한다.
 * - 실제 OS/권한 상태는 앱이 확인 가능한 경우에만 표시한다 (이 파일은 안내 문구만 담는다).
 * - 제조사·OS 버전별 메뉴 이름은 다를 수 있으므로 '앱에서 바로 열기' 버튼을 우선 안내한다.
 *   (아래 경로는 2024~2025년 출시 Android 13~15 / One UI 5~7 기준으로 작성했으며,
 *    업데이트에 따라 메뉴명이 바뀔 수 있다.)
 */

export type GuideCategory = 'SMS' | 'NOTIFICATION' | 'BANK_API' | 'EXCEL' | 'SYNC' | 'IOS';

export type GuideAction =
  | 'OPEN_APP_SETTINGS' // 앱 정보 화면 (Android)
  | 'OPEN_NOTIFICATION_LISTENER_SETTINGS' // 알림 접근 허용 화면 (Android)
  | 'OPEN_BATTERY_SETTINGS'
  | 'REQUEST_SMS_PERMISSION'
  | 'TEST_CONNECTION'
  | 'RECONNECT'
  | 'RETRY_SYNC'
  | 'UPLOAD_AGAIN'
  | 'GO_EXCEL_IMPORT'
  | 'CONTACT_SUPPORT';

export interface GuideVariant {
  /** 예: '삼성 갤럭시 (One UI)', '구글 픽셀 / 순정 Android', 'LG (Android 12 이하)' */
  label: string;
  steps: string[];
}

export interface TroubleshootingGuide {
  id: string;
  category: GuideCategory;
  title: string;
  summary: string;
  causes: string[];
  requiredPermissions: string[];
  /** 공통 해결 단계 */
  steps: string[];
  /** 제조사/OS별 설정 경로 차이 */
  variants?: GuideVariant[];
  actions: GuideAction[];
  /** 해당 기능을 쓸 수 없는 환경에 대한 대체 방법 */
  alternatives?: string[];
}

export const TROUBLESHOOTING_GUIDES: TroubleshootingGuide[] = [
  // ------------------------------------------------------------------ SMS
  {
    id: 'sms-permission-denied',
    category: 'SMS',
    title: '문자 연동이 되지 않아요 (Android)',
    summary: '금융 문자를 읽으려면 휴대폰에서 절로착착의 SMS 권한을 허용해야 합니다.',
    causes: [
      '문자(SMS) 권한을 거부했거나 "다시 묻지 않음"을 선택함',
      '앱을 Play 스토어가 아닌 경로(APK)로 설치해 "제한된 설정"이 적용됨 (Android 13 이상, 일부 기기)',
      '배터리 절약 기능이 백그라운드 수신을 막음',
      '금융사가 문자 대신 앱 푸시로만 알림을 보내도록 설정됨',
    ],
    requiredPermissions: [
      'SMS 수신(RECEIVE_SMS)',
      'SMS 읽기(READ_SMS) - 과거 문자 가져오기 시에만',
    ],
    steps: [
      '휴대폰 설정을 엽니다. (아래 "설정 열기" 버튼을 누르면 절로착착 앱 정보 화면으로 바로 이동합니다)',
      '"애플리케이션"(또는 "앱") 메뉴로 이동합니다.',
      '목록에서 "절로착착"을 선택합니다.',
      '"권한" → "SMS"를 눌러 "허용"으로 바꿉니다. (SMS 항목이 없으면 아래 "SMS 항목이 보이지 않을 때"를 확인하세요)',
      '절로착착으로 돌아와 "연결 테스트"를 누르거나 앱을 다시 실행합니다.',
    ],
    variants: [
      {
        label: '삼성 갤럭시 (One UI 5~7)',
        steps: ['설정 → 애플리케이션 → 절로착착 → 권한 → SMS → 허용'],
      },
      {
        label: '구글 픽셀 / 순정 Android 13~15',
        steps: ['설정 → 앱 → 모든 앱 보기 → 절로착착 → 권한 → SMS → 허용'],
      },
      {
        label: 'LG (Android 12 이하, 제조사 업데이트 종료 기기)',
        steps: ['설정 → 앱 및 알림 → 앱 정보 → 절로착착 → 권한 → SMS → 허용'],
      },
      {
        label: 'SMS 항목이 보이지 않거나 회색으로 비활성화될 때',
        steps: [
          '앱 정보 화면 오른쪽 위 ⋮(더보기) → "제한된 설정 허용"을 누릅니다. (APK로 직접 설치한 경우)',
          '본인 인증(지문/PIN) 후 다시 권한 → SMS 에서 허용합니다.',
          '메뉴가 없다면 Play 스토어 정식 버전으로 재설치해 주세요.',
        ],
      },
    ],
    actions: ['REQUEST_SMS_PERMISSION', 'OPEN_APP_SETTINGS', 'TEST_CONNECTION', 'CONTACT_SUPPORT'],
    alternatives: [
      '금융 앱의 푸시 알림을 쓰고 있다면 "알림 연동"을 사용하세요.',
      '문자를 길게 눌러 복사한 뒤 "문자 붙여넣기로 등록"을 이용할 수 있습니다.',
    ],
  },
  {
    id: 'sms-not-recognized',
    category: 'SMS',
    title: '문자는 오는데 거래로 등록되지 않아요',
    summary: '권한은 정상이지만 문자 형식을 인식하지 못했거나 중복·이체로 판단된 경우입니다.',
    causes: [
      '지원하지 않는 금융사 문자 형식',
      '같은 거래가 이미 등록되어 중복으로 처리됨 (문자와 알림이 동시에 오는 경우)',
      '내 계좌 간 이체로 판단되어 자동 기록에서 제외됨 (설정 → 보안/데이터에서 변경 가능)',
      '광고성 문자로 분류됨',
    ],
    requiredPermissions: [],
    steps: [
      '내역 화면에서 같은 금액의 거래가 이미 있는지 확인합니다.',
      '설정 → 문자 연동 → "최근 인식 결과"에서 처리 결과(등록/중복/이체 제외/인식 실패)를 확인합니다.',
      '인식 실패라면 문자를 복사해 "문자 붙여넣기로 등록"에서 직접 등록할 수 있습니다.',
      '고객지원으로 문자 형식을 알려주시면(금액·이름 등 개인정보는 가려서) 인식 규칙을 추가합니다.',
    ],
    actions: ['CONTACT_SUPPORT'],
  },
  // ------------------------------------------------------------ NOTIFICATION
  {
    id: 'notification-access-denied',
    category: 'NOTIFICATION',
    title: '알림 연동이 되지 않아요 (Android)',
    summary: '카드·은행 앱 푸시 알림을 읽으려면 "알림 접근" 특별 권한이 필요합니다.',
    causes: [
      '알림 접근 권한이 꺼져 있음',
      '앱 업데이트·재설치 후 권한이 초기화됨',
      '금융 앱 자체의 푸시 알림이 꺼져 있음',
      '배터리 최적화로 알림 수신 서비스가 종료됨',
      'APK 직접 설치로 "제한된 설정"이 적용됨 (Android 13 이상)',
    ],
    requiredPermissions: ['알림 접근(Notification Listener) 특별 권한'],
    steps: [
      '휴대폰 설정을 엽니다. ("알림 접근 설정 열기" 버튼을 누르면 해당 화면으로 바로 이동합니다)',
      '"알림 접근" 또는 "특별한 앱 접근" 메뉴로 이동합니다.',
      '절로착착의 알림 접근 권한을 허용합니다.',
      '절로착착으로 돌아와 "연결 테스트"를 진행합니다.',
      '카드·은행 앱 설정에서 결제/입출금 푸시 알림이 켜져 있는지 확인합니다.',
    ],
    variants: [
      {
        label: '삼성 갤럭시 (One UI 5~7)',
        steps: [
          '설정 → 애플리케이션 → (오른쪽 위 ⋮) 특별한 접근 → 알림 읽기, 답장 및 제어(버전에 따라 "기기 및 앱 알림") → 절로착착 켜기',
          '설정 → 배터리 → 백그라운드 사용 한도 → "절전 예외 앱"에 절로착착 추가',
        ],
      },
      {
        label: '구글 픽셀 / 순정 Android 13~15',
        steps: [
          '설정 → 앱 → 특별한 앱 액세스 → 기기 및 앱 알림 → 절로착착 → 허용',
          '설정 → 앱 → 절로착착 → 앱 배터리 사용량 → "제한 없음"',
        ],
      },
      {
        label: 'LG (Android 12 이하)',
        steps: ['설정 → 앱 및 알림 → 고급 → 특별한 앱 접근 → 알림 액세스 → 절로착착 허용'],
      },
      {
        label: '권한 스위치가 회색이라 켤 수 없을 때',
        steps: ['설정 → 애플리케이션 → 절로착착 → ⋮ → "제한된 설정 허용" 후 다시 시도'],
      },
    ],
    actions: [
      'OPEN_NOTIFICATION_LISTENER_SETTINGS',
      'OPEN_BATTERY_SETTINGS',
      'TEST_CONNECTION',
      'CONTACT_SUPPORT',
    ],
  },
  // ------------------------------------------------------------------- iOS
  {
    id: 'ios-capture-unavailable',
    category: 'IOS',
    title: 'iPhone에서는 문자·알림 자동 수집이 안 되나요?',
    summary:
      'iOS는 보안 정책상 일반 앱이 다른 앱의 문자나 알림을 읽을 수 없습니다. 이는 앱 오류가 아니라 운영체제 제한입니다.',
    causes: ['iOS 운영체제 정책 (모든 가계부 앱에 동일하게 적용)'],
    requiredPermissions: [],
    steps: [
      '은행·카드 연동(공식 API)을 이용해 거래내역을 자동으로 가져옵니다.',
      '은행/카드사 앱에서 거래내역을 엑셀로 내려받아 "엑셀 연동"으로 가져옵니다.',
      '문자를 길게 눌러 복사 → 절로착착 "문자 붙여넣기로 등록"에 붙여넣으면 자동으로 분석합니다.',
    ],
    actions: ['GO_EXCEL_IMPORT'],
    alternatives: ['은행 및 카드 연동', '엑셀/CSV 가져오기', '문자 붙여넣기'],
  },
  // --------------------------------------------------------------- BANK API
  {
    id: 'bank-maintenance',
    category: 'BANK_API',
    title: '금융기관 점검 중',
    summary:
      '금융기관 시스템 점검 시간에는 조회가 되지 않습니다. 보통 자정 전후(23:30~00:30)에 정기 점검이 있습니다.',
    causes: ['금융기관 정기/긴급 점검'],
    requiredPermissions: [],
    steps: [
      '점검 시간이 지난 뒤 "다시 동기화"를 눌러 주세요.',
      '점검 일정은 해당 금융기관 홈페이지 공지에서 확인할 수 있습니다.',
    ],
    actions: ['RETRY_SYNC'],
  },
  {
    id: 'bank-auth-expired',
    category: 'BANK_API',
    title: '연동 인증이 만료되었어요',
    summary:
      '보안을 위해 금융기관 연동 동의는 일정 기간(오픈뱅킹 기준 통상 1년)이 지나면 다시 받아야 합니다.',
    causes: ['연동 동의 기간 만료', '금융기관에서 접근 토큰을 폐기함', '인증서 갱신·비밀번호 변경'],
    requiredPermissions: ['금융기관 정보 조회 동의'],
    steps: [
      '"다시 연결하기"를 누릅니다.',
      '금융기관 인증 화면에서 본인 인증을 완료합니다. (절로착착은 은행 비밀번호를 저장하지 않습니다)',
      '연결 완료 후 자동으로 최근 거래내역을 가져옵니다.',
    ],
    actions: ['RECONNECT'],
  },
  {
    id: 'bank-api-unreachable',
    category: 'BANK_API',
    title: '금융기관과 통신할 수 없어요',
    summary: '네트워크 문제 또는 금융 API 서버 장애로 응답을 받지 못했습니다.',
    causes: ['일시적인 네트워크 오류', '금융 API 서버 장애', '요청 시간 초과'],
    requiredPermissions: [],
    steps: [
      '인터넷 연결을 확인합니다.',
      '잠시 후 "다시 동기화"를 누릅니다.',
      '계속 실패하면 고객지원으로 연동 ID와 함께 문의해 주세요.',
    ],
    actions: ['RETRY_SYNC', 'CONTACT_SUPPORT'],
  },
  {
    id: 'bank-permission',
    category: 'BANK_API',
    title: '접근 권한이 없어요',
    summary: '조회 동의 범위에 해당 계좌/카드가 포함되지 않았거나 동의가 철회되었습니다.',
    causes: ['조회 동의 범위 부족', '금융기관 앱에서 연동(동의) 철회', '계좌 해지·카드 재발급'],
    requiredPermissions: ['잔액·거래내역 조회 동의'],
    steps: [
      '"다시 연결하기"에서 조회할 계좌·카드를 다시 선택해 동의합니다.',
      '카드를 재발급했다면 새 카드로 다시 연결합니다.',
    ],
    actions: ['RECONNECT'],
  },
  {
    id: 'bank-account-not-found',
    category: 'BANK_API',
    title: '연결된 계좌를 찾을 수 없어요',
    summary: '금융기관에서 계좌/카드 정보를 찾지 못했습니다.',
    causes: ['계좌 해지 또는 휴면 전환', '카드 해지·재발급', '본인 명의가 아닌 계좌'],
    requiredPermissions: [],
    steps: [
      '금융기관 앱에서 계좌 상태를 확인합니다.',
      '해지된 계좌는 연동을 해제하고, 새 계좌로 다시 연결합니다.',
    ],
    actions: ['RECONNECT'],
  },
  {
    id: 'bank-unsupported',
    category: 'BANK_API',
    title: '지원하지 않는 금융기관이에요',
    summary: '해당 금융기관은 현재 공식 API 연동을 지원하지 않습니다.',
    causes: ['금융기관이 API를 제공하지 않음', '절로착착이 아직 이용 계약을 맺지 않음'],
    requiredPermissions: [],
    steps: [
      '금융기관 홈페이지/앱에서 거래내역을 엑셀(또는 CSV)로 내려받습니다.',
      '절로착착 → 설정 → 엑셀 연동에서 파일을 가져옵니다.',
      'Android라면 문자 연동·알림 연동으로 자동 기록할 수 있습니다.',
    ],
    actions: ['GO_EXCEL_IMPORT'],
  },
  {
    id: 'bank-not-configured',
    category: 'BANK_API',
    title: '실제 금융 연동이 아직 설정되지 않았어요 (Mock 모드)',
    summary:
      '서버에 금융 API 인증정보(BANK_API_KEY 등)가 없어 모의(Mock) 데이터로 동작 중입니다. 표시되는 거래는 실제 금융정보가 아닙니다.',
    causes: ['금융결제원 오픈뱅킹/마이데이터 이용 계약 및 인증정보 미발급'],
    requiredPermissions: [],
    steps: [
      '운영자: docs/BANK_INTEGRATION.md 를 참고해 이용기관 등록 후 .env 에 인증정보를 입력합니다.',
    ],
    actions: ['GO_EXCEL_IMPORT'],
  },
  // ------------------------------------------------------------------ EXCEL
  {
    id: 'excel-format',
    category: 'EXCEL',
    title: '파일 형식을 확인해 주세요',
    summary: 'XLSX, XLS(은행 HTML형 포함), CSV 파일만 가져올 수 있습니다.',
    causes: [
      '지원하지 않는 확장자(.pdf, .hwp 등)',
      '구형 바이너리 XLS(Excel 97-2003) 파일',
      '파일 손상',
    ],
    requiredPermissions: [],
    steps: [
      '엑셀에서 파일을 연 뒤 "다른 이름으로 저장" → "Excel 통합 문서(*.xlsx)" 또는 "CSV UTF-8"로 저장합니다.',
      '저장한 파일을 다시 업로드합니다.',
    ],
    actions: ['UPLOAD_AGAIN'],
  },
  {
    id: 'excel-size',
    category: 'EXCEL',
    title: '파일이 너무 커요',
    summary: '한 번에 최대 5MB, 5,000행까지 가져올 수 있습니다.',
    causes: ['기간이 너무 긴 거래내역', '불필요한 시트/이미지 포함'],
    requiredPermissions: [],
    steps: [
      '기간을 나눠(예: 3개월 단위) 내려받아 여러 번 가져옵니다.',
      '거래내역 시트만 남기고 저장합니다.',
    ],
    actions: ['UPLOAD_AGAIN'],
  },
  {
    id: 'excel-date',
    category: 'EXCEL',
    title: '날짜를 인식하지 못했어요',
    summary: '날짜 열이 텍스트·특수 형식이면 인식하지 못할 수 있습니다.',
    causes: [
      '날짜 열을 잘못 지정함',
      '지원하지 않는 날짜 형식(예: "24일")',
      '날짜와 시간이 다른 열에 있음',
    ],
    requiredPermissions: [],
    steps: [
      '열 매핑에서 "거래일시"에 날짜가 들어있는 열을 지정합니다.',
      '시간이 별도 열이면 "거래시각"도 지정합니다.',
      '지원 형식: 2026-11-24, 2026.11.24, 2026/11/24, 20261124, 2026년 11월 24일 (+ 시:분)',
    ],
    actions: ['UPLOAD_AGAIN'],
  },
  {
    id: 'excel-amount',
    category: 'EXCEL',
    title: '금액 열을 확인해 주세요',
    summary: '금액 열이 지정되지 않았거나 숫자가 아닌 값이 있습니다.',
    causes: ['입금/출금 열을 바꿔 지정함', '금액에 문자(예: "만원") 포함', '합계·소계 행 포함'],
    requiredPermissions: [],
    steps: [
      '입금액/출금액이 나뉜 양식이면 두 열을 각각 지정합니다.',
      '금액 한 열이면 "거래금액"을 지정하고, 입출금 구분 열이 있으면 함께 지정합니다.',
      '합계 행은 미리보기에서 오류로 표시되며 가져오기에서 제외됩니다.',
    ],
    actions: ['UPLOAD_AGAIN'],
  },
  {
    id: 'excel-required',
    category: 'EXCEL',
    title: '필수 항목이 비어 있어요',
    summary: '거래일시와 금액은 반드시 필요합니다.',
    causes: ['필수 열 매핑 누락', '해당 행의 값이 비어 있음'],
    requiredPermissions: [],
    steps: [
      '열 매핑에서 거래일시와 금액 열을 지정합니다.',
      '오류 행은 제외하고 나머지만 가져올 수 있습니다.',
    ],
    actions: ['UPLOAD_AGAIN'],
  },
  {
    id: 'excel-encrypted',
    category: 'EXCEL',
    title: '암호가 걸린 파일이에요',
    summary: '일부 은행·카드사는 엑셀 파일에 암호를 겁니다. 암호화된 파일은 읽을 수 없습니다.',
    causes: ['파일 열기 암호 설정 (보통 생년월일 6자리 등)'],
    requiredPermissions: [],
    steps: [
      'PC 엑셀에서 파일을 열고 암호를 입력합니다.',
      '파일 → 정보 → 통합 문서 보호 → 암호 설정에서 암호를 지우고 저장합니다.',
      '저장한 파일을 다시 업로드합니다.',
    ],
    actions: ['UPLOAD_AGAIN'],
  },
  // ------------------------------------------------------------------- SYNC
  {
    id: 'device-sync-failed',
    category: 'SYNC',
    title: '앱과 웹 데이터가 맞지 않아요',
    summary:
      '네트워크가 끊긴 상태에서 등록한 거래는 휴대폰에 임시 저장되었다가 연결되면 자동으로 전송됩니다.',
    causes: ['오프라인 상태', '로그인 만료', '서버 일시 장애'],
    requiredPermissions: [],
    steps: [
      '인터넷 연결을 확인합니다.',
      '앱의 홈 화면을 아래로 당겨 새로고침합니다.',
      '계속되면 로그아웃 후 다시 로그인합니다.',
    ],
    actions: ['RETRY_SYNC', 'CONTACT_SUPPORT'],
  },
];

/** 서버 오류 코드 → 안내 ID */
export const ERROR_CODE_TO_GUIDE: Record<string, string> = {
  INSTITUTION_MAINTENANCE: 'bank-maintenance',
  AUTH_EXPIRED: 'bank-auth-expired',
  API_UNREACHABLE: 'bank-api-unreachable',
  PERMISSION_DENIED: 'bank-permission',
  ACCOUNT_NOT_FOUND: 'bank-account-not-found',
  INSTITUTION_UNSUPPORTED: 'bank-unsupported',
  NOT_CONFIGURED: 'bank-not-configured',
  FILE_FORMAT: 'excel-format',
  FILE_TOO_LARGE: 'excel-size',
  FILE_ENCRYPTED: 'excel-encrypted',
  LEGACY_XLS: 'excel-format',
  DATE_FORMAT: 'excel-date',
  AMOUNT_FORMAT: 'excel-amount',
  REQUIRED_MISSING: 'excel-required',
  SMS_PERMISSION_DENIED: 'sms-permission-denied',
  NOTIFICATION_ACCESS_DENIED: 'notification-access-denied',
  DEVICE_SYNC_FAILED: 'device-sync-failed',
};

export const GUIDE_CATEGORY_LABEL: Record<GuideCategory, string> = {
  SMS: '문자 연동',
  NOTIFICATION: '알림 연동',
  BANK_API: '은행·카드 연동',
  EXCEL: '엑셀 업로드',
  SYNC: '데이터 동기화',
  IOS: 'iPhone',
};

export const GUIDE_ACTION_LABEL: Record<GuideAction, string> = {
  OPEN_APP_SETTINGS: '앱 설정 열기',
  OPEN_NOTIFICATION_LISTENER_SETTINGS: '알림 접근 설정 열기',
  OPEN_BATTERY_SETTINGS: '배터리 설정 열기',
  REQUEST_SMS_PERMISSION: '문자 권한 요청',
  TEST_CONNECTION: '연결 테스트',
  RECONNECT: '다시 연결하기',
  RETRY_SYNC: '다시 동기화',
  UPLOAD_AGAIN: '파일 다시 올리기',
  GO_EXCEL_IMPORT: '엑셀로 가져오기',
  CONTACT_SUPPORT: '고객지원 문의',
};

export function getGuide(id: string): TroubleshootingGuide | undefined {
  return TROUBLESHOOTING_GUIDES.find((g) => g.id === id);
}

export function guideForErrorCode(
  code: string | null | undefined,
): TroubleshootingGuide | undefined {
  if (!code) return undefined;
  const id = ERROR_CODE_TO_GUIDE[code];
  return id ? getGuide(id) : undefined;
}
