import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { env } from '../env';

/**
 * AES-256-GCM 암호화 (금융 토큰, 문자 원문, 외부 계좌 식별자 저장용)
 * 저장 형식: v1:<iv base64>:<tag base64>:<ciphertext base64>
 */
export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', env.encryptionKey, iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`;
}

export function decrypt(payload: string): string {
  const [v, ivB, tagB, dataB] = payload.split(':');
  if (v !== 'v1' || !ivB || !tagB || !dataB) throw new Error('암호문 형식 오류');
  const decipher = createDecipheriv('aes-256-gcm', env.encryptionKey, Buffer.from(ivB, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(dataB, 'base64')), decipher.final()]).toString(
    'utf8',
  );
}

export const encryptNullable = (v: string | null | undefined) => (v ? encrypt(v) : null);

export function sha256(v: string): string {
  return createHash('sha256').update(v).digest('hex');
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}
