/**
 * 날짜 유틸 - 한국 표준시(KST, UTC+9, 서머타임 없음) 기준으로 월/일 경계를 계산한다.
 * DB 에는 UTC 로 저장하고, 화면/집계는 KST 기준으로 처리한다.
 */
export const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

export interface KstParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number; // 0=일
}

export function toKstParts(d: Date): KstParts {
  const k = new Date(d.getTime() + KST_OFFSET_MS);
  return {
    year: k.getUTCFullYear(),
    month: k.getUTCMonth() + 1,
    day: k.getUTCDate(),
    hour: k.getUTCHours(),
    minute: k.getUTCMinutes(),
    second: k.getUTCSeconds(),
    weekday: k.getUTCDay(),
  };
}

/** KST 기준 연월일시 → UTC Date */
export function kstDate(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
): Date {
  return new Date(Date.UTC(year, month - 1, day, hour, minute, second) - KST_OFFSET_MS);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "2026-11" */
export function monthKey(d: Date): string {
  const p = toKstParts(d);
  return `${p.year}-${pad(p.month)}`;
}

/** "2026-11-24" */
export function dayKey(d: Date): string {
  const p = toKstParts(d);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function isValidMonthKey(m: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
}

/** 월 범위 [start, end) UTC */
export function monthRange(month: string): { start: Date; end: Date } {
  const [y, m] = month.split('-').map(Number);
  const start = kstDate(y, m, 1);
  const end = m === 12 ? kstDate(y + 1, 1, 1) : kstDate(y, m + 1, 1);
  return { start, end };
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const idx = y * 12 + (m - 1) + delta;
  return `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}`;
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** 주 시작(월요일) 키 "2026-11-23" */
export function weekKey(d: Date): string {
  const p = toKstParts(d);
  const offset = (p.weekday + 6) % 7; // 월=0
  const monday = kstDate(p.year, p.month, p.day - offset);
  return dayKey(monday);
}

export function formatKstDateTime(d: Date | string): string {
  const p = toKstParts(typeof d === 'string' ? new Date(d) : d);
  return `${p.year}.${pad(p.month)}.${pad(p.day)} ${pad(p.hour)}:${pad(p.minute)}`;
}

export function formatKstDate(d: Date | string): string {
  const p = toKstParts(typeof d === 'string' ? new Date(d) : d);
  return `${p.year}.${pad(p.month)}.${pad(p.day)}`;
}

const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);

/**
 * 엑셀/CSV 의 다양한 날짜 표현을 KST 기준 Date 로 변환한다.
 * 반환: { date, hasTime } 또는 null
 * 지원: Date 객체, 엑셀 일련번호, 2026-11-24, 2026.11.24, 2026/11/24, 20261124,
 *       2026년 11월 24일, 26.11.24, 시간(12:30, 12:30:45) 포함 형태
 */
export function parseFlexibleDate(
  input: unknown,
  timeInput?: unknown,
): { date: Date; hasTime: boolean } | null {
  let base: { y: number; m: number; d: number; hh?: number; mm?: number; ss?: number } | null =
    null;

  if (input instanceof Date && !Number.isNaN(input.getTime())) {
    // exceljs 는 셀의 날짜를 "UTC 기준 표기값" 으로 돌려준다 → 표기값을 KST 로 해석
    base = {
      y: input.getUTCFullYear(),
      m: input.getUTCMonth() + 1,
      d: input.getUTCDate(),
      hh: input.getUTCHours(),
      mm: input.getUTCMinutes(),
      ss: input.getUTCSeconds(),
    };
    if (base.hh === 0 && base.mm === 0 && base.ss === 0) {
      base.hh = undefined;
      base.mm = undefined;
      base.ss = undefined;
    }
  } else if (typeof input === 'number' && input > 20000 && input < 80000) {
    const ms = EXCEL_EPOCH_MS + Math.round(input * 86400000);
    const dt = new Date(ms);
    base = {
      y: dt.getUTCFullYear(),
      m: dt.getUTCMonth() + 1,
      d: dt.getUTCDate(),
    };
    if (input % 1 !== 0) {
      base.hh = dt.getUTCHours();
      base.mm = dt.getUTCMinutes();
      base.ss = dt.getUTCSeconds();
    }
  } else if (input !== null && input !== undefined) {
    const s = String(input).trim();
    let m: RegExpMatchArray | null;
    if ((m = s.match(/^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?(.*)$/))) {
      base = { y: +m[1], m: +m[2], d: +m[3] };
      const t = parseTime(m[4]);
      if (t) Object.assign(base, t);
    } else if ((m = s.match(/^(\d{4})(\d{2})(\d{2})(?:\s*(\d{2}):?(\d{2})(?::?(\d{2}))?)?$/))) {
      base = { y: +m[1], m: +m[2], d: +m[3] };
      if (m[4]) Object.assign(base, { hh: +m[4], mm: +m[5], ss: m[6] ? +m[6] : 0 });
    } else if ((m = s.match(/^(\d{2})[-./](\d{1,2})[-./](\d{1,2})(.*)$/))) {
      base = { y: 2000 + +m[1], m: +m[2], d: +m[3] };
      const t = parseTime(m[4]);
      if (t) Object.assign(base, t);
    } else if (/^\d+(\.\d+)?$/.test(s)) {
      return parseFlexibleDate(Number(s), timeInput);
    }
  }
  if (!base) return null;
  if (timeInput !== undefined && timeInput !== null && timeInput !== '') {
    const t =
      timeInput instanceof Date
        ? {
            hh: timeInput.getUTCHours(),
            mm: timeInput.getUTCMinutes(),
            ss: timeInput.getUTCSeconds(),
          }
        : typeof timeInput === 'number' && timeInput < 1
          ? (() => {
              const secs = Math.round(timeInput * 86400);
              return {
                hh: Math.floor(secs / 3600),
                mm: Math.floor((secs % 3600) / 60),
                ss: secs % 60,
              };
            })()
          : parseTime(String(timeInput));
    if (t) Object.assign(base, t);
  }
  const { y, m, d } = base;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1970 || y > 2100) return null;
  const hasTime = base.hh !== undefined;
  const date = kstDate(y, m, d, base.hh ?? 0, base.mm ?? 0, base.ss ?? 0);
  // 2월 30일 같은 잘못된 날짜 방지
  if (toKstParts(date).day !== d) return null;
  return { date, hasTime };
}

function parseTime(s: string | undefined): { hh: number; mm: number; ss: number } | null {
  if (!s) return null;
  const m = s.trim().match(/^(?:T|\s)*(오전|오후)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  let hh = +m[2];
  if (m[1] === '오후' && hh < 12) hh += 12;
  if (m[1] === '오전' && hh === 12) hh = 0;
  if (hh > 23 || +m[3] > 59) return null;
  return { hh, mm: +m[3], ss: m[4] ? +m[4] : 0 };
}
