---
name: Vaulted
description: A personal game tracker in dark monochrome, where cover art supplies the color.
colors:
  canvas: "#0a0a0a"
  surface: "#0f0f0f"
  raised: "#161616"
  ink: "#f4f4f5"
  muted: "#a1a1aa"
  subtle: "#8b8b94"
  signal-white: "#ffffff"
  signal-white-hover: "#e5e7eb"
  danger: "#f87171"
  warn: "#fbbf24"
  rating-low: "#7f1d1d"
  rating-high: "#14532d"
  rating-low-text: "#f87171"
  rating-high-text: "#4ade80"
  unrated: "#4b5563"
typography:
  wordmark:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "-0.05em"
  title:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 700
    lineHeight: 1.43
    letterSpacing: "-0.025em"
  body:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.43
  note:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.625
  panel-title:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 700
    lineHeight: 1.43
    letterSpacing: "0.2em"
  label:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "10px"
    fontWeight: 700
    lineHeight: 1.5
    letterSpacing: "0.1em"
  field-label:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "10px"
    fontWeight: 900
    lineHeight: 1.5
    letterSpacing: "0.2em"
rounded:
  xs: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
  2xl: "16px"
  3xl: "24px"
  full: "9999px"
spacing:
  gutter-sm: "16px"
  gutter-md: "24px"
  gutter-lg: "40px"
  container: "1280px"
components:
  button-primary:
    backgroundColor: "{colors.signal-white}"
    textColor: "{colors.canvas}"
    typography: "{typography.field-label}"
    rounded: "{rounded.full}"
    padding: "0 20px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.signal-white-hover}"
  button-secondary:
    backgroundColor: "rgb(255 255 255 / 0.05)"
    textColor: "{colors.muted}"
    typography: "{typography.field-label}"
    rounded: "{rounded.full}"
    padding: "0 20px"
    height: "44px"
  button-secondary-hover:
    textColor: "{colors.signal-white}"
  input-field:
    backgroundColor: "rgb(255 255 255 / 0.05)"
    textColor: "{colors.signal-white}"
    typography: "{typography.body}"
    rounded: "{rounded.xl}"
    padding: "12px 16px"
  input-search:
    backgroundColor: "rgb(255 255 255 / 0.05)"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.full}"
    padding: "8px 16px 8px 40px"
    height: "40px"
  chip-status:
    backgroundColor: "rgb(255 255 255 / 0.05)"
    textColor: "{colors.muted}"
    typography: "{typography.field-label}"
    rounded: "{rounded.full}"
    padding: "0 16px"
    height: "40px"
  chip-status-selected:
    backgroundColor: "{colors.signal-white}"
    textColor: "{colors.canvas}"
  tab-status-filter:
    textColor: "{colors.muted}"
    typography: "{typography.label}"
    padding: "0 8px"
    height: "40px"
  tab-status-filter-active:
    textColor: "{colors.signal-white}"
  select-nav:
    backgroundColor: "rgb(255 255 255 / 0.05)"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "0 32px 0 12px"
    height: "40px"
  card-cover:
    backgroundColor: "{colors.raised}"
    rounded: "{rounded.xl}"
  card-list-row:
    backgroundColor: "rgb(255 255 255 / 0.02)"
    rounded: "{rounded.lg}"
    padding: "12px 24px"
  badge-rating:
    textColor: "{colors.signal-white}"
    typography: "{typography.label}"
    rounded: "{rounded.xs}"
    padding: "2px 8px"
  modal-panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.2xl}"
  menu-panel:
    backgroundColor: "{colors.raised}"
    rounded: "{rounded.xl}"
---

# Design System: Vaulted

## Overview

**Creative North Star: "The Dark Shelf"**

Vaulted is a dimly lit shelf where the only color comes from the games on it. The interface is near-black and white, and it stays out of the way: cover art, the Rating scale and the occasional error are the only things allowed to carry hue. Every surface, border and label is built to recede so a row of covers reads as the player's own collection.

The voice of the chrome is small, uppercase and exact. Labels, tabs and buttons are set in tiny capitals with wide letter-spacing, like the spine labels on a shelf, while game titles and Notes stay in plain sentence case so they read as the player's own content. White is the one signal color: the primary action, the selected Status, the active filter tab and the focus ring are all white on dark.

This is a dark product, always. It rejects neon gamer styling (glowing RGB gradients, aggressive peripheral-brand accents) and it rejects light or pastel themes.

**Key Characteristics:**
- Near-black surfaces that step up in tone, separated by faint white hairlines.
- White as the only interface accent; hue belongs to cover art and the Rating scale.
- Tiny uppercase labels with wide tracking for chrome; sentence case for content.
- Pills for actions and choices, soft rectangles for containers.
- Accessible by construction: AA contrast on every text token, 44px hit areas, one visible focus ring.

## Colors

A monochrome dark palette with a single data scale (Rating) as its only built-in color.

### Neutral
- **Canvas** (#0a0a0a): The page background behind everything, and the sub-navigation bar.
- **Surface** (#0f0f0f): The header bar, modal panels, empty-state panels. Contrast for text tokens is measured against this.
- **Raised** (#161616): Menus and the placeholder behind cover art while it loads or when a Game has no cover.
- **Ink** (#f4f4f5): Primary text, about 18:1 on Surface.
- **Muted** (#a1a1aa): Secondary text, Notes, inactive tabs and buttons, about 8:1.
- **Subtle** (#8b8b94): Tertiary text: release years, field labels, placeholders, icons in inputs, about 5.6:1. This is the floor; nothing dimmer may carry text.
- **Translucent whites** (white at 2%, 5%, 10%, 20%, 30%): Fills and hairlines layered over the neutrals. 5% is the standard control fill, 10% the standard border, 5% a quieter divider, 20–30% the hover and focus border.

### Primary
- **Signal White** (#ffffff): The one accent. Primary buttons, selected Status chips, the active filter tab underline, the focus ring and text selection. Hover drops to **Signal White Hover** (#e5e7eb).

### Semantic
- **Danger** (#f87171): Errors, the error banner (at 10% fill with a 30% border) and Delete actions.
- **Warn** (#fbbf24): The Notes character counter when it reaches the 500-character limit. Nowhere else.

### Rating Scale
- **Rating Low → Rating High** (#7f1d1d → #14532d): Badge and selector fills, interpolated linearly in RGB from 0 to 10. White text sits on top.
- **Rating Low Text → Rating High Text** (#f87171 → #4ade80): The same scale lightened for use as text and icon color directly on the dark canvas (list rows).
- **Unrated** (#4b5563): Fill for Not rated; its text form is Muted.

### Named Rules
**The Cover Carries the Color Rule.** The interface never adds a hue of its own. Color on screen comes from cover art, the Rating scale, Danger or Warn. A second brand color in the chrome breaks the shelf.

**The Subtle Floor Rule.** Subtle (#8b8b94) is the dimmest color that may carry text. Anything dimmer is for borders and fills only.

## Typography

**Font:** the system sans-serif stack (`ui-sans-serif, system-ui, sans-serif`, Tailwind's `font-sans`). There is no display or mono face; hierarchy comes from weight, case and tracking, not from a second family. Numerals in Ratings, years and counts use tabular figures.

### Hierarchy
- **Wordmark** (700, 20px on sm and up, 16px on phones, tracking -0.05em, uppercase): The product name in the header, beside the vault door mark. Used once. The name may change; the treatment stays.
- **Title** (700, 14px, tracking -0.025em, sentence case): Game titles on cards and rows, empty-state headings.
- **Body** (400, 14px): Inputs, search, error banner text.
- **Note** (400, 11px, line-height 1.625, Muted): Notes on cards and rows.
- **Panel Title** (700, 14px, tracking 0.2em, uppercase, Muted): Modal headings.
- **Label** (700, 10px, tracking 0.1em, uppercase): Buttons, menu items, select text, release years, Rating values. The Status filter tabs use the same size and tracking at 600 weight, in sentence case.
- **Field Label** (900, 10px, tracking 0.2em, uppercase, Subtle): Form field labels and primary button text.

### Named Rules
**The Spine Label Rule.** Interface chrome speaks in small uppercase with wide tracking; the player's content (titles, Notes, search text) stays in sentence case. Never set a game title in uppercase.

## Layout

- **Container:** centered, max width 1280px, side gutters of 16px on phones, 24px from 640px, 40px from 1024px.
- **Minimum width:** 375px on `html`, `body` and the app root. Below that the page scrolls horizontally rather than collapsing.
- **Chrome:** a sticky stack of the header (logo, centered search from 768px, user menu and Add Game) and the sub-navigation (Status filter tabs on the left; layout toggle, page size and sort on the right). Below 768px the search moves to its own row under the header, and the sub-navigation stacks into two rows.
- **Grid view:** 2 columns on phones (16px gap), 2 columns at 640px (32px gap), 3 at 1024px, 4 at 1280px. Covers are 3:4.
- **List view:** a single column of rows with a 12px gap.
- **Main padding:** 16px top and bottom on phones, 24px at 640px, 40px at 1024px.
- **Breakpoints:** Tailwind defaults, 640 / 768 / 1024 / 1280.

## Elevation & Depth

Depth is tonal. Surfaces step up from Canvas (#0a0a0a) to Surface (#0f0f0f) to Raised (#161616), and translucent white hairlines (5–10%) mark edges. Shadows are rare and reserved for things that float above the page.

**Shadow Vocabulary:**
- **Modal** (`0 24px 80px rgba(0,0,0,0.8)`): Dialog panels, over an 85% black backdrop.
- **Menu** (`0 8px 32px rgba(0,0,0,0.6)`): The user menu dropdown.
- **Badge** (Tailwind `shadow-lg`): The Rating badge, so it stays legible over cover art.
- **Selected ring** (`0 0 0 1px #fff`, with a white border): The selected Rating in the Rating selector.

### Named Rules
**The Float-Only Shadow Rule.** A shadow means the element floats above the page (a modal, a menu) or must stay legible over cover art (the Rating badge). Cards, panels, rows and controls in the page flow use tone and hairlines, never shadow; a grid cover shows hover by lifting 4px and brightening its border.

## Shapes

Two shape families. **Pills** (fully rounded) are for things you press or choose: buttons, Status chips, the search field, the user menu trigger, the round delete button on covers. **Soft rectangles** are for containers, rounded by size: 4px for badges, Rating cells and list thumbnails; 6px for small inline buttons and layout-toggle cells; 8px for list rows, selects and the layout toggle; 12px for cover cards, text inputs and menus; 16px for modal panels; 24px for the empty-state panel.

Borders are 1px translucent white everywhere. The one heavier line is the 2px underline on the active Status filter tab. The logo is the one shape outside both families, the door to a bank vault drawn in black and white only: a round white door in a white frame, six locking bolts bridging the gap between them, and a black wheel handle at the center, an open ring with six spokes. It is 28px on phones and 32px from 640px. The favicon is the same door simplified for 16px, with four bolts, a cross-shaped handle and a black outer edge that keeps it visible on light tab bars.

## Components

### Buttons
Compact, uppercase, pill-shaped.
- **Primary:** white fill, black text, Field Label type, 44px tall in dialogs (40px in the header), 20px side padding. Hover goes to #e5e7eb. Disabled shows 60% white with a not-allowed cursor.
- **Secondary:** 5% white fill, 10% white border, Muted text. Hover lightens the border to 20% and text to white. Disabled drops to 50% opacity.
- **Text actions** (Edit, Delete in list rows, Dismiss on the error banner): no fill, 10px uppercase, at least 40px tall. Edit is underlined Muted, turning white; Delete is Danger at 80%, gaining a 10% Danger fill on hover.
- **Close:** a 44px round icon button, Muted, gaining a 5% white fill on hover.

### Status Chips and Filter Tabs
- **Status selector** (in Add and Edit): a wrapping row of pills, 40px tall (small variant uses a 44px invisible hit area). Unselected is 5% white fill with Muted text; selected inverts to solid white with black text. Exposed with `aria-pressed`.
- **Status filter tabs** (sub-navigation): 10px semibold text with wide tracking, in sentence case (the row's `uppercase` class does not reach the buttons), with a 2px bottom border. Inactive is Muted with a transparent border; active is white text with a white border. The row scrolls horizontally on narrow screens with the scrollbar hidden.

### Inputs and Selects
- **Text field:** 5% white fill, 10% white border, 12px radius, 12px × 16px padding, 14px white text. Focus brightens the border to 30% and shows a 55% white outline.
- **Search field:** a 40px pill with a Subtle search icon inset 14px from the left. It is disabled at 60% opacity when logged out.
- **Nav select** (page size, sort, Year in review, Platform and Genre filters): native `select` styled as an 8px-radius box with 5% fill, uppercase Label text at 85% Ink, and a Subtle chevron.
- **Field labels** sit 12px above the field in Field Label type. Form errors are 12px bold Danger with `role="alert"`.

### Cards
- **Grid cover card:** a 3:4 cover button with a 12px radius, 5% white border (20% on hover), Raised fill behind the image and no shadow. A bottom-up black gradient sits over the art. The Rating badge is pinned top-left and a round delete button top-right. On hover the card lifts 4px, the art scales to 105% over 700ms, and a 50% black veil shows "EDIT". Below the cover: the title, the release year in uppercase Subtle, and Notes in Muted.
- **List row:** an 8px-radius row with 2% white fill (5% on hover) and a 5% border. A 40×48 thumbnail, the title, then the year and a star with the Rating in the Rating text color. Notes are truncated to one line behind a left hairline from 768px. Edit and Delete sit at the end of the row.
- **Without cover art:** the Raised fill shows "NO COVER" in 8px uppercase Subtle.

### Rating Badge and Selector
- **Badge:** a 4px-radius tag, 10px black-weight tabular numerals in white on the Rating fill, with a soft shadow. Not rated reads "NR" on the Unrated fill.
- **Selector:** a grid of 12 cells (NR, then 0–10), 6 columns on phones and 12 from 640px. Each cell is filled with its Rating color at 75% opacity; the selected cell is fully opaque with a white border and ring.

### Navigation and Menus
- **Header:** Surface background with a bottom hairline (10% white). Logo and wordmark on the left, search centered; Recommend a Game, Stats, the username and the primary Add Game button on the right. Recommend a Game shows only its icon below 1280px.
- **Platform and Genre filters:** two nav selects above the Games, in the page rather than the sticky chrome, each shown only when the Collection has something to choose. A Clear text action joins them while either is on. They share a phone's width.
- **User menu:** the username as a pill trigger opens a Raised panel (12px radius, 10% border, Menu shadow) of 44px uppercase items with icons: Profile, Export CSV, Export JSON, Import CSV, Logout. Escape closes it and returns focus.

### Dialogs (Signature)
The modal is the main workspace: Add, Edit, Remove, Import, Profile, Stats, Year in review, Suggest a Game, Recommend a Game and Login all open in it. A Surface panel with a 16px radius, 10% border and Modal shadow sits over an 85% black backdrop. It fades in over 150ms and scales from 98% over 180ms (`cubic-bezier(0.16, 1, 0.3, 1)`). The header row pairs an uppercase Panel Title with the Close button. It traps focus, closes on Escape, locks page scroll and restores focus on close.

### States
- **Empty:** a Surface panel with a 24px radius, a bold Ink heading and a Subtle hint, 96–128px of vertical padding.
- **Loading:** a 32px spinning loader icon in Subtle above a 12px status line.
- **Error banner:** a 12px-radius bar with a 10% Danger fill, 30% Danger border and Danger text, with a Dismiss text action.

## Do's and Don'ts

### Do:
- **Do** keep every screen dark: Canvas (#0a0a0a), Surface (#0f0f0f) and Raised (#161616) are the only backgrounds.
- **Do** use Signal White (#ffffff) as the only interface accent: primary actions, selected states, the active tab, the focus ring.
- **Do** let cover art and the Rating scale supply the color on screen.
- **Do** set chrome labels in 10px uppercase with 0.1em tracking (0.2em for field labels and panel titles), and keep game titles and Notes in sentence case.
- **Do** separate surfaces with 1px translucent white borders (5–10%) rather than shadows.
- **Do** give every control a hit area of at least 44×44, using `.hit-44` when the visible control is smaller.
- **Do** keep text at Subtle (#8b8b94) or brighter so it passes WCAG AA on Surface.
- **Do** rely on the single global focus ring (2px white, 2px offset) and keep it visible.
- **Do** keep secondary card actions visible on touch screens; use `.reveal-on-hover` so they hide only on devices that can hover.

### Don't:
- **Don't** use neon gamer styling: no glowing RGB gradients, no neon accents, no aggressive peripheral-brand looks.
- **Don't** add a light mode or pastel surfaces.
- **Don't** introduce a second brand hue in the chrome; Danger (#f87171) and Warn (#fbbf24) are for errors and the Notes limit only.
- **Don't** put shadows on in-flow panels, rows or controls; shadows are for modals, menus and the Rating badge.
- **Don't** set text in anything dimmer than Subtle (#8b8b94).
- **Don't** set game titles in uppercase.
- **Don't** add motion that ignores `prefers-reduced-motion`; the global rule cuts all animation and transition to near zero.
