export type CategoryKindValue = 'INCOME' | 'EXPENSE';

export interface DefaultCategory {
  name: string;
  kind: CategoryKindValue;
  icon: string;
  color: string;
}

/** 기본 카테고리 (회원가입 시 사용자별로 복사되며 이후 사용자가 추가/수정 가능) */
export const DEFAULT_INCOME_CATEGORIES: DefaultCategory[] = [
  { name: '급여', kind: 'INCOME', icon: '💼', color: '#0F766E' },
  { name: '사업소득', kind: 'INCOME', icon: '🏢', color: '#047857' },
  { name: '부업', kind: 'INCOME', icon: '🛠️', color: '#059669' },
  { name: '이자', kind: 'INCOME', icon: '🏦', color: '#10B981' },
  { name: '배당', kind: 'INCOME', icon: '📈', color: '#34D399' },
  { name: '용돈', kind: 'INCOME', icon: '🎁', color: '#6EE7B7' },
  { name: '기타수입', kind: 'INCOME', icon: '➕', color: '#A7F3D0' },
];

export const DEFAULT_EXPENSE_CATEGORIES: DefaultCategory[] = [
  { name: '식비', kind: 'EXPENSE', icon: '🍚', color: '#F59E0B' },
  { name: '카페', kind: 'EXPENSE', icon: '☕', color: '#B45309' },
  { name: '교통', kind: 'EXPENSE', icon: '🚇', color: '#2563EB' },
  { name: '주거', kind: 'EXPENSE', icon: '🏠', color: '#7C3AED' },
  { name: '통신', kind: 'EXPENSE', icon: '📱', color: '#0891B2' },
  { name: '쇼핑', kind: 'EXPENSE', icon: '🛍️', color: '#DB2777' },
  { name: '의료', kind: 'EXPENSE', icon: '🏥', color: '#DC2626' },
  { name: '교육', kind: 'EXPENSE', icon: '📚', color: '#4F46E5' },
  { name: '문화생활', kind: 'EXPENSE', icon: '🎬', color: '#9333EA' },
  { name: '여행', kind: 'EXPENSE', icon: '✈️', color: '#0EA5E9' },
  { name: '보험', kind: 'EXPENSE', icon: '🛡️', color: '#475569' },
  { name: '금융', kind: 'EXPENSE', icon: '💳', color: '#64748B' },
  { name: '경조사', kind: 'EXPENSE', icon: '💐', color: '#E11D48' },
  { name: '구독', kind: 'EXPENSE', icon: '🔁', color: '#14B8A6' },
  { name: '기타', kind: 'EXPENSE', icon: '📦', color: '#94A3B8' },
];

export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  ...DEFAULT_INCOME_CATEGORIES,
  ...DEFAULT_EXPENSE_CATEGORIES,
];

export const FALLBACK_EXPENSE_CATEGORY = '기타';
export const FALLBACK_INCOME_CATEGORY = '기타수입';
