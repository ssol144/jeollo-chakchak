import { beforeEach, describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import iconv from './iconv-lite-shim';
import { consentCapture, createUser, resetDb } from './helpers';

beforeEach(resetDb);

async function bankXlsx(rows: unknown[][]) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('거래내역');
  ws.addRow(['가상은행 거래내역 조회']);
  ws.addRow(['계좌번호', '123-***-456']);
  ws.addRow([]);
  ws.addRow(['거래일시', '적요', '출금액', '입금액', '잔액']);
  for (const r of rows) ws.addRow(r);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe('엑셀 가져오기', () => {
  it('업로드 → 열 자동 인식 → 미리보기 → 가져오기, 같은 파일 재업로드 시 중복 차단', async () => {
    const u = await createUser();
    const buf = await bankXlsx([
      ['2026.11.20 12:30:00', '스타벅스', '5,500', '0', '994,500'],
      ['2026.11.21 09:00:00', '급여', '0', '3,000,000', '3,994,500'],
      ['2026.11.22', '쿠팡', '30000', '', '3,964,500'],
      ['날짜아님', '잘못된행', '100', '', ''],
    ]);
    const up = await u.upload('/api/imports', buf, '가상은행_거래내역.xlsx').expect(201);
    expect(up.body.fileType).toBe('XLSX');
    expect(up.body.headers).toEqual(['거래일시', '적요', '출금액', '입금액', '잔액']);
    expect(up.body.suggestedMapping).toMatchObject({
      datetime: 0,
      description: 1,
      withdrawal: 2,
      deposit: 3,
      balance: 4,
    });

    const pv = await u
      .post(`/api/imports/${up.body.jobId}/preview`, { mapping: up.body.suggestedMapping })
      .expect(200);
    expect(pv.body.summary).toMatchObject({ ok: 3, error: 1, duplicate: 0 });
    expect(pv.body.rows.find((r: any) => r.status === 'ERROR').errors[0]).toContain('날짜');
    expect(pv.body.rows[0].categoryName).toBe('카페');

    const c = await u
      .post(`/api/imports/${up.body.jobId}/commit`, {
        mapping: up.body.suggestedMapping,
        saveMappingName: '가상은행',
      })
      .expect(200);
    expect(c.body.importedRows).toBe(3);
    const list = (await u.get('/api/transactions')).body;
    expect(list.total).toBe(3);
    expect(list.items.every((t: any) => t.source === 'EXCEL')).toBe(true);

    // 같은 양식 재업로드: 저장된 매핑 자동 적용 + 모두 중복
    const up2 = await u.upload('/api/imports', buf, 'again.xlsx').expect(201);
    expect(up2.body.savedMappingName).toBe('가상은행');
    const pv2 = await u
      .post(`/api/imports/${up2.body.jobId}/preview`, { mapping: up2.body.suggestedMapping })
      .expect(200);
    expect(pv2.body.summary.duplicate).toBe(3);
  });

  it('문자로 이미 들어온 거래는 엑셀(날짜만)과 중복으로 판단', async () => {
    const u = await createUser();
    await consentCapture(u);
    await u.post('/api/ingest/messages', {
      messages: [
        {
          source: 'SMS',
          text: '신한카드(1234)승인 홍*동 12,500원 11/20 12:30 스타벅스강남',
          receivedAt: '2026-11-20T03:31:00Z',
        },
      ],
    });
    const csv = Buffer.from(
      '\uFEFF이용일,이용가맹점,이용금액\n2026-11-20,스타벅스강남,12500\n2026-11-21,GS25,3000\n',
      'utf8',
    );
    const up = await u.upload('/api/imports', csv, 'card.csv').expect(201);
    const pv = await u
      .post(`/api/imports/${up.body.jobId}/preview`, {
        mapping: up.body.suggestedMapping,
        options: { positiveAmountAs: 'EXPENSE' },
      })
      .expect(200);
    expect(pv.body.rows.map((r: any) => r.status)).toEqual(['DUPLICATE', 'OK']);
  });

  it('EUC-KR CSV, 은행 HTML형 XLS 인식', async () => {
    const u = await createUser();
    const euc = iconv('거래일자,거래내용,출금,입금\n2026-11-20,관리비,150000,\n');
    const up = await u.upload('/api/imports', euc, 'euckr.csv').expect(201);
    expect(up.body.headers[1]).toBe('거래내용');
    const html = Buffer.from(
      '<html><body><table><tr><td>거래일자</td><td>내용</td><td>출금액</td><td>입금액</td></tr><tr><td>2026.11.20</td><td>월세</td><td>500,000</td><td></td></tr></table></body></html>',
    );
    const up2 = await u.upload('/api/imports', html, 'bank.xls').expect(201);
    expect(up2.body.fileType).toBe('XLS');
    expect(up2.body.totalRows).toBe(1);
  });

  it('업로드 실패 원인별 안내 (형식·암호화·구형 XLS·필수열)', async () => {
    const u = await createUser();
    const pdf = await u
      .upload('/api/imports', Buffer.from('%PDF-1.4'), 'statement.pdf')
      .expect(422);
    expect(pdf.body.error).toMatchObject({ code: 'FILE_FORMAT', guideId: 'excel-format' });
    const ole = Buffer.concat([
      Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
      Buffer.from('EncryptionInfo', 'utf16le'),
      Buffer.alloc(100),
    ]);
    const enc = await u.upload('/api/imports', ole, 'locked.xlsx').expect(422);
    expect(enc.body.error).toMatchObject({ code: 'FILE_ENCRYPTED', guideId: 'excel-encrypted' });
    const legacy = Buffer.concat([
      Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
      Buffer.alloc(100),
    ]);
    expect((await u.upload('/api/imports', legacy, 'old.xls').expect(422)).body.error.code).toBe(
      'LEGACY_XLS',
    );
    const up = await u.upload('/api/imports', Buffer.from('a,b\n1,2\n'), 'x.csv').expect(201);
    const pv = await u.post(`/api/imports/${up.body.jobId}/preview`, { mapping: {} }).expect(200);
    expect(pv.body.mappingErrors).toHaveLength(2);
    const st = await u.get('/api/troubleshooting/status').expect(200);
    expect(st.body.lastImportFailure.guideId).toBeTruthy();
  });
});

describe('내보내기', () => {
  it('XLSX / CSV (BOM, 수식 주입 방지), 기간·카테고리 필터', async () => {
    const u = await createUser();
    await u.post('/api/transactions', {
      occurredAt: '2026-11-10T03:00:00Z',
      amount: 9000,
      type: 'EXPENSE',
      merchant: '=HYPERLINK("x")',
    });
    await u.post('/api/transactions', {
      occurredAt: '2026-10-10T03:00:00Z',
      amount: 1000,
      type: 'EXPENSE',
      merchant: '지난달',
    });
    const x = await u
      .get(
        '/api/exports/transactions?format=xlsx&from=2026-11-01T00:00:00%2B09:00&to=2026-12-01T00:00:00%2B09:00',
      )
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(x.body);
    const ws = wb.getWorksheet('거래내역')!;
    expect(ws.rowCount).toBe(2);
    expect(String(ws.getRow(2).getCell(4).value)).toBe(`'=HYPERLINK("x")`);
    const c = await u.get('/api/exports/transactions?format=csv').expect(200);
    expect(c.text.charCodeAt(0)).toBe(0xfeff);
    expect(c.text).toContain('지난달');
  });
});
