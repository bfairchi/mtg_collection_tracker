/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        mtg: {
          bg: "#1a1a2e",
          surface: "#16213e",
          card: "#0f3460",
          accent: "#e94560",
          gold: "#c9a84c",
          text: "#e0e0e0",
          muted: "#8892a4",
        },
      },
    },
  },
  plugins: [],
};
