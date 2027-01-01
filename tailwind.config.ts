import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        // TRAK-189: one font setting (src/index.css --t-font / --t-font-mono).
        heading: ['var(--t-font)'],
        body: ['var(--t-font)'],
        mono: ['var(--t-font-mono)'],
      },
      // TRAK-980: the only text sizes (docs/design-system/colour-and-type.md). A size's variable is unset on a phone;
      // src/index.css sets the larger sizes of a laptop, and a tablet's page title.
      fontSize: {
        note: "var(--size-note, 12px)",
        meta: "var(--size-meta, 13px)",
        caption: ["var(--size-caption, 14px)", { lineHeight: "20px" }],
        body: "var(--size-body, 15px)",
        heading: ["18px", { lineHeight: "28px" }],
        card: ["20px", { lineHeight: "28px" }],
        title: ["var(--size-title, 28px)", { lineHeight: "1.2" }],
        figure: ["36px", { lineHeight: "40px" }],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        // TRAK-189: Trak's role colours (src/index.css --t-*), with /alpha.
        "ground": "rgb(var(--t-ground) / <alpha-value>)",
        "surface": "rgb(var(--t-surface) / <alpha-value>)",
        "raised": "rgb(var(--t-raised) / <alpha-value>)",
        "rail": "rgb(var(--t-rail) / <alpha-value>)",
        "line-soft": "rgb(var(--t-line-soft) / <alpha-value>)",
        "pitch": "rgb(var(--t-pitch) / <alpha-value>)",
        "attention": "rgb(var(--t-attention) / <alpha-value>)",
        "on-attention": "rgb(var(--t-on-attention) / <alpha-value>)",
        "ink": "rgb(var(--t-ink) / <alpha-value>)",
        "ink-2": "rgb(var(--t-ink-2) / <alpha-value>)",
        "ink-3": "rgb(var(--t-ink-3) / <alpha-value>)",
        "line": "rgb(var(--t-line) / <alpha-value>)",
        "line-strong": "rgb(var(--t-line-strong) / <alpha-value>)",
        "brand": "rgb(var(--t-brand) / <alpha-value>)",
        "on-brand": "rgb(var(--t-on-brand) / <alpha-value>)",
        "on-bright": "rgb(var(--t-on-bright) / <alpha-value>)",
        "scrim": "rgb(var(--t-scrim) / <alpha-value>)",
        "danger": "rgb(var(--t-danger) / <alpha-value>)",
        "success": "rgb(var(--t-success) / <alpha-value>)",
        "info": "rgb(var(--t-info) / <alpha-value>)",
        "warning": "rgb(var(--t-warning) / <alpha-value>)",
        "accent-orange": "rgb(var(--t-orange) / <alpha-value>)",
        // TRAK-724: the player's own colour, and the words on it.
        "you": "rgb(var(--t-you) / <alpha-value>)",
        "on-you": "rgb(var(--t-on-you) / <alpha-value>)",
        // TRAK-1108: the report palette, the same in every look (docs/design-system/colour-and-type.md, "Reports").
        "report-pine": "rgb(var(--t-report-pine) / <alpha-value>)",
        "report-pine-2": "rgb(var(--t-report-pine-2) / <alpha-value>)",
        "report-mint": "rgb(var(--t-report-mint) / <alpha-value>)",
        "report-sky": "rgb(var(--t-report-sky) / <alpha-value>)",
        "report-peach": "rgb(var(--t-report-peach) / <alpha-value>)",
        "report-iris": "rgb(var(--t-report-iris) / <alpha-value>)",
        "report-lime": "rgb(var(--t-report-lime) / <alpha-value>)",
        "report-paper": "rgb(var(--t-report-paper) / <alpha-value>)",
        "report-ink": "rgb(var(--t-report-ink) / <alpha-value>)",
        "report-deep": "rgb(var(--t-report-deep) / <alpha-value>)",
        "report-orange": "rgb(var(--t-report-orange) / <alpha-value>)",
        "report-peach-mark": "rgb(var(--t-report-peach-mark) / <alpha-value>)",
        "report-iris-mark": "rgb(var(--t-report-iris-mark) / <alpha-value>)",
        "coach-orange": "hsl(var(--coach-orange))",
        "training-blue": "hsl(var(--training-blue))",
        gold: "hsl(var(--gold))",
        red: "hsl(var(--red))",
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
      },
      // TRAK-252: columns on a coach's tablet or laptop. The height floor keeps a
      // phone turned sideways on today's layout, as the widths in src/index.css do.
      // Coach-only screens use them; a shared screen would change for everyone.
      screens: {
        tablet: { raw: "(min-width: 768px) and (min-height: 500px)" },
        laptop: { raw: "(min-width: 1024px) and (min-height: 500px)" },
      },
      // TRAK-199: a bottom sheet's width (src/index.css --sheet-w).
      maxWidth: {
        sheet: "var(--sheet-w)",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "var(--radius)",
        sm: "calc(var(--radius) - 4px)",
        "3xl": "1rem",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "fade-in": {
          from: { opacity: "0", transform: "translateY(10px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        // TRAK-990: a page's content after its outline (ARRIVE, Outline.tsx).
        arrive: { from: { opacity: "0" } },
        "badge-turn": {
          from: { transform: "translateY(12px) rotateY(-26deg) rotateX(11deg) scale(.92)", opacity: "0" },
          "72%": { transform: "rotateY(3deg) rotateX(-2deg) scale(1.018)", opacity: "1" },
          to: { transform: "rotateY(0deg) scale(1)", opacity: "1" },
        },
        "badge-sheen": {
          from: { backgroundPosition: "140% 0", opacity: "0" },
          "20%, 80%": { opacity: "1" },
          to: { backgroundPosition: "-40% 0", opacity: "0" },
        },
        shake: {
          "0%, 100%": { transform: "translateX(0)" },
          "20%":       { transform: "translateX(-6px)" },
          "40%":       { transform: "translateX(6px)" },
          "60%":       { transform: "translateX(-4px)" },
          "80%":       { transform: "translateX(4px)" },
        },
      },
      animation: {
        arrive: "arrive .3s ease",
        "badge-turn": "badge-turn .76s cubic-bezier(.19,.67,.25,1) both",
        "badge-sheen": "badge-sheen .82s .14s ease-out both",
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "fade-in": "fade-in 0.4s ease-out forwards",
        shake: "shake 0.5s ease-in-out",
      },
    },
  },
  plugins: [
    require("tailwindcss-animate"),
    // TRAK-980: the three sizes of kit lettering, written beside `font-kit`.
    plugin(({ addUtilities }) => addUtilities({
      ".kit-row": { fontSize: "var(--size-kit-row, 22px)" },
      ".kit-card": { fontSize: "var(--size-kit-card, 44px)" },
      ".kit-hero": { fontSize: "var(--size-kit-hero, 88px)" },
      // TRAK-1108: a report's headline and its cover, in capitals (Greek ones lose their accents, as <html lang="el">
      // tells the browser), sized to the story's width: a phone's, then from 740 px (the report mockup's h1).
      ".kit-headline": {
        fontSize: "clamp(35px, 11.3cqw, 66px)", lineHeight: "0.99", letterSpacing: "-0.025em", textTransform: "uppercase",
        textWrap: "balance", "@container (min-width: 740px)": { fontSize: "clamp(60px, 6.6cqw, 95px)" },
      },
      ".kit-cover": {
        fontSize: "clamp(62px, min(18.2cqw, 9.2svh), 97px)", lineHeight: "0.94", letterSpacing: "-0.025em",
        textTransform: "uppercase", textWrap: "balance", "@container (min-width: 740px)": { fontSize: "clamp(82px, 8.8cqw, 128px)" },
      },
    })),
  ],
} satisfies Config;
