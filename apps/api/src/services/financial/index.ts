import { env } from '../../env';
import { MockProvider } from './mock';
import { OpenBankingProvider } from './openBanking';
import type { FinancialProvider } from './types';

let provider: FinancialProvider | null = null;

/** 환경변수에 금융 API 인증정보가 있으면 LIVE(오픈뱅킹), 없으면 MOCK 제공자를 사용 */
export function getProvider(): FinancialProvider {
  if (provider) return provider;
  provider =
    env.bank.mode === 'LIVE'
      ? new OpenBankingProvider({
          clientId: env.bank.apiKey!,
          clientSecret: env.bank.apiSecret!,
          baseUrl: env.bank.baseUrl,
          redirectUri: env.bank.redirectUri,
          orgCode: env.bank.orgCode,
        })
      : new MockProvider();
  return provider;
}

export * from './types';
