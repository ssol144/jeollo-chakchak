/**
 * Mock(모의) 금융 데이터 제공자
 * - 실제 금융 API 인증정보가 없어도 연동 화면·동기화·오류 안내를 개발/테스트할 수 있게 한다.
 * - 생성되는 모든 데이터는 가상의 데이터이며 실제 금융정보가 아니다.
 * - 같은 연결·날짜에는 항상 같은 거래가 생성되도록(결정적) 시드 기반 난수를 사용한다.
 * - 'MOCK 오류 시뮬레이션' 으로 점검/인증만료 등 실패 상황을 재현할 수 있다.
 */
import { createHash } from 'node:crypto';
import { INSTITUTIONS, kstDate, toKstParts } from '@jeollo/shared';
import {
  ProviderError,
  type ConnectStart,
  type FinancialProvider,
  type ProviderAccount,
  type ProviderErrorCode,
  type ProviderTokens,
  type ProviderTransaction,
  type SupportedInstitution,
} from './types';

function seeded(seed: string) {
  let h = parseInt(createHash('sha256').update(seed).digest('hex').slice(0, 8), 16);
  return () => {
    h = (h * 1664525 + 1013904223) % 4294967296;
    return h / 4294967296;
  };
}

const CARD_MERCHANTS: Array<[string, number, number]> = [
  ['스타벅스 (가상)', 4500, 7000],
  ['GS25 (가상)', 2000, 12000],
  ['배달의민족 (가상)', 15000, 35000],
  ['쿠팡 (가상)', 9900, 89000],
  ['카카오T 택시 (가상)', 5000, 22000],
  ['CGV (가상)', 14000, 30000],
  ['올리브영 (가상)', 8000, 45000],
  ['김밥천국 (가상)', 4000, 9000],
];

/** 테스트용: 이 기관코드로 연결하면 항상 해당 오류가 발생 */
export const MOCK_ERROR_INSTITUTIONS: Record<string, ProviderErrorCode> = {
  MOCK_MAINTENANCE: 'INSTITUTION_MAINTENANCE',
  MOCK_EXPIRED: 'AUTH_EXPIRED',
};

export class MockProvider implements FinancialProvider {
  readonly kind = 'MOCK' as const;

  supportedInstitutions(): SupportedInstitution[] {
    return INSTITUTIONS.filter((i) =>
      ['BANK', 'CARD', 'SECURITIES', 'EASY_PAY'].includes(i.type),
    ).map((i) => ({
      code: i.code,
      name: i.name,
      type: i.type,
    }));
  }

  async startConnect(input: {
    userId: string;
    institutionCode: string;
    state: string;
    simulateError?: ProviderErrorCode;
  }): Promise<ConnectStart> {
    if (input.simulateError) throw new ProviderError(input.simulateError);
    if (!this.supportedInstitutions().some((i) => i.code === input.institutionCode)) {
      throw new ProviderError('INSTITUTION_UNSUPPORTED');
    }
    return {
      kind: 'DONE',
      tokens: {
        accessToken: `mock-at-${input.state}`,
        refreshToken: `mock-rt-${input.state}`,
        expiresAt: new Date(Date.now() + 90 * 24 * 3600 * 1000),
        userRef: `mock-user-${input.userId.slice(-6)}`,
      },
    };
  }

  async completeConnect(): Promise<ProviderTokens> {
    throw new ProviderError(
      'INSTITUTION_UNSUPPORTED',
      'Mock 모드에서는 리다이렉트 인증을 사용하지 않습니다.',
    );
  }

  async listAccounts(tokens: ProviderTokens, institutionCode: string): Promise<ProviderAccount[]> {
    this.checkSimulatedFailure(tokens);
    const inst = INSTITUTIONS.find((i) => i.code === institutionCode);
    const rnd = seeded(`${tokens.accessToken}:accounts`);
    const last4 = String(1000 + Math.floor(rnd() * 8999));
    if (inst?.type === 'CARD') {
      return [
        {
          externalId: `${institutionCode}-card-${last4}`,
          name: `${inst.name} (가상 카드)`,
          type: 'CREDIT_CARD',
          maskedNumber: `****-****-****-${last4}`,
          balance: String(Math.round(rnd() * 800_000)),
        },
      ];
    }
    if (inst?.type === 'SECURITIES') {
      return [
        {
          externalId: `${institutionCode}-sec-${last4}`,
          name: `${inst.name} 종합계좌 (가상)`,
          type: 'SECURITIES',
          maskedNumber: `***-**-${last4}`,
          balance: String(Math.round(rnd() * 20_000_000)),
        },
      ];
    }
    if (inst?.type === 'EASY_PAY') {
      return [
        {
          externalId: `${institutionCode}-pay-${last4}`,
          name: `${inst.name} 머니 (가상)`,
          type: 'EASY_PAY',
          maskedNumber: `***${last4}`,
          balance: String(Math.round(rnd() * 300_000)),
        },
      ];
    }
    return [
      {
        externalId: `${institutionCode}-acct-${last4}`,
        name: `${inst?.name ?? '은행'} 입출금 (가상)`,
        type: 'BANK_ACCOUNT',
        maskedNumber: `${last4.slice(0, 3)}-***-${last4}`,
        balance: String(1_000_000 + Math.round(rnd() * 5_000_000)),
      },
      {
        externalId: `${institutionCode}-sav-${last4}`,
        name: `${inst?.name ?? '은행'} 적금 (가상)`,
        type: 'SAVINGS',
        maskedNumber: `${last4.slice(0, 3)}-***-${last4}9`,
        balance: String(3_000_000 + Math.round(rnd() * 3_000_000)),
      },
    ];
  }

  async listTransactions(
    tokens: ProviderTokens,
    account: ProviderAccount,
    from: Date,
    to: Date,
    ctx: { institutionCode: string; ownerName: string },
  ): Promise<ProviderTransaction[]> {
    this.checkSimulatedFailure(tokens);
    if (account.type === 'SAVINGS' || account.type === 'SECURITIES') return [];
    const out: ProviderTransaction[] = [];
    const start = toKstParts(from);
    for (let i = 0; ; i++) {
      const day = kstDate(start.year, start.month, start.day + i);
      if (day > to) break;
      const p = toKstParts(day);
      const rnd = seeded(`${account.externalId}:${p.year}-${p.month}-${p.day}`);
      const at = (h: number, m: number) => kstDate(p.year, p.month, p.day, h, m);
      if (
        account.type === 'CREDIT_CARD' ||
        account.type === 'CHECK_CARD' ||
        account.type === 'EASY_PAY'
      ) {
        const n = Math.floor(rnd() * 3); // 하루 0~2건
        for (let k = 0; k < n; k++) {
          const [name, min, max] = CARD_MERCHANTS[Math.floor(rnd() * CARD_MERCHANTS.length)];
          const amount = Math.round((min + rnd() * (max - min)) / 100) * 100;
          const t = at(9 + Math.floor(rnd() * 12), Math.floor(rnd() * 60));
          if (t > to) continue;
          out.push({
            externalId: `${account.externalId}:${t.getTime()}:${k}`,
            occurredAt: t,
            amount: String(amount),
            direction: 'OUT',
            description: name,
            counterpart: name,
          });
        }
        continue;
      }
      // 은행 입출금
      if (p.day === 25)
        out.push({
          externalId: `${account.externalId}:salary:${p.year}${p.month}`,
          occurredAt: at(9, 0),
          amount: '3200000',
          direction: 'IN',
          description: '급여 (가상)',
          counterpart: '(주)가상회사 급여',
        });
      if (p.day === 5)
        out.push({
          externalId: `${account.externalId}:rent:${p.year}${p.month}`,
          occurredAt: at(10, 0),
          amount: '550000',
          direction: 'OUT',
          description: '월세 자동이체 (가상)',
          counterpart: '월세',
        });
      if (p.day === 15)
        out.push({
          externalId: `${account.externalId}:tel:${p.year}${p.month}`,
          occurredAt: at(8, 30),
          amount: '55000',
          direction: 'OUT',
          description: 'KT 통신요금 (가상)',
          counterpart: 'KT통신요금',
        });
      if (p.day === 26) {
        // 내 계좌 간 이체 예시: 본인 명의 다른 계좌로 이체 (같은 날 다른 기관에서 입금 거래가 생성됨)
        out.push({
          externalId: `${account.externalId}:self:${p.year}${p.month}`,
          occurredAt: at(12, 0),
          amount: '500000',
          direction: ctx.institutionCode === 'BANK_KAKAO' ? 'IN' : 'OUT',
          description: '본인 계좌 이체 (가상)',
          counterpart: ctx.ownerName,
        });
      }
      if (rnd() < 0.08) {
        const t = at(13, 20);
        if (t <= to)
          out.push({
            externalId: `${account.externalId}:atm:${t.getTime()}`,
            occurredAt: t,
            amount: '50000',
            direction: 'OUT',
            description: 'ATM 출금 (가상)',
            counterpart: 'ATM 출금',
          });
      }
    }
    return out.filter((t) => t.occurredAt >= from && t.occurredAt <= to);
  }

  private checkSimulatedFailure(tokens: ProviderTokens) {
    const m = tokens.accessToken.match(/simulate:([A-Z_]+)/);
    if (m) throw new ProviderError(m[1] as ProviderErrorCode);
  }
}
