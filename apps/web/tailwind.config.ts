import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#06101F",
          900: "#0B192C",
          800: "#0F213A",
        },
        electric: {
          600: "#2563EB",
          700: "#1D4ED8",
        },
        surface: {
          soft: "#F4F8FF",
          tint: "#EBF2FF",
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
