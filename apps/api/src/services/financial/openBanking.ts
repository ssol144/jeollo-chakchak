/**
 * 금융결제원 오픈뱅킹 어댑터 (LIVE 모드)
 *
 * ⚠ 주의 - 실제 서비스 적용 전 반드시 확인할 사항
 * - 오픈뱅킹은 이용기관 승인(핀테크 기업 등록, 보안점검 등)을 받은 사업자만 사용할 수 있다.
 * - 아래 엔드포인트·파라미터는 금융결제원 오픈뱅킹 개발자 사이트(테스트베드)의 공개 API 명세를
 *   기준으로 작성했으며, 실제 계약·명세 버전에 따라 달라질 수 있다. (실 API 로 검증되지 않은 코드)
 * - 카드 승인내역 등 카드 데이터는 오픈뱅킹 범위가 제한적이며, 본격적인 카드·증권 데이터는
 *   마이데이터(본인신용정보관리업) 라이선스 또는 라이선스를 보유한 중계기관 계약이 필요하다.
 * - 사용자의 은행 비밀번호는 절대 받지 않는다. 사용자는 금융결제원 인증 화면에서 직접 동의한다.
 */
import { randomInt } from 'node:crypto';
import { INSTITUTIONS, toKstParts } from '@jeollo/shared';
import {
  ProviderError,
  type ConnectStart,
  type FinancialProvider,
  type ProviderAccount,
  type ProviderTokens,
  type ProviderTransaction,
  type SupportedInstitution,
} from './types';

interface Config {
  clientId: string;
  clientSecret: string;
  baseUrl: string;
  redirectUri?: string;
  orgCode?: string;
}

/** 오픈뱅킹 응답코드 → 내부 오류코드 (대표 코드만 매핑, 나머지는 API_UNREACHABLE) */
function mapRspCode(code: string | undefined): ProviderError | null {
  if (!code || code === 'A0000') return null;
  if (['O0001', 'O0002', 'O0003'].includes(code)) return new ProviderError('AUTH_EXPIRED');
  if (code.startsWith('A0007') || code === 'A0020')
    return new ProviderError('INSTITUTION_MAINTENANCE');
  if (code === 'A0013' || code === 'A0012') return new ProviderError('PERMISSION_DENIED');
  if (code === 'A0302') return new ProviderError('ACCOUNT_NOT_FOUND');
  return new ProviderError('API_UNREACHABLE', `금융기관 응답 오류 (${code})`);
}

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => {
  const p = toKstParts(d);
  return `${p.year}${pad(p.month)}${pad(p.day)}`;
};
const ymdhms = (d: Date) => {
  const p = toKstParts(d);
  return `${ymd(d)}${pad(p.hour)}${pad(p.minute)}${pad(p.second)}`;
};

export class OpenBankingProvider implements FinancialProvider {
  readonly kind = 'OPEN_BANKING' as const;
  constructor(private cfg: Config) {}

  supportedInstitutions(): SupportedInstitution[] {
    // 오픈뱅킹 참가 은행 (카드사는 별도 계약 필요 → 미지원으로 표시)
    return INSTITUTIONS.filter((i) => i.type === 'BANK').map((i) => ({
      code: i.code,
      name: i.name,
      type: i.type,
    }));
  }

  private async call<T>(path: string, init: RequestInit & { token?: string } = {}): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${this.cfg.baseUrl}${path}`, {
        ...init,
        headers: {
          ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
          ...(init.headers ?? {}),
        },
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new ProviderError('API_UNREACHABLE');
    }
    if (res.status === 401) throw new ProviderError('AUTH_EXPIRED');
    if (res.status === 403) throw new ProviderError('PERMISSION_DENIED');
    if (res.status >= 500) throw new ProviderError('API_UNREACHABLE');
    const body = (await res.json().catch(() => ({}))) as any;
    const err = mapRspCode(body.rsp_code);
    if (err) throw err;
    return body as T;
  }

  async startConnect(input: {
    userId: string;
    institutionCode: string;
    state: string;
  }): Promise<ConnectStart> {
    if (!this.cfg.redirectUri)
      throw new ProviderError('NOT_CONFIGURED', 'BANK_API_REDIRECT_URI 가 설정되지 않았습니다.');
    if (!this.supportedInstitutions().some((i) => i.code === input.institutionCode)) {
      throw new ProviderError('INSTITUTION_UNSUPPORTED');
    }
    const q = new URLSearchParams({
      response_type: 'code',
      client_id: this.cfg.clientId,
      redirect_uri: this.cfg.redirectUri,
      scope: 'login inquiry',
      state: input.state.slice(0, 32).padEnd(32, '0'),
      auth_type: '0',
    });
    return {
      kind: 'REDIRECT',
      url: `${this.cfg.baseUrl}/oauth/2.0/authorize?${q}`,
      state: input.state,
    };
  }

  async completeConnect(input: { code: string }): Promise<ProviderTokens> {
    const body = new URLSearchParams({
      code: input.code,
      client_id: this.cfg.clientId,
      client_secret: this.cfg.clientSecret,
      redirect_uri: this.cfg.redirectUri ?? '',
      grant_type: 'authorization_code',
    });
    const r = await this.call<any>('/oauth/2.0/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    if (!r.access_token) throw new ProviderError('PERMISSION_DENIED');
    return {
      accessToken: r.access_token,
      refreshToken: r.refresh_token,
      expiresAt: new Date(Date.now() + Number(r.expires_in ?? 0) * 1000),
      userRef: r.user_seq_no,
    };
  }

  async listAccounts(tokens: ProviderTokens): Promise<ProviderAccount[]> {
    const q = new URLSearchParams({
      user_seq_no: tokens.userRef ?? '',
      include_cancel_yn: 'N',
      sort_order: 'D',
    });
    const r = await this.call<any>(`/v2.0/account/list?${q}`, { token: tokens.accessToken });
    const list: any[] = r.res_list ?? [];
    return list.map((a) => ({
      externalId: a.fintech_use_num,
      name: a.account_alias || `${a.bank_name} 계좌`,
      type: 'BANK_ACCOUNT' as const,
      maskedNumber: a.account_num_masked ?? '',
      balance: '0',
    }));
  }

  /** 오픈뱅킹 거래고유번호: 이용기관코드(10) + 'U' + 9자리 (하루 내 유일해야 함) */
  private bankTranId(): string {
    if (!this.cfg.orgCode)
      throw new ProviderError('NOT_CONFIGURED', 'BANK_API_ORG_CODE 가 설정되지 않았습니다.');
    return `${this.cfg.orgCode}U${String(randomInt(0, 999_999_999)).padStart(9, '0')}`;
  }

  async listTransactions(
    tokens: ProviderTokens,
    account: ProviderAccount,
    from: Date,
    to: Date,
  ): Promise<ProviderTransaction[]> {
    const out: ProviderTransaction[] = [];
    let beforeInquiryTraceInfo = '';
    for (let page = 0; page < 20; page++) {
      const q = new URLSearchParams({
        bank_tran_id: this.bankTranId(),
        fintech_use_num: account.externalId,
        inquiry_type: 'A',
        inquiry_base: 'D',
        from_date: ymd(from),
        to_date: ymd(to),
        sort_order: 'D',
        tran_dtime: ymdhms(new Date()),
        ...(beforeInquiryTraceInfo ? { befor_inquiry_trace_info: beforeInquiryTraceInfo } : {}),
      });
      const r = await this.call<any>(`/v2.0/account/transaction_list/fin_num?${q}`, {
        token: tokens.accessToken,
      });
      for (const t of r.res_list ?? []) {
        const d = String(t.tran_date);
        const tm = String(t.tran_time ?? '000000');
        const occurredAt = new Date(
          `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${tm.slice(0, 2)}:${tm.slice(2, 4)}:${tm.slice(4, 6)}+09:00`,
        );
        out.push({
          externalId: `${account.externalId}:${d}${tm}:${t.tran_amt}:${t.after_balance_amt}`,
          occurredAt,
          amount: String(t.tran_amt),
          direction: t.inout_type === '입금' ? 'IN' : 'OUT',
          description: t.print_content ?? t.tran_type ?? '',
          counterpart: t.print_content ?? undefined,
          balanceAfter: t.after_balance_amt ? String(t.after_balance_amt) : undefined,
        });
      }
      if (r.next_page_yn !== 'Y') break;
      beforeInquiryTraceInfo = r.befor_inquiry_trace_info;
    }
    return out;
  }
}
