import type { Prisma } from '@prisma/client';
import {
  DEFAULT_CATEGORIES,
  classifyTransaction,
  merchantRuleKey,
  type ClassifyInput,
} from '@jeollo/shared';
import { prisma } from '../db';

type Db = Prisma.TransactionClient | typeof prisma;

export async function createDefaultCategories(userId: string, db: Db = prisma) {
  await db.category.createMany({
    data: DEFAULT_CATEGORIES.map((c, i) => ({
      userId,
      name: c.name,
      kind: c.kind,
      icon: c.icon,
      color: c.color,
      sortOrder: i,
      isDefault: true,
    })),
    skipDuplicates: true,
  });
}

/** 사용자 카테고리 + 학습 규칙을 읽어 분류기를 만든다 (가져오기 등 대량 처리 시 1회만 조회) */
export async function loadClassifier(userId: string, db: Db = prisma) {
  const [cats, rules] = await Promise.all([
    db.category.findMany({ where: { userId, isArchived: false } }),
    db.categoryRule.findMany({ where: { userId }, include: { category: true } }),
  ]);
  const byKindName = new Map(cats.map((c) => [`${c.kind}:${c.name}`, c]));
  const userRules: Record<string, string> = {};
  for (const r of rules) userRules[r.keyword] = r.category.name;
  const ruleKinds = new Map(rules.map((r) => [r.keyword, r.category.kind]));

  return {
    categories: cats,
    classify(input: ClassifyInput): string | null {
      if (input.type === 'TRANSFER') return null;
      // 수입/지출 종류가 맞는 규칙만 사용
      const filtered = Object.fromEntries(
        Object.entries(userRules).filter(([k]) => ruleKinds.get(k) === input.type),
      );
      const r = classifyTransaction(input, filtered);
      return byKindName.get(`${input.type}:${r.categoryName}`)?.id ?? null;
    },
    findByName(kind: 'INCOME' | 'EXPENSE', name: string) {
      return byKindName.get(`${kind}:${name}`) ?? null;
    },
  };
}

/** 사용자가 거래의 카테고리를 바꾸면 거래처 → 카테고리 규칙을 학습한다 */
export async function learnCategoryRule(
  userId: string,
  merchant: string | null | undefined,
  categoryId: string,
) {
  const keyword = merchantRuleKey(merchant);
  if (keyword.length < 2) return;
  await prisma.categoryRule.upsert({
    where: { userId_keyword: { userId, keyword } },
    create: { userId, keyword, categoryId },
    update: { categoryId, hitCount: { increment: 1 } },
  });
}
