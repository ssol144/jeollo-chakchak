import nodemailer from 'nodemailer';
import { env } from '../env';
import { logger } from './logger';

let transport: nodemailer.Transporter | null = null;

/** SMTP_URL 이 있으면 실제 발송, 없으면 개발용으로 콘솔에만 출력 (운영에서는 콘솔 출력도 하지 않음) */
export async function sendMail(to: string, subject: string, text: string) {
  if (env.mail.mode === 'SMTP') {
    transport ??= nodemailer.createTransport(env.mail.smtpUrl!);
    await transport.sendMail({ from: env.mail.from, to, subject, text });
    return;
  }
  if (!env.isProd && env.nodeEnv !== 'test') {
    // 개발 편의: 재설정 링크 확인용. 이메일 주소는 로그에 남기지 않는다.
    console.log(`\n[메일 - 개발 모드 콘솔 출력]\n제목: ${subject}\n${text}\n`);
  } else if (env.isProd) {
    logger.warn('SMTP_URL 미설정으로 메일을 보내지 못했습니다.');
  }
}
