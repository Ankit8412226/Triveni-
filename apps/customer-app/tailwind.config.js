/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.tsx', './src/**/*.tsx'], presets: [require('nativewind/preset')],
  darkMode: 'class', // The app has one light theme; with 'media' NativeWind throws in development on the web.
  theme: { extend: {
    colors: { primary: '#15803D', dark: '#14532D', light: '#DCFCE7', accent: '#FFB703', canvas: '#F8FAFC', ink: '#17251B', muted: '#526157', line: '#E2E8F0', danger: '#DC2626' },
    fontFamily: { regular: ['Poppins_400Regular'], medium: ['Poppins_500Medium'], semi: ['Poppins_600SemiBold'], bold: ['Poppins_700Bold'] },
  } },
};
