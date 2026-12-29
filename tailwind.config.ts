import type { Config } from 'tailwindcss';

/**
 * Two surfaces. "Cloth" is the table: deep blue, white cards, yellow action.
 * "Sheet" is for studying: white paper, navy ink. Nothing else competes.
 */
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      /** A phone on its side: put the buttons beside the table, not under it. */
      screens: { short: { raw: '(max-height: 500px) and (orientation: landscape)' } },
      colors: {
        cloth: { DEFAULT: '#173F86', deep: '#0F2C62', light: '#2356AE', mist: '#C3D3F1' },
        sheet: '#F1F4F9',
        paper: '#FFFFFF',
        ink: { DEFAULT: '#101B30', soft: '#46536B', faint: '#64718A' },
        rule: '#D7DEEA',
        chip: { DEFAULT: '#FFC72E', press: '#F0B40F' },
        back: '#B3162D',
        move: { raise: '#1F55C4', call: '#E09A00', fold: '#E4E9F2' },
        verdict: {
          best: '#0A7650',
          good: '#2C7A66',
          inaccurate: '#8A5F00',
          mistake: '#B5470A',
          blunder: '#B3162D',
        },
      },
      fontFamily: {
        sans: ['var(--font-text)', 'system-ui', 'sans-serif'],
        sign: ['var(--font-sign)', 'var(--font-text)', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(6, 16, 40, 0.35), 0 4px 10px rgba(6, 16, 40, 0.18)',
        lift: '0 10px 40px rgba(6, 16, 40, 0.28)',
      },
      keyframes: {
        deal: {
          from: { opacity: '0', transform: 'translateY(-14px) rotate(-4deg)' },
          to: { opacity: '1', transform: 'none' },
        },
        rise: {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'none' },
        },
        drawer: {
          from: { transform: 'translateY(24px)', opacity: '0' },
          to: { transform: 'none', opacity: '1' },
        },
      },
      animation: {
        deal: 'deal 260ms cubic-bezier(0.2, 0.8, 0.3, 1) backwards',
        rise: 'rise 220ms ease-out backwards',
        drawer: 'drawer 220ms cubic-bezier(0.2, 0.8, 0.3, 1)',
      },
    },
  },
  plugins: [],
};

export default config;
