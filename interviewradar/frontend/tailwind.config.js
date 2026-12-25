/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['DM Sans', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
        display: ['Syne', 'sans-serif'],
      },
      colors: {
        radar: {
          bg: '#06090f',
          surface: '#0c1220',
          card: '#101827',
          border: 'rgba(59,130,246,0.14)',
          primary: '#3b82f6',
          accent: '#f59e0b',
          green: '#10b981',
          purple: '#8b5cf6',
          red: '#ef4444',
          muted: '#64748b',
          dim: '#94a3b8',
        },
      },
      animation: {
        'sweep': 'sweep 6s linear infinite',
        'pulse-slow': 'pulse 4s ease-in-out infinite',
        'fade-in': 'fadeIn 0.45s ease both',
      },
      keyframes: {
        sweep: { from: { transform: 'rotate(0deg)' }, to: { transform: 'rotate(360deg)' } },
        fadeIn: { from: { opacity: 0, transform: 'translateY(12px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
      },
    },
  },
  plugins: [],
};
