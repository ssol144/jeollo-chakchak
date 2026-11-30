import { beforeEach, describe, expect, it } from 'vitest';
import { consentCapture, createUser, prisma, resetDb, type TestUser } from './helpers';

beforeEach(resetDb);

// 모든 문자는 테스트용 가상 데이터
const card = (text: string, receivedAt = '2026-11-24T03:31:00Z') => ({
  source: 'SMS',
  text,
  receivedAt,
});
const send = (u: TestUser, messages: object[]) =>
  u.post('/api/ingest/messages', { messages }).expect(200);
const visible = async (u: TestUser) => (await u.get('/api/transactions')).body.items as any[];

describe('문자·알림 수집', () => {
  it('수집 동의 전에는 처리하지 않음', async () => {
    const u = await createUser();
    const r = await send(u, [card('신한카드(1234)승인 홍*동 12,500원 11/24 12:30 스타벅스')]);
    expect(r.body.results[0].status).toBe('NO_CONSENT');
  });

  it('카드 승인 → 자동 분류 / 같은 거래의 알림은 중복 차단 / 비금융 문자는 무시', async () => {
    const u = await createUser();
    await consentCapture(u);
    const r = await send(u, [
      card(
        '[Web발신]\n신한카드(1234)승인 홍*동 12,500원(일시불)11/24 12:30 스타벅스강남점 누적1,234,560원',
      ),
      {
        source: 'NOTIFICATION',
        packageName: 'com.shcard.smartpay',
        title: '신한카드 승인',
        text: '홍*동 12,500원 일시불 11/24 12:30 스타벅스',
        receivedAt: '2026-11-24T03:31:05Z',
      },
      card('엄마 저녁 뭐 먹어?'),
    ]);
    expect(r.body.results.map((x: any) => x.status)).toEqual([
      'CREATED',
      'DUPLICATE',
      'UNRECOGNIZED',
    ]);
    const list = await visible(u);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      amount: '12500.00',
      source: 'SMS',
      merchant: '스타벅스강남점',
    });
    expect(list[0].category.name).toBe('카페');
  });

  it('승인 취소 문자는 원거래를 취소 상태로 변경 (통계 제외)', async () => {
    const u = await createUser();
    await consentCapture(u);
    await send(u, [card('신한카드(1234)승인 홍*동 30,000원 11/24 12:30 쿠팡')]);
    const r = await send(u, [
      card('신한카드(1234)승인취소 홍*동 30,000원 11/24 14:00 쿠팡', '2026-11-24T05:01:00Z'),
    ]);
    expect(r.body.results[0].status).toBe('CANCEL_MATCHED');
    expect((await visible(u))[0].status).toBe('CANCELLED');
    const s = await u.get('/api/stats/summary?month=2026-11').expect(200);
    expect(s.body.totals.expense).toBe('0.00');
  });

  it('문자 원문은 기본적으로 저장하지 않고, 동의 시에만 암호화 저장', async () => {
    const u = await createUser();
    await consentCapture(u);
    await send(u, [card('신한카드(1234)승인 홍*동 1,000원 11/24 12:30 GS25')]);
    expect(
      (await prisma.transaction.findFirstOrThrow({ where: { userId: u.userId } })).rawTextEnc,
    ).toBeNull();
    await u.patch('/api/settings', { storeRawMessages: true });
    await send(u, [card('신한카드(1234)승인 홍*동 2,000원 11/24 12:40 CU')]);
    const t = await prisma.transaction.findFirstOrThrow({
      where: { userId: u.userId, amount: 2000 },
    });
    expect(t.rawTextEnc).toMatch(/^v1:/);
    expect(t.rawTextEnc).not.toContain('CU');
  });

  it('문자 붙여넣기 분석(저장 안 함)', async () => {
    const u = await createUser();
    const r = await u
      .post('/api/ingest/parse', {
        text: 'KB국민카드1234승인\n홍*동님\n45,000원 일시불\n11/24 13:05\n쿠팡',
      })
      .expect(200);
    expect(r.body.parsed).toMatchObject({
      amount: '45000.00',
      merchant: '쿠팡',
      institution: 'KB국민카드',
    });
    expect(await visible(u)).toHaveLength(0);
  });
});

describe('내 계좌 간 이체 (A은행 → B은행)', () => {
  const out = card(
    '[KB]11/24 13:00\n123456**789\n홍길동\n출금\n500,000\n잔액1,000,000',
    '2026-11-24T04:00:10Z',
  );
  const inn = card(
    '[카카오뱅크] 홍*동(5678) 11/24 13:01 입금 500,000원 홍길동',
    '2026-11-24T04:01:10Z',
  );

  it('기본값(SKIP): 출금·입금 짝이 맞으면 둘 다 내역·통계에 기록되지 않음', async () => {
    const u = await createUser('홍길동');
    await consentCapture(u);
    const r = await send(u, [out, inn]);
    expect(r.body.results.map((x: any) => x.status)).toEqual([
      'RECORDED_AS_TRANSFER',
      'SELF_TRANSFER_SKIPPED',
    ]);
    expect(await visible(u)).toHaveLength(0);
    // 같은 문자가 다시 와도(알림 중복 등) 되살아나지 않음
    const again = await send(u, [out]);
    expect(again.body.results[0].status).toBe('DUPLICATE');
    expect(await visible(u)).toHaveLength(0);
  });

  it('입금이 먼저 와도 동일하게 처리', async () => {
    const u = await createUser('홍길동');
    await consentCapture(u);
    await send(u, [inn]);
    await send(u, [out]);
    expect(await visible(u)).toHaveLength(0);
  });

  it('다른 사람에게 보낸 돈은 일반 지출로 기록', async () => {
    const u = await createUser('홍길동');
    await consentCapture(u);
    await send(u, [
      card('[카카오뱅크] 홍*동(1234) 11/25 12:00 출금 30,000원 김철수', '2026-11-25T03:00:00Z'),
    ]);
    const list = await visible(u);
    expect(list).toHaveLength(1);
    expect(list[0].excludedReason).toBeNull();
  });

  it('짝이 없더라도 상대방이 본인 이름이면 삭제하지 않고 "이체(통계 제외)"로 기록', async () => {
    const u = await createUser('홍길동');
    await consentCapture(u);
    await send(u, [out]);
    const list = await visible(u);
    expect(list).toHaveLength(1);
    expect(list[0].excludedReason).toBe('SELF_TRANSFER_LIKELY');
    const s = await u.get('/api/stats/summary?month=2026-11');
    expect(s.body.totals.expense).toBe('0.00');
    // 사용자가 '통계에 포함'으로 되돌릴 수 있음
    await u.patch(`/api/transactions/${list[0].id}`, { includeInStats: true }).expect(200);
    expect((await u.get('/api/stats/summary?month=2026-11')).body.totals.expense).toBe('500000.00');
  });

  it('설정 RECORD_AS_TRANSFER: 두 거래 모두 이체로 기록(통계 제외)', async () => {
    const u = await createUser('홍길동');
    await consentCapture(u);
    await u.patch('/api/settings', { selfTransferMode: 'RECORD_AS_TRANSFER' }).expect(200);
    const r = await send(u, [out, inn]);
    expect(r.body.results.map((x: any) => x.status)).toEqual([
      'RECORDED_AS_TRANSFER',
      'RECORDED_AS_TRANSFER',
    ]);
    const list = await visible(u);
    expect(list).toHaveLength(2);
    expect(list.every((t) => t.excludedReason === 'SELF_TRANSFER')).toBe(true);
    const s = await u.get('/api/stats/summary?month=2026-11');
    expect(s.body.totals).toMatchObject({ income: '0.00', expense: '0.00' });
  });

  it('카드대금 출금은 카드 사용분과 이중 계상되지 않도록 통계 제외', async () => {
    const u = await createUser();
    await consentCapture(u);
    await send(u, [
      card('우리은행 11/25 출금 55,000원 신한카드 잔액 945,000', '2026-11-25T03:00:00Z'),
    ]);
    const list = await visible(u);
    expect(list[0].excludedReason).toBe('CARD_BILL');
  });

  it('수기 입력은 자동 판정하지 않음 (사용자 의도 존중)', async () => {
    const u = await createUser('홍길동');
    await u
      .post('/api/transactions', {
        occurredAt: '2026-11-24T04:00:00Z',
        amount: 500000,
        type: 'EXPENSE',
        merchant: '홍길동',
      })
      .expect(201);
    const list = await visible(u);
    expect(list[0].excludedReason).toBeNull();
  });
});
