/** Sostituisce lo script cdn.tailwindcss.com: stessa v3, stesso preflight, CSS compilato in build. */
module.exports = {
  content: ['./public/index.html', './src/**/*.{js,jsx}'],
  theme: { extend: {} },
  plugins: [],
};
