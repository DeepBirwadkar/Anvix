/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        /* ── ANVIX Landing Page Warm Aesthetic ── */
        cream:           "#fff7e8",   /* Warm soft cream paper canvas */
        paper:           "#fffdf7",   /* Warm crisp paper white cards */
        dew:             "#fff1c2",   /* Soft butter accent surface */
        ink:             "#1d1b2e",   /* Deep midnight ink */
        cocoa:           "#1d1b2e",   /* Deep midnight ink headings */
        orange:          "#ffc53d",   /* Golden yellow warm accent */
        sienna:          "#3c3852",   /* Secondary deep ink */
        mute:            "#5b5670",   /* Muted secondary caption ink */
        rule:            "#1d1b2e",   /* Chunky ink border */
        white:           "#fffdf7",   /* Pure paper card surface */

        /* ── Mapped Canvas & Surfaces ── */
        board:           "#fff7e8",
        "board-deep":    "#fff4dc",
        "board-surface": "#fffdf7",
        "board-elevated":"#fffdf7",
        "board-recessed":"#fff1c2",
        void:            "#fff7e8",
        "void-deep":     "#fff4dc",
        "void-surface":  "#fffdf7",
        "void-elevated": "#fffdf7",
        "void-recessed": "#fff1c2",
        mainBg:          "#fff7e8",
        deepCharcoal:    "#1d1b2e",
        sidebarBg:       "#fffdf7",
        cardBg:          "#fffdf7",
        slateCharcoal:   "#3c3852",
        elevatedCard:    "#fffdf7",
        borderDefault:   "#1d1b2e",
        voidBlack:       "#1d1b2e",
        ink2:            "#fffdf7",
        obsidian:        "#fffdf7",
        graphite:        "#fff1c2",
        slate:           "#1d1b2e",
        border:          "#1d1b2e",

        /* ── Interactive & Warm Highlights ── */
        accent:          "#ffc53d",
        "accent-ink":    "#1d1b2e",
        coral:           "#ffc53d",
        "coral-hover":   "#ffd269",
        primaryCoral:    "#ffc53d",
        coralRed:        "#ffc53d",
        coralHover:      "#ffd269",
        yellow:          "#ffc53d",
        saffron:         "#ffc53d",
        "saffron-spark": "#ffc53d",
        warningAmber:    "#ffc53d",
        anvixAmber:      "#ffc53d",
        hl:              "#ffc53d",
        iris:            "#ffc53d",
        "iris-bright":   "#ffd269",
        "electric-iris": "#ffc53d",
        aiPurple:        "#1d1b2e",
        electricPurple:  "#1d1b2e",
        purple:          "#1d1b2e",
        "ai-purple":     "#1d1b2e",
        anvixPurple:     "#1d1b2e",

        /* ── Spot Accents ── */
        blue:            "#3b82f6",   /* Sparkle blue */
        electricSky:     "#3b82f6",
        infoBlue:        "#3b82f6",
        pink:            "#ff8fab",   /* Playful sticker pink */
        anvixRose:       "#ff8fab",
        anvixRed:        "#dc2626",
        "accent-red":    "#dc2626",
        mint:            "#2fb27a",   /* Status green */
        verdant:         "#2fb27a",
        "deep-verdant":  "#2fb27a",
        successGreen:    "#2fb27a",
        syncedGreen:     "#2fb27a",
        anvixGreen:      "#2fb27a",
        green:           "#2fb27a",
        teal:            "#2fb27a",
        storageTeal:     "#2fb27a",
        tealStorage:     "#2fb27a",
        soft:            "#fff0d0",

        /* ── Typography Scale ── */
        "bone-white":    "#1d1b2e",
        bone:            "#1d1b2e",
        mainText:        "#1d1b2e",
        softWhite:       "#1d1b2e",
        "pure-white":    "#1d1b2e",
        mist:            "#1d1b2e",
        chalk:           "#1d1b2e",
        ash:             "#3c3852",
        "ash-gray":      "#3c3852",
        secondaryText:   "#3c3852",
        mutedGrey:       "#5b5670",
        mut:             "#5b5670",
        smoke:           "#5b5670",
        mutedText:       "#5b5670",
        "silver-mist":   "#5b5670",

        /* ── Component Aliases ── */
        "bg-primary":    "#fff7e8",
        "bg-surface":    "#fffdf7",
        "bg-elevated":   "#fffdf7",
        "border-hairline": "#1d1b2e",
        "accent-primary": "#ffc53d",
        "accent-green":  "#2fb27a",
        "text-primary":  "#1d1b2e",
        "text-secondary": "#3c3852",
        "text-muted":    "#5b5670",
      },

      fontFamily: {
        sans: ['"Nunito"', "system-ui", "-apple-system", "BlinkMacSystemFont", '"Segoe UI"', "Roboto", "sans-serif"],
        inter: ['"Nunito"', "system-ui", "sans-serif"],
        ppneuemontreal: ['"Nunito"', "system-ui", "sans-serif"],
        display: ['"Fredoka"', '"Nunito"', "system-ui", "-apple-system", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Monaco", "Consolas", "monospace"],
        hand: ['"Caveat"', "cursive"],
      },

      fontSize: {
        display:      ["96px",  { lineHeight: "1.0",  letterSpacing: "-0.04em" }],
        hero:         ["72px",  { lineHeight: "1.05", letterSpacing: "-0.035em" }],
        title:        ["48px",  { lineHeight: "1.1",  letterSpacing: "-0.03em" }],
        section:      ["36px",  { lineHeight: "1.2",  letterSpacing: "-0.025em" }],
        heading:      ["28px",  { lineHeight: "1.25", letterSpacing: "-0.02em" }],
        subhead:      ["20px",  { lineHeight: "1.35", letterSpacing: "-0.01em" }],
        "body-lg":    ["17px",  { lineHeight: "1.6" }],
        body:         ["15px",  { lineHeight: "1.55" }],
        ui:           ["13px",  { lineHeight: "1.4" }],
        caption:      ["12px",  { lineHeight: "1.5" }],
        "nav-label":  ["13px",  { lineHeight: "1.2", letterSpacing: "0.02em" }],
        /* Legacy compat */
        base:         ["15px",  { lineHeight: "1.5" }],
        "heading-2xs":["24px",  { lineHeight: "1.25", letterSpacing: "-0.02em" }],
        "heading-xs": ["28px",  { lineHeight: "1.2" }],
        subheading:   ["36px",  { lineHeight: "1.2" }],
        "heading-sm": ["42px",  { lineHeight: "1.2", letterSpacing: "-0.04em" }],
        "heading-lg": ["72px",  { lineHeight: "1.05", letterSpacing: "-0.035em" }],
      },

      borderRadius: {
        xs: "4px", sm: "6px", DEFAULT: "8px", md: "8px",
        lg: "12px", xl: "16px", "2xl": "20px", "3xl": "24px",
        cards: "16px", pills: "9999px",
      },

      boxShadow: {
        "dala-card":  "0 1px 0 0 rgba(255,255,255,0.03) inset, 0 8px 32px 0 rgba(0,0,0,0.6)",
        "iris-glow":  "0 0 40px -8px rgba(123,92,240,0.35)",
        "iris-soft":  "0 0 20px -4px rgba(123,92,240,0.20)",
        "coral-glow": "0 0 32px -6px rgba(255,98,107,0.30)",
        card:         "rgba(255,255,255,0.03) 0px 1px 0px 0px inset, rgba(0,0,0,0.5) 0px 8px 32px 0px",
        subtle:       "rgba(0,0,0,0.4) 0px 1.5px 0.5px 2.5px, rgba(0,0,0,1) 0px 0px 0.5px 1px",
        key:          "rgba(255,255,255,0.05) 0px 1px 0px 0px inset, rgba(255,255,255,0.07) 0px 0px 0px 1px, rgba(0,0,0,0.4) 0px -1px 0px 0px inset",
        btn:          "0 2px 8px -1px rgba(255,98,107,0.3), 0 1px 2px 0 rgba(0,0,0,0.3)",
        "btn-purple": "0 2px 8px -1px rgba(123,92,240,0.4), 0 1px 2px 0 rgba(0,0,0,0.3)",
        "purple-glow":"0 0 24px -4px rgba(123,92,240,0.25)",
      },

      maxWidth: { page: "1280px" },

      letterSpacing: {
        tighter: "-0.04em",
        tight:   "-0.02em",
        nav:     "0.02em",
        label:   "0.08em",
      },

      animation: {
        "float":        "float-gentle 8s ease-in-out infinite",
        "drift":        "drift 12s ease-in-out infinite",
        "fade-up":      "fade-up 0.6s cubic-bezier(0.22, 1, 0.36, 1) both",
        "fade-in":      "fade-in 0.4s ease both",
        "spin-slow":    "spin-slow 3s linear infinite",
        "blink-saffron":"saffron-blink 4s ease-in-out infinite",
        "pulse-iris":   "iris-pulse 2.5s ease-in-out infinite",
        "spin-slow-2":  "spin 2s linear infinite",
      },

      keyframes: {
        "float-gentle": {
          "0%, 100%": { transform: "translateY(0px) rotate(0deg)" },
          "33%":       { transform: "translateY(-6px) rotate(1deg)" },
          "66%":       { transform: "translateY(-3px) rotate(-0.5deg)" },
        },
        drift: {
          "0%":   { transform: "translateX(0) translateY(0)" },
          "25%":  { transform: "translateX(4px) translateY(-6px)" },
          "50%":  { transform: "translateX(-3px) translateY(-10px)" },
          "75%":  { transform: "translateX(5px) translateY(-5px)" },
          "100%": { transform: "translateX(0) translateY(0)" },
        },
        "fade-up": {
          from: { opacity: "0", transform: "translateY(20px)" },
          to:   { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": {
          from: { opacity: "0" },
          to:   { opacity: "1" },
        },
        "spin-slow": { to: { transform: "rotate(360deg)" } },
        "saffron-blink": {
          "0%, 90%, 100%": { opacity: "1" },
          "95%":           { opacity: "0.3" },
        },
        "iris-pulse": {
          "0%, 100%": { boxShadow: "0 0 0 0 rgba(123, 92, 240, 0)" },
          "50%":      { boxShadow: "0 0 0 8px rgba(123, 92, 240, 0)" },
        },
      },
    },
  },
  plugins: [],
};
