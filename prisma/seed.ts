/**
 * 개발용 데모 데이터 (Demo) - 모든 금액·거래처는 가상의 데이터입니다. 실제 금융정보가 아닙니다.
 * 실행: npm run db:seed
 * 데모 계정: demo@jeollo.dev / demo1234
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_NOTIFICATION_PREFS,
  buildDedupeKey,
  classifyTransaction,
  kstDate,
  monthKey,
  nextOccurrence,
  toKstParts,
} from '@jeollo/shared';

const prisma = new PrismaClient();
const EMAIL = 'demo@jeollo.dev';

async function main() {
  if (process.env.NODE_ENV === 'production')
    throw new Error('운영 환경에서는 데모 데이터를 넣지 않습니다.');
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  const user = await prisma.user.create({
    data: { email: EMAIL, name: '김착착', passwordHash: await bcrypt.hash('demo1234', 12) },
  });
  await prisma.category.createMany({
    data: DEFAULT_CATEGORIES.map((c, i) => ({
      userId: user.id,
      name: c.name,
      kind: c.kind,
      icon: c.icon,
      color: c.color,
      sortOrder: i,
      isDefault: true,
    })),
  });
  await prisma.userSettings.create({
    data: { userId: user.id, notificationPrefs: DEFAULT_NOTIFICATION_PREFS },
  });
  const cats = await prisma.category.findMany({ where: { userId: user.id } });
  const cat = (kind: 'INCOME' | 'EXPENSE', name: string) =>
    cats.find((c) => c.kind === kind && c.name === name)!.id;

  const [cash, bank, card] = await Promise.all([
    prisma.account.create({
      data: { userId: user.id, name: '현금', type: 'CASH', balance: 120000 },
    }),
    prisma.account.create({
      data: {
        userId: user.id,
        name: '월급통장 (데모)',
        type: 'BANK_ACCOUNT',
        institution: '데모은행',
        maskedNumber: '***-***-1234',
        balance: 4230000,
      },
    }),
    prisma.account.create({
      data: {
        userId: user.id,
        name: '생활카드 (데모)',
        type: 'CREDIT_CARD',
        institution: '데모카드',
        maskedNumber: '****5678',
        balance: 612000,
      },
    }),
  ]);

  // 가상 지출 패턴 (거래처, 최소, 최대, 결제수단)
  const daily: Array<[string, number, number]> = [
    ['스타벅스', 4500, 6900],
    ['GS25', 1500, 9000],
    ['김밥천국', 4500, 9000],
    ['배달의민족', 15000, 32000],
    ['카카오T 택시', 6000, 18000],
    ['쿠팡', 9900, 59000],
    ['올리브영', 8000, 35000],
    ['이디야커피', 3500, 5500],
  ];
  let seed = 42;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const now = new Date();
  const p = toKstParts(now);
  const rows: any[] = [];
  for (let back = 75; back >= 0; back--) {
    const d = kstDate(p.year, p.month, p.day - back);
    const dp = toKstParts(d);
    const n = Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const [m, min, max] = daily[Math.floor(rnd() * daily.length)];
      const amount = Math.round((min + rnd() * (max - min)) / 100) * 100;
      const at = kstDate(
        dp.year,
        dp.month,
        dp.day,
        9 + Math.floor(rnd() * 12),
        Math.floor(rnd() * 60),
      );
      if (at > now) continue;
      const c = classifyTransaction({ type: 'EXPENSE', merchant: m });
      rows.push({
        occurredAt: at,
        amount,
        type: 'EXPENSE',
        merchant: m,
        categoryId: cat('EXPENSE', c.categoryName),
        paymentMethod: '신용카드',
        accountId: card.id,
        source: k % 2 ? 'SMS' : 'MANUAL',
      });
    }
    if (dp.day === 25)
      rows.push({
        occurredAt: kstDate(dp.year, dp.month, 25, 9),
        amount: 3200000,
        type: 'INCOME',
        merchant: '(데모)회사 급여',
        categoryId: cat('INCOME', '급여'),
        paymentMethod: '계좌이체',
        accountId: bank.id,
        source: 'BANK_API',
      });
    if (dp.day === 5)
      rows.push({
        occurredAt: kstDate(dp.year, dp.month, 5, 10),
        amount: 550000,
        type: 'EXPENSE',
        merchant: '월세',
        categoryId: cat('EXPENSE', '주거'),
        paymentMethod: '자동이체',
        accountId: bank.id,
        source: 'BANK_API',
      });
    if (dp.day === 15)
      rows.push({
        occurredAt: kstDate(dp.year, dp.month, 15, 8),
        amount: 55000,
        type: 'EXPENSE',
        merchant: 'KT통신요금',
        categoryId: cat('EXPENSE', '통신'),
        paymentMethod: '자동이체',
        accountId: bank.id,
        source: 'BANK_API',
      });
    if (dp.day === 3)
      rows.push({
        occurredAt: kstDate(dp.year, dp.month, 3, 0, 10),
        amount: 17000,
        type: 'EXPENSE',
        merchant: '넷플릭스',
        categoryId: cat('EXPENSE', '구독'),
        paymentMethod: '신용카드',
        accountId: card.id,
        source: 'SMS',
      });
    if (dp.day === 26)
      rows.push({
        occurredAt: kstDate(dp.year, dp.month, 26, 12),
        amount: 500000,
        type: 'EXPENSE',
        merchant: '김착착',
        paymentMethod: '계좌이체',
        accountId: bank.id,
        source: 'BANK_API',
        excludedReason: 'SELF_TRANSFER_LIKELY',
      });
  }
  await prisma.transaction.createMany({
    data: rows.map((r) => ({
      userId: user.id,
      ...r,
      memo: r.source === 'MANUAL' ? null : '데모 데이터',
      dedupeKey: buildDedupeKey({
        type: r.type,
        amount: r.amount,
        occurredAt: r.occurredAt,
        institution: r.merchant,
      }),
    })),
  });

  const month = monthKey(now);
  await prisma.budget.createMany({
    data: [
      { userId: user.id, month, categoryId: null, amount: 1500000 },
      { userId: user.id, month, categoryId: cat('EXPENSE', '식비'), amount: 300000 },
      { userId: user.id, month, categoryId: cat('EXPENSE', '카페'), amount: 60000 },
      { userId: user.id, month, categoryId: cat('EXPENSE', '쇼핑'), amount: 150000 },
    ],
  });
  await prisma.asset.createMany({
    data: [
      { userId: user.id, name: '청약통장 (데모)', type: 'SAVINGS', value: 4800000 },
      { userId: user.id, name: 'ETF 계좌 (데모)', type: 'INVESTMENT', value: 7350000 },
    ],
  });
  await prisma.liability.create({
    data: {
      userId: user.id,
      name: '학자금대출 (데모)',
      type: 'LOAN',
      balance: 6200000,
      interestRate: 1.7,
      dueDay: 20,
    },
  });
  for (const r of [
    { name: '넷플릭스', amount: 17000, day: 3, cat: '구독', sub: true },
    { name: '월세', amount: 550000, day: 5, cat: '주거', sub: false },
    { name: 'KT통신요금', amount: 55000, day: 15, cat: '통신', sub: false },
  ]) {
    await prisma.recurringTransaction.create({
      data: {
        userId: user.id,
        name: r.name,
        merchant: r.name,
        amount: r.amount,
        type: 'EXPENSE',
        categoryId: cat('EXPENSE', r.cat),
        frequency: 'MONTHLY',
        dayOfPeriod: r.day,
        nextDate: nextOccurrence('MONTHLY', r.day, now, { inclusive: false }),
        isSubscription: r.sub,
        autoCreate: false,
      },
    });
  }
  void cash;
  console.log(
    `✔ 데모 데이터 생성 완료: 거래 ${rows.length}건\n  로그인: ${EMAIL} / demo1234  (모든 데이터는 가상입니다)`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
