/** API 응답 DTO - 웹·앱이 같은 타입을 사용한다. 금액은 항상 문자열("12500.00") */
import type { BudgetProgress } from './budget';
import type { CategoryShare, MonthlyReport, SeriesPoint, Totals } from './stats';

export type TxType = 'INCOME' | 'EXPENSE' | 'TRANSFER';
export type TxSource =
  | 'MANUAL'
  | 'BANK_API'
  | 'CARD_API'
  | 'SMS'
  | 'NOTIFICATION'
  | 'EXCEL'
  | 'CSV'
  | 'RECURRING';

export const SOURCE_LABEL: Record<TxSource, string> = {
  MANUAL: '직접 입력',
  BANK_API: '은행 연동',
  CARD_API: '카드 연동',
  SMS: '문자',
  NOTIFICATION: '알림',
  EXCEL: '엑셀',
  CSV: 'CSV',
  RECURRING: '정기 거래',
};

export const TYPE_LABEL: Record<TxType, string> = {
  INCOME: '수입',
  EXPENSE: '지출',
  TRANSFER: '이체',
};

export interface UserDTO {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}

export interface AuthResponse {
  user: UserDTO;
  /** 모바일 앱에만 본문으로 전달. 웹은 httpOnly 쿠키로만 전달(XSS 시 토큰 탈취 방지) */
  accessToken?: string;
  refreshToken?: string;
  accessTokenExpiresIn: number;
}

export interface CategoryDTO {
  id: string;
  name: string;
  kind: 'INCOME' | 'EXPENSE';
  icon: string | null;
  color: string | null;
  sortOrder: number;
  isDefault: boolean;
  isArchived: boolean;
}

export interface AccountDTO {
  id: string;
  name: string;
  type: string;
  institution: string | null;
  maskedNumber: string | null;
  balance: string;
  connectionId: string | null;
  includeInAssets: boolean;
  isActive: boolean;
}

export interface TransactionDTO {
  id: string;
  occurredAt: string;
  amount: string;
  type: TxType;
  status: 'ACTIVE' | 'CANCELLED';
  categoryId: string | null;
  category: Pick<CategoryDTO, 'id' | 'name' | 'icon' | 'color'> | null;
  merchant: string | null;
  institution: string | null;
  paymentMethod: string | null;
  accountId: string | null;
  memo: string | null;
  source: TxSource;
  hasReceipt: boolean;
  excludedReason: string | null;
  recurringId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface ConnectionDTO {
  id: string;
  provider: 'MOCK' | 'OPEN_BANKING' | 'MYDATA';
  institutionCode: string;
  institutionName: string;
  institutionType: string;
  status: 'CONNECTED' | 'SYNCING' | 'ERROR' | 'EXPIRED' | 'DISCONNECTED';
  lastSyncedAt: string | null;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  guideId: string | null;
  accounts: AccountDTO[];
  isMock: boolean;
}

export interface UpcomingRecurringDTO {
  id: string;
  name: string;
  amount: string;
  type: 'INCOME' | 'EXPENSE';
  nextDate: string;
  daysLeft: number;
  isSubscription: boolean;
  category: Pick<CategoryDTO, 'id' | 'name' | 'icon'> | null;
}

export interface NetWorthDTO {
  totalAssets: string;
  totalLiabilities: string;
  netWorth: string;
  breakdown: Array<{ label: string; amount: string; kind: 'ASSET' | 'LIABILITY' }>;
}

export interface DashboardDTO {
  month: string;
  totals: Totals;
  previousTotals: Totals;
  expenseChangeRate: number | null;
  budget: BudgetProgress | null;
  netWorth: NetWorthDTO;
  categories: CategoryShare[];
  recentTransactions: TransactionDTO[];
  upcoming: UpcomingRecurringDTO[];
  connections: Array<
    Pick<ConnectionDTO, 'id' | 'institutionName' | 'status' | 'lastSyncedAt' | 'isMock' | 'guideId'>
  >;
  capture: { smsConsent: boolean; notificationConsent: boolean; lastCapturedAt: string | null };
  unreadNotifications: number;
}

export interface BudgetDTO {
  month: string;
  total: (BudgetProgress & { id: string | null }) | null;
  categories: Array<
    BudgetProgress & { id: string; categoryId: string; categoryName: string; icon: string | null }
  >;
  /** 예산이 없지만 지출이 있는 카테고리 */
  unbudgeted: Array<{ categoryId: string | null; categoryName: string; spent: string }>;
  daily: SeriesPoint[];
}

export interface StatsSummaryDTO {
  month: string;
  totals: Totals;
  previousTotals: Totals;
  expenseChangeRate: number | null;
  incomeChangeRate: number | null;
}

export type { SeriesPoint, CategoryShare, MonthlyReport, Totals, BudgetProgress };

export type IngestResultStatus =
  | 'CREATED'
  | 'DUPLICATE'
  | 'CANCEL_MATCHED'
  | 'SELF_TRANSFER_SKIPPED'
  | 'RECORDED_AS_TRANSFER'
  | 'UNRECOGNIZED'
  | 'NO_CONSENT';

export const INGEST_STATUS_LABEL: Record<IngestResultStatus, string> = {
  CREATED: '등록됨',
  DUPLICATE: '중복(이미 등록됨)',
  CANCEL_MATCHED: '취소 반영',
  SELF_TRANSFER_SKIPPED: '내 계좌 간 이체 - 기록 안 함',
  RECORDED_AS_TRANSFER: '이체로 기록(통계 제외)',
  UNRECOGNIZED: '인식 실패',
  NO_CONSENT: '수집 동의 필요',
};

export interface IngestResult {
  clientId?: string;
  status: IngestResultStatus;
  transactionId?: string;
  message?: string;
}

export interface ImportPreviewRow {
  rowNumber: number;
  status: 'OK' | 'DUPLICATE' | 'ERROR' | 'SELF_TRANSFER';
  errors: string[];
  occurredAt?: string;
  type?: 'INCOME' | 'EXPENSE';
  amount?: string;
  merchant?: string | null;
  categoryName?: string;
}

export interface ImportUploadDTO {
  jobId: string;
  fileName: string;
  fileType: string;
  headers: string[];
  headerRow: number;
  sampleRows: string[][];
  totalRows: number;
  suggestedMapping: Record<string, number>;
  savedMappingName: string | null;
}

export interface ImportPreviewDTO {
  jobId: string;
  mappingErrors: string[];
  rows: ImportPreviewRow[];
  summary: { ok: number; duplicate: number; error: number; selfTransfer: number; total: number };
}

export interface NotificationDTO {
  id: string;
  type: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
  data: Record<string, unknown> | null;
}

export interface SettingsDTO {
  notificationPrefs: Record<string, boolean>;
  smsCaptureConsentAt: string | null;
  notificationCaptureConsentAt: string | null;
  storeRawMessages: boolean;
  selfTransferMode: 'SKIP' | 'RECORD_AS_TRANSFER';
  ownerAliases: string[];
}

export interface HealthDTO {
  status: 'ok' | 'degraded';
  db: boolean;
  bankMode: 'MOCK' | 'LIVE';
  mailMode: 'CONSOLE' | 'SMTP';
  version: string;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown; guideId?: string };
}
