import { z } from 'zod';

/** 금액 입력: 숫자 또는 "12,500" 같은 문자열 → "12500.00" 문자열. 0 초과, 1조 미만 */
export const moneyInput = z.union([z.number(), z.string()]).transform((v, ctx) => {
  const s = String(v).replace(/[,\s원₩]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: '금액은 0보다 큰 숫자로 입력해 주세요.' });
    return z.NEVER;
  }
  const n = Number(s);
  if (n <= 0 || n >= 1e12) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: '금액 범위를 확인해 주세요.' });
    return z.NEVER;
  }
  return Number(s).toFixed(2);
});

/** 0 허용 금액 (자산·잔액 등) */
export const moneyInputAllowZero = z.union([z.number(), z.string()]).transform((v, ctx) => {
  const s = String(v).replace(/[,\s원₩]/g, '');
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: '금액을 숫자로 입력해 주세요.' });
    return z.NEVER;
  }
  return Number(s).toFixed(2);
});

export const passwordSchema = z
  .string()
  .min(8, '비밀번호는 8자 이상이어야 합니다.')
  .max(72, '비밀번호는 72자 이하여야 합니다.')
  .regex(/[A-Za-z]/, '영문자를 1자 이상 포함해 주세요.')
  .regex(/\d/, '숫자를 1자 이상 포함해 주세요.');

export const signupSchema = z.object({
  email: z.string().trim().toLowerCase().email('올바른 이메일 주소를 입력해 주세요.').max(200),
  password: passwordSchema,
  name: z.string().trim().min(1, '이름을 입력해 주세요.').max(50),
  agreeTerms: z.literal(true, {
    errorMap: () => ({ message: '이용약관 및 개인정보 처리방침에 동의해 주세요.' }),
  }),
  platform: z.enum(['web', 'ios', 'android']).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('올바른 이메일 주소를 입력해 주세요.'),
  password: z.string().min(1, '비밀번호를 입력해 주세요.').max(200),
  platform: z.enum(['web', 'ios', 'android']).optional(),
});

export const passwordResetRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
});
export const passwordResetConfirmSchema = z.object({
  token: z.string().min(20).max(200),
  password: passwordSchema,
});
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: passwordSchema,
});

export const TRANSACTION_TYPES = ['INCOME', 'EXPENSE', 'TRANSFER'] as const;
export const TRANSACTION_SOURCES = [
  'MANUAL',
  'BANK_API',
  'CARD_API',
  'SMS',
  'NOTIFICATION',
  'EXCEL',
  'CSV',
  'RECURRING',
] as const;
export const PAYMENT_METHODS = [
  '현금',
  '신용카드',
  '체크카드',
  '계좌이체',
  '간편결제',
  '자동이체',
  '기타',
] as const;

export const transactionCreateSchema = z.object({
  occurredAt: z.coerce.date({ errorMap: () => ({ message: '거래일시를 입력해 주세요.' }) }),
  amount: moneyInput,
  type: z.enum(TRANSACTION_TYPES),
  categoryId: z.string().max(40).nullish(),
  merchant: z.string().trim().max(120).nullish(),
  institution: z.string().trim().max(60).nullish(),
  paymentMethod: z.string().trim().max(30).nullish(),
  accountId: z.string().max(40).nullish(),
  memo: z.string().trim().max(500).nullish(),
  clientRequestId: z.string().max(64).nullish(),
  /** 반복 거래로 함께 등록 */
  repeat: z
    .object({
      frequency: z.enum(['WEEKLY', 'MONTHLY', 'YEARLY']),
      isSubscription: z.boolean().default(false),
    })
    .nullish(),
});
export type TransactionCreateInput = z.input<typeof transactionCreateSchema>;

export const transactionUpdateSchema = transactionCreateSchema
  .omit({ clientRequestId: true, repeat: true })
  .partial()
  .extend({ status: z.enum(['ACTIVE', 'CANCELLED']).optional() });
export type TransactionUpdateInput = z.input<typeof transactionUpdateSchema>;

export const transactionQuerySchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  type: z.enum(TRANSACTION_TYPES).optional(),
  categoryId: z.string().optional(),
  accountId: z.string().optional(),
  source: z.enum(TRANSACTION_SOURCES).optional(),
  q: z.string().trim().max(100).optional(),
  minAmount: z.coerce.number().optional(),
  maxAmount: z.coerce.number().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(30),
});

export const categorySchema = z.object({
  name: z.string().trim().min(1, '카테고리 이름을 입력해 주세요.').max(20),
  kind: z.enum(['INCOME', 'EXPENSE']),
  icon: z.string().max(8).nullish(),
  color: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .nullish(),
  sortOrder: z.number().int().optional(),
});

export const ACCOUNT_TYPES = [
  'CASH',
  'BANK_ACCOUNT',
  'SAVINGS',
  'CREDIT_CARD',
  'CHECK_CARD',
  'SECURITIES',
  'EASY_PAY',
  'OTHER',
] as const;
export const ACCOUNT_TYPE_LABEL: Record<(typeof ACCOUNT_TYPES)[number], string> = {
  CASH: '현금',
  BANK_ACCOUNT: '은행 계좌',
  SAVINGS: '예적금',
  CREDIT_CARD: '신용카드',
  CHECK_CARD: '체크카드',
  SECURITIES: '증권 계좌',
  EASY_PAY: '간편결제',
  OTHER: '기타',
};

export const accountSchema = z.object({
  name: z.string().trim().min(1).max(40),
  type: z.enum(ACCOUNT_TYPES),
  institution: z.string().trim().max(40).nullish(),
  maskedNumber: z
    .string()
    .trim()
    .max(30)
    .regex(
      /^[\d*\-\s]*$/,
      '계좌/카드번호는 숫자, *, - 만 입력해 주세요. (전체 번호 대신 끝자리만 권장)',
    )
    .nullish(),
  balance: moneyInputAllowZero.optional(),
  includeInAssets: z.boolean().optional(),
});

export const budgetUpsertSchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, '월 형식은 YYYY-MM 입니다.'),
  total: moneyInputAllowZero.nullish(),
  categories: z
    .array(z.object({ categoryId: z.string(), amount: moneyInputAllowZero }))
    .default([]),
});

export const ASSET_TYPES = [
  'CASH',
  'DEPOSIT',
  'SAVINGS',
  'INVESTMENT',
  'REAL_ESTATE',
  'OTHER',
] as const;
export const ASSET_TYPE_LABEL: Record<(typeof ASSET_TYPES)[number], string> = {
  CASH: '현금',
  DEPOSIT: '은행 예금',
  SAVINGS: '적금',
  INVESTMENT: '투자자산',
  REAL_ESTATE: '부동산',
  OTHER: '기타 자산',
};
export const LIABILITY_TYPES = ['LOAN', 'MORTGAGE', 'CREDIT_CARD_UNPAID', 'OTHER'] as const;
export const LIABILITY_TYPE_LABEL: Record<(typeof LIABILITY_TYPES)[number], string> = {
  LOAN: '대출',
  MORTGAGE: '주택담보대출',
  CREDIT_CARD_UNPAID: '신용카드 미결제금액',
  OTHER: '기타 부채',
};

export const assetSchema = z.object({
  name: z.string().trim().min(1).max(40),
  type: z.enum(ASSET_TYPES),
  value: moneyInputAllowZero,
  memo: z.string().max(200).nullish(),
});

export const liabilitySchema = z.object({
  name: z.string().trim().min(1).max(40),
  type: z.enum(LIABILITY_TYPES),
  balance: moneyInputAllowZero,
  interestRate: z.coerce.number().min(0).max(100).nullish(),
  dueDay: z.coerce.number().int().min(1).max(31).nullish(),
  memo: z.string().max(200).nullish(),
});

export const recurringSchema = z.object({
  name: z.string().trim().min(1).max(40),
  amount: moneyInput,
  type: z.enum(['INCOME', 'EXPENSE']),
  categoryId: z.string().nullish(),
  merchant: z.string().max(120).nullish(),
  paymentMethod: z.string().max(30).nullish(),
  frequency: z.enum(['WEEKLY', 'MONTHLY', 'YEARLY']),
  dayOfPeriod: z.coerce.number().int().min(0).max(31),
  monthOfYear: z.coerce.number().int().min(1).max(12).nullish(),
  isSubscription: z.boolean().default(false),
  autoCreate: z.boolean().default(true),
  isActive: z.boolean().default(true),
  startDate: z.coerce.date().optional(),
});

export const NOTIFICATION_TYPES = [
  'BUDGET_70',
  'BUDGET_90',
  'BUDGET_OVER',
  'RECURRING_DUE',
  'CARD_PAYMENT',
  'MONTHLY_REPORT',
  'SYNC_FAILED',
  'DATA_SYNC_FAILED',
] as const;
export type NotificationTypeValue = (typeof NOTIFICATION_TYPES)[number];
export const NOTIFICATION_TYPE_LABEL: Record<NotificationTypeValue, string> = {
  BUDGET_70: '예산 70% 도달',
  BUDGET_90: '예산 90% 도달',
  BUDGET_OVER: '예산 초과',
  RECURRING_DUE: '정기결제 예정',
  CARD_PAYMENT: '카드 결제 알림',
  MONTHLY_REPORT: '월간 소비 리포트',
  SYNC_FAILED: '금융 연동 실패',
  DATA_SYNC_FAILED: '데이터 동기화 실패',
};
export const DEFAULT_NOTIFICATION_PREFS: Record<NotificationTypeValue, boolean> =
  Object.fromEntries(NOTIFICATION_TYPES.map((t) => [t, true])) as Record<
    NotificationTypeValue,
    boolean
  >;

export const settingsUpdateSchema = z.object({
  notificationPrefs: z.record(z.enum(NOTIFICATION_TYPES), z.boolean()).optional(),
  smsCaptureConsent: z.boolean().optional(),
  notificationCaptureConsent: z.boolean().optional(),
  storeRawMessages: z.boolean().optional(),
  selfTransferMode: z.enum(['SKIP', 'RECORD_AS_TRANSFER']).optional(),
  ownerAliases: z.array(z.string().trim().min(2).max(20)).max(5).optional(),
});

export const ingestMessageSchema = z.object({
  messages: z
    .array(
      z.object({
        source: z.enum(['SMS', 'NOTIFICATION']),
        text: z.string().min(1).max(1000),
        title: z.string().max(200).nullish(),
        packageName: z.string().max(200).nullish(),
        receivedAt: z.coerce.date(),
        clientId: z.string().max(64).optional(),
      }),
    )
    .min(1)
    .max(100),
});

export const parsePreviewSchema = z.object({
  text: z.string().min(1).max(1000),
  receivedAt: z.coerce.date().optional(),
});

export const importMappingSchema = z.object({
  mapping: z.record(z.string(), z.number().int().min(0)),
  options: z
    .object({ positiveAmountAs: z.enum(['EXPENSE', 'INCOME']).default('EXPENSE') })
    .default({}),
});

export const importCommitSchema = importMappingSchema.extend({
  skipDuplicates: z.boolean().default(true),
  saveMappingName: z.string().trim().max(40).nullish(),
  /** 미리보기에서 사용자가 제외한 행 번호 */
  excludeRows: z.array(z.number().int()).default([]),
});

export const restoreSchema = z.object({
  mode: z.enum(['merge', 'replace']),
  data: z.object({ format: z.literal('jeollo-backup'), version: z.number() }).passthrough(),
});
