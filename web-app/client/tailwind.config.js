/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#FAF8F5',
        surface: '#FFFFFF',
        obsidian: '#141619',
        'slate-steel': '#1E2229',
        brass: '#C59B27',
        'brass-hover': '#A67F1A',
        oxblood: '#8B2635',
        navy: '#1D3557',
        emerald: '#1B6B4A',
        amber: '#B45309',
        ink: '#141619',
        muted: '#525866',
      },
      fontFamily: {
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
    },
  },
  plugins: [],
};
