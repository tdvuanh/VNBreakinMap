import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        accent: {
          DEFAULT: "#ff7a1a",
          light: "#ffb020",
        },
        surface: {
          DEFAULT: "#ffffff",
          soft: "#f2f1ee",
          bg: "#fbfaf8",
        },
        ink: {
          DEFAULT: "#1a1a1a",
          mute: "#7a7a76",
        },
        border: "#e7e5e0",
        success: { DEFAULT: "#2e9e5b", bg: "#e5f5ea" },
        warning: { DEFAULT: "#c98a12", bg: "#fdf3e0" },
        danger: { DEFAULT: "#d84a3f", bg: "#fbe7e5" },
      },
      fontFamily: {
        display: ["var(--font-anton)"],
        sans: ["var(--font-inter)"],
      },
      borderRadius: {
        xl2: "20px",
      },
    },
  },
  plugins: [],
};
export default config;
