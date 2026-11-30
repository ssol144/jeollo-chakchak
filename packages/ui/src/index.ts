/**
 * 절로착착 디자인 토큰
 * 브랜드: 돈이 "절로" 모이고 지출이 "착착" 정리되는 가계부
 * - 메인: 딥그린(신뢰·안정)  - 서브: 민트(산뜻함)  - 포인트: 따뜻한 옐로(친근함·강조)
 * 웹(Tailwind)과 모바일(React Native StyleSheet)이 같은 값을 사용한다.
 */
export const colors = {
  brand: {
    50: '#ECFDF5',
    100: '#D1FAE5',
    200: '#A7F3D0',
    300: '#6EE7B7',
    400: '#34D399',
    500: '#10B981',
    600: '#0E8F6A',
    700: '#0B6E53', // 메인 딥그린
    800: '#095842',
    900: '#073F30',
  },
  mint: {
    50: '#F0FDFA',
    100: '#CCFBF1',
    200: '#99F6E4',
    300: '#5EEAD4',
    400: '#2DD4BF', // 서브 민트
    500: '#14B8A6',
  },
  sun: {
    50: '#FFFBEB',
    100: '#FEF3C7',
    200: '#FDE68A',
    300: '#FCD34D',
    400: '#FBBF24', // 포인트 옐로
    500: '#F59E0B',
  },
  gray: {
    0: '#FFFFFF',
    50: '#F7F8FA', // 배경 연한 그레이
    100: '#F1F3F5',
    200: '#E5E8EB',
    300: '#D1D6DB',
    400: '#B0B8C1',
    500: '#8B95A1',
    600: '#6B7684',
    700: '#4E5968',
    800: '#333D4B',
    900: '#191F28',
  },
  income: '#0E8F6A',
  expense: '#E5484D',
  transfer: '#6B7684',
  warning: '#F59E0B',
  danger: '#E5484D',
} as const;

export const radius = { sm: 8, md: 12, lg: 16, xl: 20, full: 999 } as const;
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 } as const;
export const fontFamily = {
  web: '"Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif',
} as const;

export const BRAND = {
  name: '절로착착',
  slogan: '돈 관리, 이제 절로착착!',
  tagline: '돈이 절로 모이고, 지출이 착착 정리되고, 자산이 차곡차곡 쌓이는 가계부',
} as const;

/** 차트용 카테고리 색상 팔레트 (카테고리에 색이 없을 때 순서대로 사용) */
/** 차트용 범주 색상 (고정 순서, 색각이상 검증 통과: dataviz validate_palette). 6개 초과는 '기타'(회색)로 묶는다 */
export const chartPalette = ['#0E8F6A', '#2a78d6', '#eb6834', '#6250d6', '#e87ba4', '#eda100'];
export const chartOther = '#8B95A1';
