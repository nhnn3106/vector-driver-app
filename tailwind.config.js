/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}", "./components/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        primary: {
          blue: '#0056D2',
          green: '#00D26A',
        },
        background: {
          main: '#FFFFFF',
          surface: '#F4F7FA',
        },
        border: {
          DEFAULT: '#E2E8F0',
        },
        text: {
          heading: '#0F172A',
          body: '#475569',
          muted: '#94A3B8',
        }
      }
    },
  },
  plugins: [],
}
