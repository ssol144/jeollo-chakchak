import { config as loadDotenv } from 'dotenv';
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadServerEnv } from '@jeollo/config';

// 모노레포 루트의 .env 를 읽는다 (apps/api 에서 실행해도, 루트에서 실행해도 동작)
const here = dirname(fileURLToPath(import.meta.url));
for (const p of [
  resolve(process.cwd(), '.env'),
  resolve(here, '../../../.env'),
  resolve(here, '../../.env'),
]) {
  if (existsSync(p)) {
    loadDotenv({ path: p, quiet: true } as any);
    break;
  }
}

export const env = loadServerEnv();
