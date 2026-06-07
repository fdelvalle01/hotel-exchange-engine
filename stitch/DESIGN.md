---
name: Old School Pixel
colors:
  surface: '#121414'
  surface-dim: '#121414'
  surface-bright: '#383939'
  surface-container-lowest: '#0d0e0f'
  surface-container-low: '#1b1c1c'
  surface-container: '#1f2020'
  surface-container-high: '#292a2a'
  surface-container-highest: '#343535'
  on-surface: '#e3e2e2'
  on-surface-variant: '#c2c7ce'
  inverse-surface: '#e3e2e2'
  inverse-on-surface: '#303031'
  outline: '#8c9198'
  outline-variant: '#42474e'
  surface-tint: '#a7caf0'
  primary: '#a7caf0'
  on-primary: '#083352'
  primary-container: '#002d4c'
  on-primary-container: '#7395b9'
  inverse-primary: '#3f6183'
  secondary: '#ffc080'
  on-secondary: '#4a2800'
  secondary-container: '#fe9800'
  on-secondary-container: '#643900'
  tertiary: '#76d6d5'
  on-tertiary: '#003737'
  tertiary-container: '#003131'
  on-tertiary-container: '#3ca1a0'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#cfe5ff'
  primary-fixed-dim: '#a7caf0'
  on-primary-fixed: '#001d34'
  on-primary-fixed-variant: '#26496a'
  secondary-fixed: '#ffdcbd'
  secondary-fixed-dim: '#ffb86f'
  on-secondary-fixed: '#2c1600'
  on-secondary-fixed-variant: '#693c00'
  tertiary-fixed: '#93f2f2'
  tertiary-fixed-dim: '#76d6d5'
  on-tertiary-fixed: '#002020'
  on-tertiary-fixed-variant: '#004f4f'
  background: '#121414'
  on-background: '#e3e2e2'
  surface-variant: '#343535'
typography:
  headline-lg:
    fontFamily: Arimo
    fontSize: 18px
    fontWeight: '700'
    lineHeight: 24px
    letterSpacing: 0px
  headline-md:
    fontFamily: Arimo
    fontSize: 14px
    fontWeight: '700'
    lineHeight: 20px
    letterSpacing: 0px
  body-md:
    fontFamily: Arimo
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
    letterSpacing: 0px
  label-sm:
    fontFamily: Arimo
    fontSize: 10px
    fontWeight: '700'
    lineHeight: 12px
    letterSpacing: 1px
  button-text:
    fontFamily: Arimo
    fontSize: 12px
    fontWeight: '700'
    lineHeight: 14px
spacing:
  unit: 4px
  margin-sm: 8px
  margin-md: 16px
  gutter: 4px
  window-padding: 12px
---

## Brand & Style

This design system is a faithful recreation of the early-2000s isometric social web. The brand personality is nostalgic, community-driven, and charmingly "lo-fi." It leverages a **Retro / Pixel Art** aesthetic characterized by rigid aliasing, chunky UI metaphors, and tactile simulated depth.

The target experience is immersive and playful, evoking the feeling of a digital desktop environment tucked inside a browser window. Every element should feel like it was hand-placed on a grid, maintaining a strict 1-pixel stroke logic and avoiding modern anti-aliasing or blur effects.

## Colors

The palette is anchored by a deep midnight blue for the environment, contrasted with the utilitarian grey and beige of classic OS windows. 

- **Primary:** Deep Blue (#002D4C) serves as the backdrop and branding anchor.
- **Secondary:** Vibrant Orange (#FF9900) is reserved for high-priority actions and "call-to-action" buttons.
- **Tertiary:** Teal Green (#008080) is used for "Open" or "Success" states, mimicking the classic navigator room status.
- **Neutral:** A range of cold greys for borders, bevels, and text containers.

Color application must follow the "bevel" rule: highlight edges use a lighter shade of the base, while shadow edges use a significantly darker shade or black.

## Typography

To simulate the crisp look of pixel fonts without sacrificing accessibility, the design system utilizes **Arimo** (a clean, neutral sans-serif) at small, specific sizes. 

- **Aliasing Simulation:** Fonts should be rendered with `font-smooth: never` or equivalent settings where possible to maintain the "early web" feel.
- **Hierarchy:** Contrast is achieved through weight and color rather than significant size shifts. Headlines are rarely larger than 18px.
- **Shadowing:** For larger display text or buttons, a 1px solid black drop shadow (offset 1px down and 1px right) is encouraged to enhance the 8-bit aesthetic.

## Layout & Spacing

The layout philosophy is **Modular and Window-based**. Content is not fluid; instead, it is contained within draggable or fixed-position "Windows" that snap to a 4px grid.

- **The Window Model:** Every UI panel consists of a header (24-32px height), a content body, and an optional footer.
- **Zebra Striping:** Lists must utilize alternating background colors (e.g., `#F5F5F5` and `#EBEBEB`) to improve legibility in dense data views.
- **Isometric Safe Zone:** The main viewport is reserved for the isometric game world, while UI panels float on the top layer with generous margins from the screen edge.

## Elevation & Depth

Depth is conveyed through **Mechanical Beveling** rather than shadows. 

- **Outer Bevel:** Windows use a 1px white top/left border and a 2px dark-grey/black bottom/right border.
- **Inner Recess:** Input fields and list containers use the inverse (dark top/left, light bottom/right) to appear "sunken" into the window.
- **Stacking:** Active windows are brought to the front. There are no ambient shadows; the only "shadow" used is a solid black 1px offset on buttons and icons to simulate them floating slightly above the surface.

## Shapes

The shape language is strictly **Sharp (0px)**. 

- All corners must be 90-degree angles. 
- Curves are simulated via "stair-stepping" pixel patterns if necessary (e.g., for large circular buttons), but standard UI containers must remain rectangular.
- Strokes are always 1px or 2px in width; avoid fractional pixels at all costs.

## Components

### Buttons
- **Style:** "Chunky" 3D effect.
- **Default State:** Orange background, 1px white top/left inner border, 1px black bottom/right outer border.
- **Pressed State:** Background shifts darker, borders invert to show the button being "pushed" into the UI.

### Windows / Modals
- **Header:** A solid color bar (Teal or Blue) with the title aligned left.
- **Close Button:** A small square in the top-right corner with an "X" pixel icon.
- **Body:** Recessed light grey container with a 1px dark inset border.

### Inventory Slots
- Square containers (e.g., 50x50px) with a 1px border. 
- Use a "selected" state consisting of a high-contrast 2px border (Secondary Orange).

### Lists & Zebra Strips
- Row height: 24px - 30px.
- Text is vertically centered. 
- Right-aligned "Action" buttons (e.g., "Go" or "Place") should be small, pill-shaped (simulated with pixels) or rectangular.

### Input Fields
- Sunken appearance with a white background.
- Typography: 12px Arimo, black text.
- 1px inset shadow border.