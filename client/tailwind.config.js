/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        accent: Object.fromEntries(
          [50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map(shade => [
            shade, `rgb(var(--accent-${shade}) / <alpha-value>)`
          ])
        ),
        cricket: {
          dark: '#0b0f19',
          card: '#1e293b',
          cardHover: '#27354d',
          accent: '#10b981',
          blue: '#38bdf8',
          amber: '#f59e0b',
          red: '#ef4444'
        }
      }
    },
  },
  plugins: [],
}
