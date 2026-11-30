/** 테스트용: 한글 문자열을 EUC-KR 바이트로 변환 (iconv-lite 가 설치되어 있으면 사용) */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
export default function toEucKr(s: string): Buffer {
  const iconv = require('iconv-lite');
  return iconv.encode(s, 'euc-kr');
}
