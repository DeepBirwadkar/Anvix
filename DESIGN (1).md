# ANVIX - Design System & UI/UX Specifications
## Next-Gen Adaptive AI Learning Twin Platform

**Version:** 1.0  
**Last Updated:** September 2026  
**Design Lead:** Deep Dinesh Birwadkar  
**Status:** Design System In Development

---

## 1. DESIGN PRINCIPLES

### 1.1 Core Design Principles

1. **Clarity Over Complexity**
   - Information hierarchy is clear
   - Actions are obvious
   - Reduce cognitive load
   - Use progressive disclosure for advanced features

2. **Personalization**
   - Adapt to learning style (visual, text, audio)
   - Remember user preferences
   - Contextualize feedback
   - Show what matters to each student

3. **Encouragement & Motivation**
   - Celebrate progress (badges, streaks)
   - Show achievable milestones
   - Positive reinforcement over criticism
   - Growth mindset messaging

4. **Accessibility First**
   - WCAG 2.1 AA compliance
   - Keyboard navigation
   - Screen reader support
   - High contrast options
   - Color-blind friendly palette

5. **Trust & Safety**
   - Transparent data usage
   - Clear privacy controls
   - Reliable performance
   - Honest feedback (no fake perfect scores)

---

## 2. VISUAL DESIGN SYSTEM

### 2.1 Color Palette

#### Primary Colors
```
Anvix Blue: #2563EB (Primary action, links, highlights)
Anvix Indigo: #4F46E5 (Hover states, secondary actions)
Anvix Purple: #7C3AED (Accent, premium features)
```

#### Semantic Colors
```
Success/Correct: #10B981 (Green)
- Used for: Correct answers, passed scenarios, positive feedback
- Hex: #10B981
- RGB: (16, 185, 129)

Warning/Weak Area: #F59E0B (Amber)
- Used for: Weak topics, needs review, caution states
- Hex: #F59E0B
- RGB: (245, 158, 11)

Error/Danger: #EF4444 (Red)
- Used for: Errors, critical issues, failed attempts
- Hex: #EF4444
- RGB: (239, 68, 68)

Information: #0EA5E9 (Sky Blue)
- Used for: Tips, informational messages, guidance
- Hex: #0EA5E9
- RGB: (14, 165, 233)

Weak Memory: #EC4899 (Rose)
- Used for: Memory decay, forgetting curve visualizations
- Hex: #EC4899
- RGB: (236, 72, 153)
```

#### Neutral Colors
```
Background: #FFFFFF (Light) / #0F172A (Dark)
Surface: #F8FAFC (Light) / #1E293B (Dark)
Border: #E2E8F0 (Light) / #334155 (Dark)
Text Primary: #0F172A (Light) / #F1F5F9 (Dark)
Text Secondary: #64748B (Light) / #CBD5E1 (Dark)
Muted: #94A3B8 (Light) / #475569 (Dark)
```

#### Accessibility Compliant Contrasts
- All text AA compliant (4.5:1 minimum)
- Large text AAA compliant (3:1 minimum)
- Color not sole means of information

### 2.2 Typography

#### Font Family
```
Primary Font: Inter (System stack fallback)
- Font: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen
- Variable font with weights: 400, 500, 600, 700, 800

Monospace: JetBrains Mono (for code, formulas)
- Font: "JetBrains Mono", "Monaco", monospace
- Used for: Code snippets, mathematical formulas
```

#### Typography Scale

| Element | Size | Weight | Line Height | Tracking |
|---------|------|--------|-------------|----------|
| H1 (Page Title) | 36px | 800 | 1.2 | -0.02em |
| H2 (Section) | 28px | 700 | 1.3 | -0.01em |
| H3 (Subsection) | 24px | 600 | 1.4 | 0em |
| H4 (Card Title) | 20px | 600 | 1.4 | 0em |
| Body Large | 16px | 400 | 1.5 | 0em |
| Body Default | 14px | 400 | 1.5 | 0em |
| Body Small | 12px | 400 | 1.4 | 0.02em |
| Label/Tag | 12px | 500 | 1.4 | 0.01em |
| Caption | 11px | 400 | 1.3 | 0.04em |

### 2.3 Spacing System

```
Base unit: 4px (rem = 16px)

Scale:
- xs: 4px (0.25rem)    - Tight spacing within components
- sm: 8px (0.5rem)     - Padding in buttons
- md: 12px (0.75rem)   - Gap between elements
- lg: 16px (1rem)      - Padding in cards
- xl: 24px (1.5rem)    - Section padding
- 2xl: 32px (2rem)     - Major section gaps
- 3xl: 48px (3rem)     - Page vertical gaps
- 4xl: 64px (4rem)     - Layout gaps
```

### 2.4 Border Radius

```
none: 0px
sm: 4px      (subtle corners)
md: 8px      (default buttons, inputs)
lg: 12px     (cards, dialogs)
xl: 16px     (large cards, containers)
full: 9999px (fully rounded, pills)
```

### 2.5 Shadow System

```
xs: 0 1px 2px 0 rgba(0, 0, 0, 0.05)
sm: 0 1px 3px 0 rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.06)
md: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)
lg: 0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)
xl: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)

Dark mode: Increase opacity slightly for visibility
```

---

## 3. COMPONENT LIBRARY

### 3.1 Button Component

#### Variants
```
Primary Button
- Background: #2563EB
- Text: White
- Hover: #1D4ED8
- Disabled: #D1D5DB with 50% opacity

Secondary Button  
- Background: #E5E7EB
- Text: #111827
- Hover: #D1D5DB
- Disabled: #D1D5DB with 50% opacity

Ghost Button
- Background: Transparent
- Text: #2563EB
- Hover: #F0F4FF
- Border: 1px #2563EB

Danger Button
- Background: #EF4444
- Text: White
- Hover: #DC2626

Success Button
- Background: #10B981
- Text: White
- Hover: #059669
```

#### Sizes
- Small: 32px height, 12px font, 8px padding horizontal
- Medium: 40px height, 14px font, 12px padding horizontal (default)
- Large: 48px height, 16px font, 16px padding horizontal

#### States
- Default, Hover, Active, Disabled, Loading (spinner)

### 3.2 Input Fields

#### Text Input
```css
border: 1px solid #E2E8F0;
border-radius: 8px;
padding: 10px 12px;
font-size: 14px;
transition: border-color 200ms;

&:focus {
    outline: none;
    border-color: #2563EB;
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1);
}

&:disabled {
    background: #F3F4F6;
    cursor: not-allowed;
    opacity: 0.6;
}

&.error {
    border-color: #EF4444;
    
    &:focus {
        box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.1);
    }
}
```

#### Textarea
- Min height: 100px
- Max height: 400px
- Auto-expand as content grows
- Same focus/error states as text input

### 3.3 Select/Dropdown

```
Default background: #FFFFFF
Border: 1px #E2E8F0
Icon: Chevron down, right-aligned
Hover: Border #CBD5E1
Focus: Border #2563EB, box-shadow like input
Selected: #2563EB background, white text
Disabled: Grayed out, not-allowed cursor
```

### 3.4 Card Component

```
Background: #FFFFFF (light) / #1E293B (dark)
Border: 1px #E2E8F0 (light) / #334155 (dark)
Border Radius: 12px
Padding: 20px
Shadow: 0 1px 3px rgba(0, 0, 0, 0.1)
Hover Shadow: 0 4px 12px rgba(0, 0, 0, 0.15)
Transition: box-shadow 200ms ease

.card-header {
    padding-bottom: 12px;
    border-bottom: 1px #E2E8F0;
}

.card-body {
    padding: 16px 0;
}

.card-footer {
    padding-top: 12px;
    border-top: 1px #E2E8F0;
    display: flex;
    justify-content: flex-end;
    gap: 8px;
}
```

### 3.5 Badge/Tag Component

```
Variants:
- Default: Gray background #F3F4F6, text #111827
- Primary: Blue background #DBEAFE, text #1E40AF
- Success: Green background #DCFCE7, text #166534
- Warning: Amber background #FEF3C7, text #B45309
- Danger: Red background #FEE2E2, text #991B1B

Sizes:
- Small: 12px font, 4px 8px padding, 4px border-radius
- Medium: 13px font, 6px 10px padding, 6px border-radius

Dismissible variant adds close icon
```

### 3.6 Alert Component

```
Structure:
- Icon (left)
- Content (title + message)
- Close button (right)

Variants & Colors:
- Info: #0EA5E9 (sky blue)
- Success: #10B981 (green)
- Warning: #F59E0B (amber)
- Error: #EF4444 (red)

Padding: 16px
Border-left: 4px colored bar
Border-radius: 8px
Box shadow: xs
```

### 3.7 Modal/Dialog

```
Overlay: rgba(0, 0, 0, 0.5) backdrop blur
Dialog background: #FFFFFF
Border radius: 12px
Box shadow: lg
Max width: 90vw, max height: 90vh
Content padding: 24px

Header:
- Title (h2, bold)
- Close button (top right)
- Bottom border divider

Body:
- Scrollable if content > 400px
- Padding: 20px

Footer:
- Buttons right-aligned
- Spacing between buttons: 8px
- Primary action on right
```

---

## 4. PAGE & SCREEN LAYOUTS

### 4.1 Master Layout Structure

```
┌──────────────────────────────────────────────┐
│          HEADER / TOP NAV                    │
│  Logo  Search  Notifications  User Menu     │
├────────────────┬──────────────────────────────┤
│                │                              │
│  SIDEBAR       │  MAIN CONTENT AREA           │
│  Navigation    │                              │
│  (Collapsible) │  ┌────────────────────────┐  │
│                │  │                        │  │
│  Dashboard     │  │  Page Content          │  │
│  Learn         │  │                        │  │
│  Scenarios     │  │                        │  │
│  Materials     │  │                        │  │
│  Settings      │  │                        │  │
│                │  └────────────────────────┘  │
├────────────────┴──────────────────────────────┤
│          FOOTER                               │
│  © Anvix | Privacy | Terms | Contact         │
└──────────────────────────────────────────────┘
```

### 4.2 Dashboard Page Layout

```
┌─────────────────────────────────────┐
│ Exam Readiness Score Card           │
│ ┌───────────────────────────────┐   │
│ │ 75% READY                     │   │
│ │ Predicted Score: 75/100       │   │
│ │ ▓▓▓▓▓▓▓▓░░ Progress Bar       │   │
│ │ Recommendation: Focus on...   │   │
│ └───────────────────────────────┘   │
└─────────────────────────────────────┘

┌──────────────────┐  ┌────────────────────┐
│ Subject          │  │ Recent Activity    │
│ Progress         │  │ ────────────────── │
│                  │  │ • Quiz: 85% 2h ago │
│ Math:    ▓▓▓░░░  │  │ • Scenario: 90%    │
│ Physics: ▓▓▓░░░  │  │ • Notes: Uploaded  │
│ Chemistry▓░░░░░  │  │                    │
└──────────────────┘  └────────────────────┘

┌──────────────────────────────────────┐
│ Weak Areas (Focus on these)          │
│ 1. Circuit Analysis      <70%        │
│ 2. Transformers          <70%        │
│ 3. AC Circuits           <70%        │
│ [START REVISION] [MORE DETAILS]      │
└──────────────────────────────────────┘

┌──────────────────────────────────────┐
│ Recommended Actions                  │
│ ✓ Revise: Transformers (23 min)      │
│ ✓ Practice: Circuit scenarios (30m)  │
│ ✓ Review: Weak area materials        │
└──────────────────────────────────────┘
```

### 4.3 Learning Page Layout

```
┌──────────────────────────────────────┐
│ Subject: Electrical Engineering      │
│ Filter: [All Topics] [My Progress]   │
└──────────────────────────────────────┘

Topic List:
┌────────────────────────────────────┐
│ Circuit Analysis            ████░░░░ │ Mastered
│ Learn | Scenario | Notes | Weakly   │
├────────────────────────────────────┤
│ Transformers                ██░░░░░░ │ Learning
│ Learn | Scenario | Notes    [START]  │
├────────────────────────────────────┤
│ AC Circuits                 ░░░░░░░░ │ Not Started
│ Learn | Scenario | Notes    [START]  │
├────────────────────────────────────┤
│ DC Circuits                 ████░░░░ │ Competent
│ Learn | Scenario | Notes    [REVIEW] │
└────────────────────────────────────┘
```

### 4.4 Scenario Simulator Layout

```
┌──────────────────────────────────────┐
│ Circuit Analysis Scenario    3/5 ✓   │
│ Difficulty: Medium           [Back]  │
└──────────────────────────────────────┘

┌─────────────────────────────────────┐
│ STEP 2: Calculate Current            │
│                                     │
│ Given circuit with:                 │
│ V = 12V, R = 4Ω                    │
│ [3D Circuit Diagram]                │
│                                     │
│ Question: What is the current?      │
│ [Time: 6:45 remaining]              │
└─────────────────────────────────────┘

┌─────────────────────────────────────┐
│ Your Answer                         │
│ ┌─────────────────────────────────┐ │
│ │ I = V/R = 12V/4Ω = 3A          │ │
│ │                                 │ │
│ │                                 │ │
│ └─────────────────────────────────┘ │
│ [SUBMIT ANSWER]  [HINT]  [RESET]   │
└─────────────────────────────────────┘

┌─────────────────────────────────────┐
│ Feedback (After Submit)             │
│ ✓ CORRECT! (Score: 95/100)         │
│                                     │
│ Logic: Excellent reasoning!         │
│ Completeness: Fully addressed       │
│ Correctness: 100% accurate          │
│                                     │
│ → Next Step: Calculate Power        │
│ [NEXT STEP]                         │
└─────────────────────────────────────┘
```

### 4.5 Materials & OCR Page Layout

```
┌──────────────────────────────────────┐
│ Study Materials              [Upload] │
│ Filter: [All] [Subjects] [Recent]    │
└──────────────────────────────────────┘

Material Cards:
┌────────────────────────────────────┐
│ Circuit Analysis Notes       📄    │
│ Uploaded 2 days ago                │
│ ✓ OCR Complete (92% confidence)   │
│ [View] [Edit] [Delete]            │
├────────────────────────────────────┤
│ Transformer Diagrams        📸    │
│ Uploaded 1 week ago                │
│ ✓ Processing... (OCR in progress) │
├────────────────────────────────────┤
│ New Material Upload                │
│ ┌─────────────────────────────────┐│
│ │ Drop files or click to upload   ││
│ │ Supports: PDF, JPEG, PNG        ││
│ └─────────────────────────────────┘│
└────────────────────────────────────┘

[After upload, show OCR preview]
┌────────────────────────────────────┐
│ Review OCR Results                 │
│                                    │
│ Extracted Content:                 │
│ ┌──────────────────────────────┐  │
│ │ CIRCUIT ANALYSIS             │  │
│ │                              │  │
│ │ Definition: A circuit is...  │  │
│ │ Formula: I = V/R             │  │
│ │ Example: For V=12V, R=4Ω...  │  │
│ │                              │  │
│ │ [Edit] [Confirm] [Cancel]    │  │
│ └──────────────────────────────┘  │
└────────────────────────────────────┘
```

---

## 5. USER FLOWS

### 5.1 Onboarding Flow

```
1. SIGN UP / LOGIN
   ↓
2. PROFILE SETUP
   - Name, email, language preference
   - Learning style (visual/text/audio)
   - Subjects of interest
   ↓
3. TUTORIAL WALKTHROUGH (Skip optional)
   - Dashboard overview (2 min)
   - How to upload materials (2 min)
   - How to start learning (2 min)
   ↓
4. FIRST ACTION
   Option A: Upload first material
   Option B: Start learning a topic
   Option C: Take intro quiz
   ↓
5. ONBOARDING COMPLETE
   → Redirect to Dashboard
```

### 5.2 Learning Flow

```
Student Views Dashboard
   ↓
Sees weak areas & recommendations
   ↓
Chooses action:
   ├─ A) Study weak topic
   │    ↓
   │    Read content + voice explanation
   │    ↓
   │    Take practice quiz
   │    ↓
   │    Memory updated
   │
   ├─ B) Practice scenario
   │    ↓
   │    Start scenario
   │    ↓
   │    Complete steps (get feedback)
   │    ↓
   │    View performance score
   │    ↓
   │    Scenario performance saved
   │
   ├─ C) Upload materials
   │    ↓
   │    Upload file(s)
   │    ↓
   │    Wait for OCR
   │    ↓
   │    Review & edit extracted content
   │    ↓
   │    Study guide created
   │
   └─ D) Check analytics
        ↓
        View exam readiness, weak areas
        ↓
        Get recommendations
   ↓
Return to Dashboard (cycle continues)
```

### 5.3 Revision Flow

```
Notification: "Time to revise Transformers"
   ↓
Open notification / manual start
   ↓
See material options:
   - Quick quiz (5 min)
   - Study guide (10 min)
   - Video walkthrough (5 min)
   ↓
Choose & complete
   ↓
Memory updated with new spaced repetition date
   ↓
Show encouragement + next revision date
   ↓
Earn streak points if on-track
```

---

## 6. MOBILE-SPECIFIC DESIGN

### 6.1 Responsive Breakpoints

```
Mobile (xs): 320px - 480px
Tablet Small (sm): 481px - 640px
Tablet (md): 641px - 1024px
Laptop (lg): 1025px - 1440px
Desktop (xl): 1441px+

Mobile-first approach: Design for mobile first, enhance for larger screens
```

### 6.2 Mobile Navigation

```
Header:
- Hamburger menu (left)
- Anvix logo (center)
- User profile icon (right)

Bottom Navigation (Mobile only):
┌─────────────────────────────┐
│ Dashboard | Learn | More... │  (Sticky bottom)
└─────────────────────────────┘

More menu:
- Scenarios
- Materials  
- Analytics
- Settings
- Help
```

### 6.3 Touch Targets

```
Minimum touch target: 44×44px (iOS) / 48×48px (Android)
Spacing between targets: 8px minimum
Buttons: 40-48px height
Inputs: 44px minimum height
Text links: 44px hit area (padding)

No hover states on mobile
Use active/pressed states instead
```

---

## 7. DARK MODE

### 7.1 Dark Mode Color Adjustments

```
Background: #0F172A (instead of #FFFFFF)
Surface: #1E293B (instead of #F8FAFC)
Borders: #334155 (instead of #E2E8F0)
Text primary: #F1F5F9 (instead of #0F172A)
Text secondary: #CBD5E1 (instead of #64748B)

Semantic colors (same):
- Success: #10B981
- Warning: #F59E0B
- Error: #EF4444
- Info: #0EA5E9

Shadows:
- Use darker overlay alpha
- Reduce shadow intensity (less contrast)
```

### 7.2 Dark Mode Contrast

```
All contrast ratios maintained (AA minimum)
High contrast mode for accessibility
Color scheme toggle in settings (system default)
```

---

## 8. ACCESSIBILITY GUIDELINES

### 8.1 WCAG 2.1 AA Compliance

**Color Contrast:**
- Text & background: 4.5:1 minimum
- Large text: 3:1 minimum
- UI components: 3:1 minimum

**Typography:**
- No text justified (difficult to read for dyslexic users)
- Line spacing: 1.5 minimum
- Font size: 14px minimum (for body text)
- Color not sole identifier

**Interactive Elements:**
- All buttons keyboard accessible
- Tab order logical (top to bottom, left to right)
- Focus indicator visible (min 2px border)
- No keyboard trap (can always navigate out)
- Clickable area: 44×44px minimum

**Images & Icons:**
- All images have alt text
- Icons with text don't need separate alt
- Decorative images: alt=""

**Forms:**
- Labels associated with inputs (for attribute)
- Error messages clearly marked
- Required fields indicated
- Inline validation messages

**Motion & Animation:**
- Animations: 200ms maximum for UI transitions
- Respect prefers-reduced-motion setting
- No auto-playing videos/audio

**Language:**
- Plain language (avoid jargon)
- Define abbreviations on first use
- Reading level: 8th grade equivalent
- Provide glossary for domain-specific terms

### 8.2 Screen Reader Support

```
Semantic HTML:
- Use proper heading hierarchy (h1 > h2 > h3)
- Use <button> for buttons, <a> for links
- Use <label> for form inputs
- Use <nav>, <main>, <aside> for landmarks

ARIA:
- aria-label for icon-only buttons
- aria-describedby for complex content
- aria-live for dynamic updates
- aria-current="page" for navigation
- role="alert" for important messages

Skip Links:
- "Skip to content" link (visible on focus)
- "Skip to navigation" link
```

---

## 9. ANIMATION & TRANSITIONS

### 9.1 Transition Timing

```
Fast: 150ms (micro interactions)
- Button hover
- Input focus
- Hover states

Normal: 200ms (common transitions)
- Modal opening
- Sidebar toggle
- Card flip

Slow: 300-400ms (significant changes)
- Page transitions
- Large modal open
- Expand/collapse panels

Easing:
- ease-in-out: Standard (default)
- ease-out: Entry animations
- ease-in: Exit animations
- cubic-bezier(0.4, 0, 0.2, 1): Material Design default
```

### 9.2 Animation Principles

```
Purpose-driven: Every animation serves a purpose
- Provide feedback (button clicked)
- Show state change (item added)
- Guide attention (highlight update)
- Delight (subtle, tasteful effects)

Avoid:
- Unnecessary animations
- Animations > 500ms (feels slow)
- Overly complex/distracting animations
- Auto-playing animations (unless essential)
```

---

## 10. BREAKPOINT CONSIDERATIONS

### 10.1 Responsive Layout

```
Mobile (320px):
- Full-width content
- Single column
- Stacked cards
- Hamburger navigation

Tablet (768px):
- 2-column layout
- Sidebar navigation (visible)
- Wider cards
- Touch-friendly sizing

Desktop (1440px):
- 3-column layout
- Full sidebar
- Optimal reading width (600-800px)
- Hover states enabled
```

---

## 11. DESIGN TOKENS (CSS Variables)

```css
:root {
  /* Colors */
  --color-primary: #2563EB;
  --color-primary-dark: #1D4ED8;
  --color-success: #10B981;
  --color-warning: #F59E0B;
  --color-error: #EF4444;
  
  /* Spacing */
  --space-xs: 0.25rem;
  --space-sm: 0.5rem;
  --space-md: 0.75rem;
  --space-lg: 1rem;
  --space-xl: 1.5rem;
  
  /* Typography */
  --font-family-base: "Inter", system-ui, sans-serif;
  --font-size-body: 14px;
  --font-weight-normal: 400;
  --font-weight-bold: 700;
  
  /* Shadows */
  --shadow-sm: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --shadow-md: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
  
  /* Transitions */
  --transition-fast: 150ms ease-in-out;
  --transition-normal: 200ms ease-in-out;
}
```

---

## 12. DESIGN HANDOFF CHECKLIST

- [x] Figma prototypes created
- [x] Component library documented
- [x] Color palette finalized
- [x] Typography scale defined
- [x] Responsive breakpoints set
- [x] Dark mode implemented
- [x] Accessibility audit completed
- [x] Animation specs documented
- [x] Design system in Storybook
- [x] Design tokens exported
- [x] Mobile mockups created
- [x] User flows documented

---

**Design System Version History:**
- v1.0 - Initial design system & component library
- v1.1 (Pending) - Refined based on user testing

**Last Reviewed:** September 25, 2026  
**Next Review:** December 25, 2026

**Design Resources:**
- Figma: [Link to design file]
- Storybook: [Link to component library]
- Typography: https://rsms.me/inter/
- Icons: Heroicons (via Shadcn UI)
