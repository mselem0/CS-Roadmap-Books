# Handwritten Visual Notebook Style Guide (`notebook_style_guide.md`)

When generating a student notebook HTML file (`My-Study-Notes/<Book>_Ch<N>_Notes.html`), follow these design standards so both the interactive HTML view and the Chrome-printed PDF look like an authentic, ultra-clean student notebook (GoodNotes / iPad ruled notebook style) with **zero orphan pages, zero clipped characters, and high-contrast code badges**:

## 1. Typography & Fonts
Include Google Fonts:
- **Arabic Friendly Note Font:** `'Tajawal'` and `'Cairo'` (weights 500, 700, 800) for crisp readability.
- **Handwritten Callout Font:** `'Caveat'` or `'Kalam'` for English margin notes.
- **Code Font:** `'Fira Code'` or `'JetBrains Mono'` (monospace, LTR).

## 2. Lined Notebook Paper Background, Red Margin & Padding Rules
- Background color: Warm cream paper (`#fdfbf7`).
- Horizontal ruled lines using CSS `linear-gradient(to bottom, transparent 27px, #e2e8f0 28px)` with `background-size: 100% 28px`.
- Vertical notebook margin line on the right side (`dir="rtl"`):
  - Position `.notebook-page::before` at `right: 40px;`.
  - **CRITICAL PADDING RULE:** Always set `padding-right: 58px;` (both on screen and in `@media print`) on `.notebook-page` so no Arabic word ever touches or crosses the red margin line!

## 3. High-Contrast Inline Code & Visual Annotation Components
1. **Inline `code` Contrast Rule:**
   - Default inline `code` on cream/white backgrounds: `background: rgba(15, 23, 42, 0.08); color: #0f172a; direction: ltr; unicode-bidi: embed;`.
   - **CRITICAL DARK CARD RULE:** Inside dark `.code-anatomy-card` or `.arrow-note`, ALWAYS override `.arrow-note code` with bright cyan/white text:
     ```css
     .arrow-note code {
       background: rgba(255, 255, 255, 0.16);
       color: #ffffff;
       border: 1px solid rgba(255, 255, 255, 0.25);
     }
     ```
     Never leave dark `#0f172a` text inside a dark code card!

2. **Highlighter Spans:**
   - `.hl-yellow`, `.hl-green`, `.hl-pink`, `.hl-blue` with soft marker gradients.

3. **Annotated Code Blocks with Hand-Drawn SVG Arrows (`.code-anatomy-card`):**
   - Always set `dir="ltr"` on `.code-line-row`!
   - Place code lines on the left and attach **colored Callout Pills with SVG/CSS Arrows (`⟵`)** on the right (`dir="rtl"`), pointing directly to the exact line of code.

4. **Exact A4 Page Fit Rule (`@media print`):**
   - Never let a `.notebook-page` spill a single box onto an orphan page!
   - Each `.notebook-page` represents **1 exact A4 sheet** (`height: 281mm; max-height: 281mm; box-sizing: border-box; overflow: hidden;` in `@media print` with `@page { size: A4; margin: 7mm; }`).
   - Balance the content across the pages (e.g., 3 or 4 full A4 pages) and verify with `pdftoppm -png -r 150` + `read_file` that every single PDF page is 90–98% full with zero half-empty overflow pages.
