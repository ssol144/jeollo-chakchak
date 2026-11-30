import type { InstitutionType } from '@jeollo/shared';

/** 금융 연동 오류 코드 → 연동 문제 해결 센터 안내와 1:1 매핑 (shared/troubleshooting.ts) */
export type ProviderErrorCode =
  | 'INSTITUTION_MAINTENANCE'
  | 'AUTH_EXPIRED'
  | 'API_UNREACHABLE'
  | 'PERMISSION_DENIED'
  | 'ACCOUNT_NOT_FOUND'
  | 'INSTITUTION_UNSUPPORTED'
  | 'NOT_CONFIGURED';

export const PROVIDER_ERROR_MESSAGE: Record<ProviderErrorCode, string> = {
  INSTITUTION_MAINTENANCE: '금융기관 시스템 점검 중입니다.',
  AUTH_EXPIRED: '연동 인증이 만료되었습니다. 다시 연결해 주세요.',
  API_UNREACHABLE: '금융기관 서버와 통신할 수 없습니다.',
  PERMISSION_DENIED: '조회 권한(동의)이 없습니다.',
  ACCOUNT_NOT_FOUND: '연결된 계좌/카드를 찾을 수 없습니다.',
  INSTITUTION_UNSUPPORTED: '현재 공식 API 연동을 지원하지 않는 금융기관입니다.',
  NOT_CONFIGURED: '서버에 금융 API 인증정보가 설정되지 않았습니다.',
};

export class ProviderError extends Error {
  constructor(
    public code: ProviderErrorCode,
    message?: string,
  ) {
    super(message ?? PROVIDER_ERROR_MESSAGE[code]);
  }
}

export interface ProviderTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: Date;
  /** 제공자별 사용자 식별값 (오픈뱅킹 user_seq_no 등) */
  userRef?: string;
}

export interface ProviderAccount {
  externalId: string;
  name: string;
  type: 'BANK_ACCOUNT' | 'SAVINGS' | 'CREDIT_CARD' | 'CHECK_CARD' | 'SECURITIES' | 'EASY_PAY';
  maskedNumber: string;
  balance: string;
}

export interface ProviderTransaction {
  externalId: string;
  occurredAt: Date;
  amount: string;
  direction: 'IN' | 'OUT';
  description: string;
  counterpart?: string;
  isCancel?: boolean;
  balanceAfter?: string;
}

export interface SupportedInstitution {
  code: string;
  name: string;
  type: InstitutionType;
}

export type ConnectStart =
  | { kind: 'REDIRECT'; url: string; state: string }
  | { kind: 'DONE'; tokens: ProviderTokens };

export interface FinancialProvider {
  readonly kind: 'MOCK' | 'OPEN_BANKING';
  supportedInstitutions(): SupportedInstitution[];
  startConnect(input: {
    userId: string;
    institutionCode: string;
    state: string;
    simulateError?: ProviderErrorCode;
  }): Promise<ConnectStart>;
  completeConnect(input: { code: string; state: string }): Promise<ProviderTokens>;
  listAccounts(tokens: ProviderTokens, institutionCode: string): Promise<ProviderAccount[]>;
  listTransactions(
    tokens: ProviderTokens,
    account: ProviderAccount,
    from: Date,
    to: Date,
    ctx: { institutionCode: string; ownerName: string },
  ): Promise<ProviderTransaction[]>;
}
