import type { Config } from "tailwindcss";
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: { extend: { fontFamily: { sans: ["var(--font-poppins)", "system-ui", "sans-serif"] },
    colors: { bg: "#0d1a1d", panel: "#14262a", side: "#1f343a", head: "#35525a", line: "#2c474e",
      brand: "#19d982", muted: "#8fa6ab", bad: "#ff6b6b", warn: "#ffb84d" } } },
  plugins: [],
} satisfies Config;
