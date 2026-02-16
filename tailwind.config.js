/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        neon: {
          bg: '#030712',
          cyan: '#22d3ee',
          blue: '#3b82f6',
        },
      },
      keyframes: {
        gridShift: {
          '0%': { transform: 'translate3d(0, 0, 0)' },
          '100%': { transform: 'translate3d(70px, 70px, 0)' },
        },
        meshFloat: {
          '0%, 100%': { transform: 'translate3d(0, 0, 0) scale(1)' },
          '50%': { transform: 'translate3d(30px, -25px, 0) scale(1.06)' },
        },
        edgePulse: {
          '0%': { strokeDashoffset: '0' },
          '100%': { strokeDashoffset: '-80' },
        },
        panelFloat: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        glow: {
          '0%, 100%': { boxShadow: '0 0 12px rgba(56, 189, 248, 0.35)' },
          '50%': { boxShadow: '0 0 22px rgba(56, 189, 248, 0.6)' },
        },
      },
      animation: {
        gridShift: 'gridShift 14s linear infinite',
        meshFloat: 'meshFloat 12s ease-in-out infinite',
        edgePulse: 'edgePulse 2s linear infinite',
        panelFloat: 'panelFloat 7s ease-in-out infinite',
        glow: 'glow 2.8s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
