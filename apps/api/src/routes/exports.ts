import { Router } from 'express';
import ExcelJS from 'exceljs';
import Papa from 'papaparse';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import {
  EXCLUDED_REASON_LABEL,
  SOURCE_LABEL,
  TYPE_LABEL,
  formatKstDateTime,
  dayKey,
} from '@jeollo/shared';
import { prisma } from '../db';
import { badRequest } from '../lib/errors';

export const exportsRouter = Router();

/** 거래내역 내보내기 - 기간별·카테고리별·계좌별 (XLSX / CSV) */
exportsRouter.get('/transactions', async (req, res) => {
  const q = z
    .object({
      format: z.enum(['xlsx', 'csv']).default('xlsx'),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
      categoryId: z.string().optional(),
      accountId: z.string().optional(),
      type: z.enum(['INCOME', 'EXPENSE', 'TRANSFER']).optional(),
    })
    .parse(req.query);
  const where: Prisma.TransactionWhereInput = {
    userId: req.userId,
    deletedAt: null,
    ...(q.from || q.to
      ? { occurredAt: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lt: q.to } : {}) } }
      : {}),
    ...(q.categoryId ? { categoryId: q.categoryId } : {}),
    ...(q.accountId ? { accountId: q.accountId } : {}),
    ...(q.type ? { type: q.type } : {}),
  };
  const count = await prisma.transaction.count({ where });
  if (count > 50000)
    throw badRequest('한 번에 50,000건까지 내보낼 수 있습니다. 기간을 나눠 주세요.');
  const rows = await prisma.transaction.findMany({
    where,
    include: { category: true, account: true },
    orderBy: { occurredAt: 'asc' },
  });
  const header = [
    '거래일시',
    '구분',
    '카테고리',
    '거래처',
    '금액',
    '결제수단',
    '금융기관',
    '계좌/결제수단',
    '메모',
    '출처',
    '상태',
    '통계 제외 사유',
  ];
  const data = rows.map((t) => [
    formatKstDateTime(t.occurredAt),
    TYPE_LABEL[t.type],
    t.category?.name ?? '',
    t.merchant ?? '',
    Number(t.amount),
    t.paymentMethod ?? '',
    t.institution ?? '',
    t.account?.name ?? '',
    (t.memo ?? '').replace(/\[(card|acct):[^\]]+\]/g, '').trim(),
    SOURCE_LABEL[t.source],
    t.status === 'CANCELLED' ? '취소' : '정상',
    t.excludedReason ? (EXCLUDED_REASON_LABEL[t.excludedReason] ?? t.excludedReason) : '',
  ]);
  const base = `jeollo-transactions-${dayKey(new Date())}`;
  if (q.format === 'csv') {
    // 엑셀에서 한글이 깨지지 않도록 UTF-8 BOM 추가. 수식 주입(CSV injection) 방지를 위해 =,+,-,@ 로 시작하는 텍스트는 ' 접두
    const safe = data.map((r) =>
      r.map((c) => (typeof c === 'string' && /^[=+\-@]/.test(c) ? `'${c}` : c)),
    );
    const csv = '\uFEFF' + Papa.unparse([header, ...safe]);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${base}.csv"`);
    return res.send(csv);
  }
  const wb = new ExcelJS.Workbook();
  wb.creator = '절로착착';
  const ws = wb.addWorksheet('거래내역');
  ws.addRow(header);
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B6E53' } };
  for (const r of data)
    ws.addRow(r.map((c) => (typeof c === 'string' && /^[=+\-@]/.test(c) ? `'${c}` : c)));
  ws.getColumn(5).numFmt = '#,##0';
  [18, 6, 10, 24, 12, 10, 12, 14, 24, 8, 6, 18].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  // 요약 시트
  const sum = wb.addWorksheet('요약');
  const inc = rows
    .filter((t) => t.type === 'INCOME' && t.status === 'ACTIVE' && !t.excludedReason)
    .reduce((s, t) => s + Number(t.amount), 0);
  const exp = rows
    .filter((t) => t.type === 'EXPENSE' && t.status === 'ACTIVE' && !t.excludedReason)
    .reduce((s, t) => s + Number(t.amount), 0);
  sum.addRows([
    ['항목', '금액'],
    ['총수입', inc],
    ['총지출', exp],
    ['차액(저축)', inc - exp],
    ['거래 건수', rows.length],
  ]);
  sum.getColumn(2).numFmt = '#,##0';
  sum.getColumn(1).width = 14;
  sum.getColumn(2).width = 16;
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  res.setHeader('Content-Disposition', `attachment; filename="${base}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});
