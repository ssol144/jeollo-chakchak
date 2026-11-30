import type { Account, Category, Transaction } from '@prisma/client';
import type { AccountDTO, CategoryDTO, TransactionDTO } from '@jeollo/shared';

export const money = (v: { toFixed(n: number): string } | null | undefined) =>
  v ? v.toFixed(2) : '0.00';

export function categoryDTO(c: Category): CategoryDTO {
  return {
    id: c.id,
    name: c.name,
    kind: c.kind,
    icon: c.icon,
    color: c.color,
    sortOrder: c.sortOrder,
    isDefault: c.isDefault,
    isArchived: c.isArchived,
  };
}

export function accountDTO(a: Account): AccountDTO {
  return {
    id: a.id,
    name: a.name,
    type: a.type,
    institution: a.institution,
    maskedNumber: a.maskedNumber,
    balance: money(a.balance),
    connectionId: a.connectionId,
    includeInAssets: a.includeInAssets,
    isActive: a.isActive,
  };
}

export type TxWithCategory = Transaction & {
  category: Pick<Category, 'id' | 'name' | 'icon' | 'color'> | null;
};

export function transactionDTO(t: TxWithCategory): TransactionDTO {
  return {
    id: t.id,
    occurredAt: t.occurredAt.toISOString(),
    amount: money(t.amount),
    type: t.type,
    status: t.status,
    categoryId: t.categoryId,
    category: t.category
      ? { id: t.category.id, name: t.category.name, icon: t.category.icon, color: t.category.color }
      : null,
    merchant: t.merchant,
    institution: t.institution,
    paymentMethod: t.paymentMethod,
    accountId: t.accountId,
    memo: t.memo,
    source: t.source,
    hasReceipt: Boolean(t.receiptPath),
    excludedReason: t.excludedReason,
    recurringId: t.recurringId,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

export const categorySelect = {
  select: { id: true, name: true, icon: true, color: true },
} as const;

/** 통계·예산 집계에 포함되는 거래 조건 */
export const countableWhere = {
  deletedAt: null,
  status: 'ACTIVE' as const,
  excludedReason: null,
  type: { in: ['INCOME', 'EXPENSE'] as Array<'INCOME' | 'EXPENSE'> },
};
