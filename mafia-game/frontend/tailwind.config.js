/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'gray-950': '#0a0a0f',
        'mafia-red': '#C51C3D',
        'night-wine': '#1E0A0E',
      },
      fontFamily: {
        'serif': ['"Playfair Display"', 'serif'],
        'sans': ['Inter', 'sans-serif'],
      },
      boxShadow: {
        'glow-red': '0 0 15px rgba(197, 28, 61, 0.4)',
        'glow-blue': '0 0 15px rgba(59, 130, 246, 0.4)',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(12px) scale(0.97)' },
          '100%': { opacity: '1', transform: 'translateY(0)   scale(1)' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        pulse2: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.5' },
        },
      },
      animation: {
        'fade-in': 'fadeIn  0.35s ease-out',
        'slide-up': 'slideUp 0.4s  ease-out',
        'pulse-slow': 'pulse2  2.5s  cubic-bezier(0.4,0,0.6,1) infinite',
      },
    },
  },
  plugins: [],
}
