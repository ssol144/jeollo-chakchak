import type { NetWorthDTO } from '@jeollo/shared';
import {
  ACCOUNT_TYPE_LABEL,
  ASSET_TYPE_LABEL,
  LIABILITY_TYPE_LABEL,
  Decimal,
} from '@jeollo/shared';
import { prisma } from '../db';

/**
 * 순자산 = 총자산 - 총부채
 * - 총자산: 자산 목록 + 자산에 포함하기로 한 계좌 잔액(신용카드 제외)
 * - 총부채: 부채 목록 + 신용카드 계좌의 미결제금액
 */
export async function computeNetWorth(userId: string): Promise<NetWorthDTO> {
  const [accounts, assets, liabilities] = await Promise.all([
    prisma.account.findMany({ where: { userId, isActive: true, includeInAssets: true } }),
    prisma.asset.findMany({ where: { userId } }),
    prisma.liability.findMany({ where: { userId } }),
  ]);
  const bucket = new Map<string, { amount: Decimal; kind: 'ASSET' | 'LIABILITY' }>();
  const add = (label: string, amount: Decimal.Value, kind: 'ASSET' | 'LIABILITY') => {
    const cur = bucket.get(`${kind}:${label}`) ?? { amount: new Decimal(0), kind };
    cur.amount = cur.amount.plus(new Decimal(amount.toString()));
    bucket.set(`${kind}:${label}`, cur);
  };
  for (const a of accounts) {
    if (a.type === 'CREDIT_CARD') add('신용카드 미결제금액', a.balance.toString(), 'LIABILITY');
    else add(ACCOUNT_TYPE_LABEL[a.type], a.balance.toString(), 'ASSET');
  }
  for (const a of assets) add(ASSET_TYPE_LABEL[a.type], a.value.toString(), 'ASSET');
  for (const l of liabilities) add(LIABILITY_TYPE_LABEL[l.type], l.balance.toString(), 'LIABILITY');

  let totalAssets = new Decimal(0);
  let totalLiabilities = new Decimal(0);
  const breakdown: NetWorthDTO['breakdown'] = [];
  for (const [key, v] of bucket) {
    const label = key.split(':')[1];
    if (v.kind === 'ASSET') totalAssets = totalAssets.plus(v.amount);
    else totalLiabilities = totalLiabilities.plus(v.amount);
    breakdown.push({ label, amount: v.amount.toFixed(2), kind: v.kind });
  }
  return {
    totalAssets: totalAssets.toFixed(2),
    totalLiabilities: totalLiabilities.toFixed(2),
    netWorth: totalAssets.minus(totalLiabilities).toFixed(2),
    breakdown: breakdown.sort((a, b) => Number(b.amount) - Number(a.amount)),
  };
}
