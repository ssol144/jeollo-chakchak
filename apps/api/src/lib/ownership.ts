import { prisma } from '../db';
import { badRequest } from './errors';

/** 요청에 포함된 카테고리/계좌 ID 가 요청한 사용자 소유인지 검증 (다른 사용자 데이터 연결 차단) */
export async function assertOwnedRefs(
  userId: string,
  refs: { categoryId?: string | null; accountId?: string | null },
) {
  if (refs.categoryId) {
    const c = await prisma.category.findFirst({
      where: { id: refs.categoryId, userId },
      select: { id: true },
    });
    if (!c) throw badRequest('존재하지 않는 카테고리입니다.');
  }
  if (refs.accountId) {
    const a = await prisma.account.findFirst({
      where: { id: refs.accountId, userId },
      select: { id: true },
    });
    if (!a) throw badRequest('존재하지 않는 계좌/결제수단입니다.');
  }
}
