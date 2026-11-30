/**
 * 안전한 로거 - 요청 본문·금액·계좌번호·토큰 등 금융정보와 개인정보를 기록하지 않는다.
 * 메시지에 섞여 들어온 숫자열(카드/계좌번호 후보)과 이메일은 마스킹한다.
 */
const SENSITIVE = [
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]'],
  [/\b\d{2,6}[-*]\d{2,6}[-*][\d*]{2,8}\b/g, '[account]'],
  [/\b\d{8,19}\b/g, '[number]'],
  [/(Bearer\s+)[\w.-]+/gi, '$1[token]'],
] as const;

export function sanitize(msg: string): string {
  let out = msg;
  for (const [re, rep] of SENSITIVE) out = out.replace(re, rep as string);
  return out;
}

const quiet = process.env.NODE_ENV === 'test';

export const logger = {
  info: (msg: string) => !quiet && console.log(`[api] ${sanitize(msg)}`),
  warn: (msg: string) => !quiet && console.warn(`[api] ⚠ ${sanitize(msg)}`),
  error: (msg: string, err?: unknown) =>
    console.error(
      `[api] ✖ ${sanitize(msg)}`,
      err instanceof Error ? sanitize(err.stack ?? err.message) : '',
    ),
};
