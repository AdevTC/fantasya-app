/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Barlow', 'Inter', 'system-ui', 'sans-serif'],
        display: ['"Barlow Condensed"', 'Barlow', 'system-ui', 'sans-serif'],
      },
      colors: {
        // Neutros semánticos: cambian solos entre modo claro y oscuro.
        canvas: token('canvas'),
        surface: {
          DEFAULT: token('surface'),
          2: token('surface-2'),
          3: token('surface-3'),
        },
        line: token('line'),
        fg: token('fg'),
        muted: token('muted'),
        subtle: token('subtle'),
        // Marca y estados.
        brand: {
          DEFAULT: token('brand'),
          fg: token('brand-fg'),
          text: token('brand-text'),
          soft: token('brand-soft'),
          50: '#FFF1F2',
          100: '#FFE0E3',
          200: '#FFC2C8',
          300: '#FF94A0',
          400: '#FF6E7D',
          500: '#E23A4E',
          600: '#D22B40',
          700: '#B01F33',
          800: '#8E1A2C',
          900: '#6E1626',
        },
        cyan: { DEFAULT: token('cyan') },
        gold: token('gold'),
        up: token('up'),
        down: token('down'),
        pos: {
          por: token('pos-por'),
          def: token('pos-def'),
          med: token('pos-med'),
          del: token('pos-del'),
        },
        // Colores heredados que siguen usándose en algunas pantallas.
        'deep-blue': '#1E40AF',
        'vibrant-purple': '#7C3AED',
        'energetic-orange': '#F59E0B',
        'podium-gold': '#FFFBEB',
        'podium-silver': '#F9FAFB',
        'podium-bronze': '#FFF7ED',
      },
      borderColor: {
        DEFAULT: token('line'),
      },
      divideColor: {
        DEFAULT: token('line'),
      },
      animation: {
        floating: 'floating 4s ease-in-out infinite',
        'pulse-glow': 'pulseGlow 2s infinite ease-in-out',
        'fade-in': 'fadeIn 1s ease-out forwards',
      },
      keyframes: {
        floating: {
          '0%, 100%': { transform: 'translateY(0px) rotate(0deg)' },
          '50%': { transform: 'translateY(-15px) rotate(2deg)' },
        },
        pulseGlow: {
          '0%, 100%': { boxShadow: '0 0 20px rgba(226, 58, 78, 0.35)' },
          '50%': { boxShadow: '0 0 40px rgba(226, 58, 78, 0.7), 0 0 60px rgba(226, 58, 78, 0.35)' },
        },
        fadeIn: {
          from: { opacity: '0', transform: 'translateY(40px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        }
      }
    },
  },
  plugins: [],
}
