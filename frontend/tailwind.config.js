/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // Blaze Analytics Dark Theme
        'blaze': {
          'bg': '#121212',
          'surface': '#1E1E1E',
          'surface-light': '#2A2A2A',
          'surface-lighter': '#333333',
          'blue': '#00A3FF',
          'blue-dark': '#0080CC',
          'blue-light': '#33B5FF',
          'green': '#00FF85',
          'green-dark': '#00CC6A',
          'green-light': '#33FFA3',
          'orange': '#FF6B35',
          'purple': '#A855F7',
          'text': '#FFFFFF',
          'text-secondary': '#B3B3B3',
          'text-muted': '#666666',
          'border': '#333333',
        },
        // Keep pitch colors for field visualization
        'pitch-green': '#2d5016',
        'pitch-light': '#4a7c23',
      },
      boxShadow: {
        'glow-blue': '0 0 20px rgba(0, 163, 255, 0.3)',
        'glow-green': '0 0 20px rgba(0, 255, 133, 0.3)',
        'glow-orange': '0 0 20px rgba(255, 107, 53, 0.3)',
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'blaze-gradient': 'linear-gradient(135deg, #00A3FF 0%, #00FF85 100%)',
      },
    },
  },
  plugins: [],
}
