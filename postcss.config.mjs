/** @type {import('postcss').Config} */
const config = {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
    "./postcss-dvh-fallback.cjs": {},
  },
};

export default config;
