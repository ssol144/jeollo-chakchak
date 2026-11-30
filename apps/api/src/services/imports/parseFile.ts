/**
 * 업로드 파일 → 2차원 배열(행×열)
 * - XLSX : exceljs (가장 행이 많은 시트 사용, 수식은 결과값 사용)
 * - XLS  : 국내 은행의 ".xls" 다운로드는 대부분 HTML 표 형식 → HTML 표 파싱
 *          진짜 바이너리 XLS(Excel 97-2003)는 보안 취약점이 알려진 구형 파서 사용을 피하기 위해 지원하지 않고
 *          XLSX/CSV 로 다시 저장하도록 안내한다.
 * - CSV  : UTF-8(BOM 포함) 또는 EUC-KR(CP949) 자동 판별
 * - 암호화된 엑셀은 OLE 컨테이너 안의 EncryptionInfo 스트림으로 판별해 안내한다.
 */
import ExcelJS from 'exceljs';
import Papa from 'papaparse';
import { parse as parseHtml } from 'node-html-parser';
import { AppError } from '../../lib/errors';

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 5000;

export type ParsedFile = { fileType: 'XLSX' | 'XLS' | 'CSV'; rows: unknown[][] };

const fail = (code: string, message: string, guideId: string) =>
  new AppError(422, code, message, undefined, guideId);

function isOle(buf: Buffer) {
  return (
    buf.length > 8 &&
    buf.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))
  );
}

function cellValue(v: ExcelJS.CellValue): unknown {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v;
  if (typeof v === 'object') {
    if ('result' in v)
      return cellValue((v as ExcelJS.CellFormulaValue).result as ExcelJS.CellValue);
    if ('richText' in v)
      return (v as ExcelJS.CellRichTextValue).richText.map((r) => r.text).join('');
    if ('text' in v) return String((v as ExcelJS.CellHyperlinkValue).text);
    if ('error' in v) return '';
  }
  return v;
}

async function parseXlsx(buf: Buffer): Promise<unknown[][]> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf as any);
  } catch {
    throw fail(
      'FILE_FORMAT',
      '엑셀 파일을 읽을 수 없습니다. 파일이 손상되었는지 확인해 주세요.',
      'excel-format',
    );
  }
  let best: ExcelJS.Worksheet | undefined;
  wb.eachSheet((ws) => {
    if (!best || ws.actualRowCount > best.actualRowCount) best = ws;
  });
  if (!best) return [];
  const rows: unknown[][] = [];
  best.eachRow({ includeEmpty: false }, (row) => {
    const values = row.values as ExcelJS.CellValue[]; // 1-based
    const out: unknown[] = [];
    for (let i = 1; i < values.length; i++) out.push(cellValue(values[i]));
    rows.push(out);
  });
  return rows;
}

function parseHtmlTable(text: string): unknown[][] {
  const root = parseHtml(text);
  const tables = root.querySelectorAll('table');
  let best: unknown[][] = [];
  for (const t of tables) {
    const rows = t
      .querySelectorAll('tr')
      .map((tr) =>
        tr.querySelectorAll('th,td').map((c) => c.textContent.replace(/[\s\u00a0]+/g, ' ').trim()),
      );
    if (rows.length > best.length) best = rows;
  }
  return best;
}

function decodeText(buf: Buffer): string {
  let text = new TextDecoder('utf-8').decode(buf);
  if (text.includes('�')) {
    try {
      text = new TextDecoder('euc-kr').decode(buf);
    } catch {
      /* EUC-KR 미지원 런타임 */
    }
  }
  return text.replace(/^\uFEFF/, '');
}

export async function parseUploadedFile(buf: Buffer, fileName: string): Promise<ParsedFile> {
  const ext = fileName.toLowerCase().split('.').pop() ?? '';
  if (!['xlsx', 'xls', 'csv'].includes(ext)) {
    throw fail('FILE_FORMAT', 'XLSX, XLS, CSV 파일만 가져올 수 있습니다.', 'excel-format');
  }
  if (buf.length > MAX_IMPORT_BYTES)
    throw fail('FILE_TOO_LARGE', '파일이 5MB를 넘습니다.', 'excel-size');
  if (buf.length === 0) throw fail('FILE_FORMAT', '빈 파일입니다.', 'excel-format');

  let fileType: ParsedFile['fileType'];
  let rows: unknown[][];
  if (isOle(buf)) {
    // UTF-16LE "EncryptionInfo" 스트림 이름이 있으면 암호화된 OOXML
    if (buf.includes(Buffer.from('EncryptionInfo', 'utf16le'))) {
      throw fail(
        'FILE_ENCRYPTED',
        '암호가 설정된 엑셀 파일입니다. 암호를 해제한 뒤 다시 올려 주세요.',
        'excel-encrypted',
      );
    }
    throw fail(
      'LEGACY_XLS',
      '구형 Excel 97-2003(.xls) 형식은 지원하지 않습니다. 엑셀에서 "다른 이름으로 저장 → .xlsx 또는 CSV"로 저장해 주세요.',
      'excel-format',
    );
  } else if (buf.subarray(0, 2).toString('latin1') === 'PK') {
    fileType = 'XLSX';
    rows = await parseXlsx(buf);
  } else {
    const text = decodeText(buf);
    if (/<table[\s>]/i.test(text.slice(0, 200000))) {
      fileType = 'XLS';
      rows = parseHtmlTable(text);
    } else {
      if (ext !== 'csv' && [...text.slice(0, 512)].some((ch) => ch.charCodeAt(0) < 9)) {
        throw fail('FILE_FORMAT', '파일 형식을 인식할 수 없습니다.', 'excel-format');
      }
      fileType = 'CSV';
      const parsed = Papa.parse<string[]>(text, { skipEmptyLines: true });
      rows = parsed.data;
    }
  }
  rows = rows.filter((r) => r.some((c) => String(c ?? '').trim() !== ''));
  if (rows.length < 2)
    throw fail('REQUIRED_MISSING', '가져올 거래 데이터가 없습니다.', 'excel-required');
  if (rows.length > MAX_IMPORT_ROWS + 30) {
    throw fail(
      'FILE_TOO_LARGE',
      `한 번에 ${MAX_IMPORT_ROWS.toLocaleString()}행까지 가져올 수 있습니다.`,
      'excel-size',
    );
  }
  return { fileType, rows };
}
