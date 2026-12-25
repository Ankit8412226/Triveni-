import type { Config } from 'tailwindcss';
import { COLORS } from '@apna-mart/shared-utils';

export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: { primary: COLORS.primary, dark: COLORS.dark, light: COLORS.light, accent: COLORS.accent, canvas: COLORS.background, ink: COLORS.text, muted: COLORS.muted, danger: COLORS.error, line: COLORS.border },
      fontFamily: { sans: ['Poppins', 'Noto Sans Devanagari', 'system-ui', 'sans-serif'] },
      boxShadow: { card: '0 1px 2px rgb(20 83 45 / .05), 0 4px 16px rgb(20 83 45 / .04)' },
      keyframes: { rise: { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } } },
      animation: { rise: 'rise .18s ease-out' },
    },
  },
} satisfies Config;
