import type { Config } from 'tailwindcss';
import { colors, fontFamily } from '../../packages/ui/src/index';

export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: colors.brand,
        mint: colors.mint,
        sun: colors.sun,
        ink: colors.gray,
        income: colors.income,
        expense: colors.expense,
        danger: colors.danger,
      },
      fontFamily: { sans: [fontFamily.web] },
      borderRadius: { xl: '14px', '2xl': '20px' },
      boxShadow: { card: '0 1px 2px rgba(25,31,40,0.04), 0 4px 16px rgba(25,31,40,0.04)' },
    },
  },
  plugins: [],
} satisfies Config;
