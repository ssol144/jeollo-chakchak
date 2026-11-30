import { FALLBACK_EXPENSE_CATEGORY, FALLBACK_INCOME_CATEGORY } from './categories';

/** 기본 키워드 규칙: [카테고리명, 키워드들] - 위에서부터 먼저 매칭 */
export const EXPENSE_RULES: Array<[string, string[]]> = [
  [
    '구독',
    [
      '넷플릭스',
      'netflix',
      '유튜브프리미엄',
      'youtube',
      '멜론',
      '스포티파이',
      'spotify',
      '왓챠',
      '티빙',
      '웨이브',
      '쿠팡와우',
      '디즈니플러스',
      'disney',
      'chatgpt',
      'openai',
      'apple.com',
      '애플',
      'google',
      '구글플레이',
      '밀리의서재',
      '리디',
    ],
  ],
  [
    '카페',
    [
      '스타벅스',
      'starbucks',
      '이디야',
      '투썸',
      '메가커피',
      '메가mgc',
      '컴포즈',
      '빽다방',
      '할리스',
      '폴바셋',
      '커피',
      '카페',
      'cafe',
      '블루보틀',
      '파스쿠찌',
      '공차',
      '베이커리',
      '파리바게뜨',
      '뚜레쥬르',
    ],
  ],
  [
    '식비',
    [
      '배달의민족',
      '배민',
      '요기요',
      '쿠팡이츠',
      '맥도날드',
      '버거킹',
      '롯데리아',
      'kfc',
      '맘스터치',
      '김밥',
      '식당',
      '치킨',
      '피자',
      '분식',
      '한식',
      '중식',
      '일식',
      '편의점',
      'gs25',
      'cu',
      '세븐일레븐',
      '이마트24',
      '마트',
      '이마트',
      '홈플러스',
      '롯데마트',
      '노브랜드',
      '농협하나로',
      '푸드',
      '반찬',
      '도시락',
      '마켓컬리',
      '컬리',
    ],
  ],
  [
    '교통',
    [
      '카카오t',
      '카카오택시',
      '택시',
      '지하철',
      '버스',
      '티머니',
      '코레일',
      'ktx',
      'srt',
      '주유',
      's-oil',
      'sk에너지',
      'gs칼텍스',
      '현대오일뱅크',
      '주차',
      '하이패스',
      '고속도로',
      '쏘카',
      '그린카',
      '따릉이',
      '킥보드',
    ],
  ],
  [
    '주거',
    ['관리비', '월세', '전기요금', '한국전력', '가스', '도시가스', '수도', '아파트', '부동산'],
  ],
  [
    '통신',
    [
      'skt',
      'sk텔레콤',
      'kt',
      'lgu+',
      'lg유플러스',
      '유플러스',
      '알뜰폰',
      '통신',
      '인터넷요금',
      '휴대폰',
    ],
  ],
  [
    '의료',
    [
      '병원',
      '의원',
      '약국',
      '치과',
      '한의원',
      '안과',
      '피부과',
      '정형외과',
      '내과',
      '소아과',
      '건강검진',
    ],
  ],
  [
    '교육',
    [
      '학원',
      '교육',
      '인강',
      '클래스101',
      '인프런',
      '패스트캠퍼스',
      '서점',
      '교보문고',
      '영풍문고',
      '알라딘',
      'yes24',
      '예스24',
      '등록금',
      '학교',
    ],
  ],
  [
    '문화생활',
    [
      'cgv',
      '메가박스',
      '롯데시네마',
      '영화',
      '공연',
      '티켓',
      '인터파크',
      '멜론티켓',
      '전시',
      '노래방',
      'pc방',
      '볼링',
      '헬스',
      '필라테스',
      '요가',
      '골프',
    ],
  ],
  [
    '여행',
    [
      '대한항공',
      '아시아나',
      '제주항공',
      '진에어',
      '티웨이',
      '항공',
      '호텔',
      '모텔',
      '리조트',
      '펜션',
      '야놀자',
      '여기어때',
      '에어비앤비',
      'airbnb',
      'agoda',
      '아고다',
      '부킹닷컴',
      '트립닷컴',
      '면세점',
    ],
  ],
  [
    '보험',
    [
      '보험',
      '생명',
      '화재',
      '손해보험',
      '라이나',
      '메리츠',
      'db손해',
      '현대해상',
      '삼성화재',
      'kb손해',
    ],
  ],
  ['금융', ['대출이자', '이자납부', '수수료', '연회비', '원리금', '상환', '캐피탈']],
  ['경조사', ['축의금', '부의금', '조의금', '경조사', '화환', '꽃배달']],
  [
    '쇼핑',
    [
      '쿠팡',
      '11번가',
      'g마켓',
      '지마켓',
      '옥션',
      '위메프',
      '티몬',
      '무신사',
      '지그재그',
      '에이블리',
      '29cm',
      '올리브영',
      '다이소',
      '네이버페이',
      '스마트스토어',
      '알리익스프레스',
      'aliexpress',
      '테무',
      'temu',
      '백화점',
      '아울렛',
      '유니클로',
      '자라',
      'h&m',
      '이케아',
      '하이마트',
      '전자랜드',
    ],
  ],
];

export const INCOME_RULES: Array<[string, string[]]> = [
  ['급여', ['급여', '월급', '상여', '성과급', '봉급', 'salary', 'payroll']],
  ['이자', ['이자', '결산', '예금이자', 'interest']],
  ['배당', ['배당', 'dividend']],
  ['사업소득', ['매출', '정산', '사업', '스마트스토어정산', '쿠팡정산']],
  ['부업', ['부업', '알바', '프리랜서', '원고료', '강의료', '크몽', '숨고']],
  ['용돈', ['용돈']],
];

export function normalizeMerchant(s: string | null | undefined): string {
  return (s ?? '')
    .toLowerCase()
    .replace(/\(주\)|㈜|주식회사/g, '')
    .replace(/[\s_\-.,·()[\]]/g, '')
    .trim();
}

/** 사용자 학습 규칙 키: 거래처명을 정규화한 뒤 지점명 등 뒤쪽 숫자 제거 */
export function merchantRuleKey(merchant: string | null | undefined): string {
  return normalizeMerchant(merchant).replace(/\d+$/, '').slice(0, 40);
}

export interface ClassifyInput {
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  merchant?: string | null;
  memo?: string | null;
}

export interface ClassifyResult {
  categoryName: string;
  matchedKeyword: string | null;
  /** 'user' 사용자 학습 규칙, 'rule' 기본 규칙, 'fallback' 미분류 */
  by: 'user' | 'rule' | 'fallback';
}

/**
 * 거래처/메모 기반 자동 분류.
 * userRules: { 정규화키워드: 카테고리명 } - 사용자가 수정한 이력에서 학습된 규칙이 기본 규칙보다 우선
 */
export function classifyTransaction(
  input: ClassifyInput,
  userRules: Record<string, string> = {},
): ClassifyResult {
  const text = normalizeMerchant(`${input.merchant ?? ''} ${input.memo ?? ''}`);
  const key = merchantRuleKey(input.merchant);
  if (key && userRules[key])
    return { categoryName: userRules[key], matchedKeyword: key, by: 'user' };
  for (const [k, cat] of Object.entries(userRules)) {
    if (k.length >= 2 && text.includes(k))
      return { categoryName: cat, matchedKeyword: k, by: 'user' };
  }
  const rules = input.type === 'INCOME' ? INCOME_RULES : EXPENSE_RULES;
  for (const [cat, keywords] of rules) {
    for (const kw of keywords) {
      const nk = normalizeMerchant(kw);
      // 짧은 영문 키워드(cu, kt 등)는 단어 전체 일치만 허용해 오분류 방지
      if (nk.length <= 3 && /^[a-z0-9+]+$/.test(nk)) {
        const words = `${input.merchant ?? ''} ${input.memo ?? ''}`
          .toLowerCase()
          .split(/[^a-z0-9+가-힣]+/);
        if (words.includes(nk)) return { categoryName: cat, matchedKeyword: kw, by: 'rule' };
        continue;
      }
      if (text.includes(nk)) return { categoryName: cat, matchedKeyword: kw, by: 'rule' };
    }
  }
  return {
    categoryName: input.type === 'INCOME' ? FALLBACK_INCOME_CATEGORY : FALLBACK_EXPENSE_CATEGORY,
    matchedKeyword: null,
    by: 'fallback',
  };
}
