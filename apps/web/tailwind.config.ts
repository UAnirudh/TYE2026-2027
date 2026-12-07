import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
    "../../packages/ui/src/**/*.{ts,tsx}",
  ],
  theme: {
    container: {
      center: true,
      padding: { DEFAULT: "1rem", md: "1.5rem", lg: "2rem" },
      screens: { "2xl": "1280px" },
    },
    extend: {
      colors: {
        app: "var(--cl-app)",
        surface: "var(--cl-surface)",
        "surface-2": "var(--cl-surface-2)",
        "surface-3": "var(--cl-surface-3)",
        brand: {
          DEFAULT: "var(--cl-brand)",
          hover: "var(--cl-brand-hover)",
          soft: "var(--cl-brand-soft)",
        },
        ink: {
          DEFAULT: "var(--cl-ink)",
          muted: "var(--cl-ink-muted)",
          subtle: "var(--cl-ink-subtle)",
        },
        line: { DEFAULT: "var(--cl-line)", strong: "var(--cl-line-strong)" },
        success: { DEFAULT: "var(--cl-success)", soft: "var(--cl-success-soft)" },
        warning: { DEFAULT: "var(--cl-warning)", soft: "var(--cl-warning-soft)" },
        danger: { DEFAULT: "var(--cl-danger)", soft: "var(--cl-danger-soft)" },
        info: { DEFAULT: "var(--cl-info)", soft: "var(--cl-info-soft)" },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      fontSize: {
        "2xs": ["0.6875rem", { lineHeight: "1rem" }],
      },
      borderRadius: {
        card: "10px",
        input: "6px",
        btn: "7px",
      },
      boxShadow: {
        card: "0 1px 2px 0 rgb(15 23 42 / 0.04)",
        raised: "0 4px 12px -2px rgb(15 23 42 / 0.08), 0 1px 3px rgb(15 23 42 / 0.04)",
        pop: "0 12px 32px -8px rgb(15 23 42 / 0.18)",
      },
      keyframes: {
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "slide-up": {
          from: { opacity: "0", transform: "translateY(4px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
        "pulse-soft": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.5" },
        },
      },
      animation: {
        "fade-in": "fade-in 150ms ease-out",
        "slide-up": "slide-up 160ms ease-out",
        shimmer: "shimmer 1.6s infinite",
        "pulse-soft": "pulse-soft 1.8s ease-in-out infinite",
      },
      transitionDuration: { DEFAULT: "150ms" },
    },
  },
  plugins: [],
};

export default config;
