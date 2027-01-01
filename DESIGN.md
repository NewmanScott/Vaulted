---
name: Vaulted
description: A personal game tracker laid out as a wall of game covers on dark blue-grey, with one blue accent.
colors:
  canvas: "#14161b"
  surface: "#1e2128"
  line: "#262a33"
  edge: "#6c7484"
  ink: "#eef0f4"
  control: "#c3c8d2"
  muted: "#9aa1ae"
  accent: "#4f8cff"
  accent-ink: "#07132b"
  danger: "#f87171"
  warn: "#fbbf24"
  playing: "#4f8cff"
  complete: "#3fbf7f"
  backlog: "#8b93a3"
  dropped: "#e0655f"
  rating-low: "#7f1d1d"
  rating-high: "#14532d"
  unrated: "#4b5563"
typography:
  main-figure:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "44px"
    fontWeight: 600
    lineHeight: 1.1
  title-name:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 600
    lineHeight: 1.25
  headline:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: 1.4
  dialog-title:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.4
  title:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.45
  body:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
  secondary:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
  field-label:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.45
rounded:
  lg: "8px"
  xl: "12px"
  full: "9999px"
spacing:
  gutter-sm: "16px"
  gutter-md: "24px"
  gutter-lg: "40px"
  grid-column: "20px"
  grid-row: "28px"
  content: "1280px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    typography: "{typography.title}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "rgb(79 140 255 / 0.9)"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.control}"
    typography: "{typography.title}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "{colors.line}"
    textColor: "{colors.ink}"
  button-destructive:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.canvas}"
    typography: "{typography.title}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "44px"
  button-destructive-hover:
    backgroundColor: "rgb(248 113 113 / 0.9)"
  button-quiet:
    textColor: "{colors.control}"
    typography: "{typography.title}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "44px"
  button-quiet-hover:
    backgroundColor: "{colors.line}"
    textColor: "{colors.ink}"
  choice:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.control}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "44px"
  choice-selected:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
  tab:
    textColor: "{colors.control}"
    padding: "0 4px"
    height: "44px"
  tab-selected:
    textColor: "{colors.ink}"
  field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "10px 12px"
    height: "44px"
  menu-panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.xl}"
    padding: "6px"
  menu-item:
    textColor: "{colors.control}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "44px"
  cover:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
  dialog-panel:
    backgroundColor: "{colors.canvas}"
    rounded: "{rounded.xl}"
  import-tile:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "14px 16px"
---

# Design System: Vaulted

## Overview

**Creative North Star: "The Poster Wall"**

Vaulted is a wall of game covers. The covers are large, evenly hung and unframed, and they are the first thing a player sees. Everything around them is a quiet dark blue-grey that stays out of the way.

The controls are calm and plain: one button shape, one field, one dialog, all in sentence case. A single blue marks what to press, what is chosen and where the keyboard is. Status has four small colors of its own, always next to its name.

This is a dark product, always. It rejects neon gamer styling (glowing RGB gradients, aggressive peripheral-brand accents) and it rejects light or pastel themes.

**Key Characteristics:**
- Large 3:4 covers with no box around them; the title and one line of facts sit below.
- Dark blue-grey surfaces separated by thin hairlines.
- One blue accent, for primary actions, selected states and focus.
- One font, four sizes plus two for a title's name and a page's main figure, sentence case everywhere.
- Every control is at least 44px to the finger and shows a visible focus ring.

## Colors

A dark blue-grey palette with one blue accent, four Status colors and one Rating scale. All of it is defined once, in the `@theme` block of `src/index.css`, except the Rating scale, which is in `src/lib/rating.ts`.

### Primary
- **Accent** (#4f8cff): Primary buttons, the selected choice, tab underline and page number, the focus ring, and text selection. Text on it is **Accent Ink** (#07132b), 5.7:1.

### Neutral
- **Canvas** (#14161b): The page, and the inside of dialogs.
- **Surface** (#1e2128): Controls, menus, the tiles in Import, toasts, and the space a cover or Screenshot fills.
- **Line** (#262a33): Hairlines between things, the fill of a hovered control, and the empty part of a bar.
- **Edge** (#6c7484): The border of a field, and the outline of a column by Rating. At 3.9:1 on Canvas and 3.4:1 on Surface, it keeps an empty field visible.
- **Ink** (#eef0f4): Primary text, 15.9:1 on Canvas.
- **Control** (#c3c8d2): Text on unselected controls and navigation, and the filled part of a bar that has no Status and the columns by month and by decade. Ink and Muted draw the lines by month.
- **Muted** (#9aa1ae): Secondary text, field labels, placeholders and icons, 7:1 on Canvas. Nothing dimmer may carry text.

### Status
- **Playing** (#4f8cff), **Complete** (#3fbf7f), **Backlog** (#8b93a3), **Dropped** (#e0655f): The dot beside a Status name and the bars by Status, one split bar in Stats and on a Title page. Playing shares its blue with Accent.

### Semantic
- **Danger** (#f87171): Error text, the error banner (10% fill, 30% border), the Remove action, and the fill of destructive buttons with Canvas text on it.
- **Warn** (#fbbf24): The Notes counter at the 500-character limit in Edit, and past it in Import. Nowhere else.

### Rating Scale
- **Rating Low to Rating High** (#7f1d1d to #14532d): The cells of the Rating picker, the Rating on each Game in the Collection and the columns by Rating and average Ratings in Stats, blended evenly from 0 to 10. Ink on it is at least 7.9:1. **Unrated** (#4b5563) fills the picker's Not rated cell.

### Named Rules
**The One Blue Rule.** Accent marks a primary action, a selected state or focus. It never decorates.

**The Named Status Rule.** A Status color marks Status only, and always sits beside the Status name. Color alone never says it.

**The Behind-the-Number Rule.** A Rating color is always the fill behind its number, in Ink, or the fill of the column above that number. It is too dark to be text on Canvas, and color alone never gives the Rating. A Game without one says "Not rated" in Muted, with no fill. On a card, hover brightens the fill by 25%. In dialogs other than the picker a Rating is a plain number.

## Typography

**Font:** Inter, served by the app itself, with the system sans-serif as fallback. There is no second family: hierarchy comes from size, weight and the step from Ink to Muted. Numbers use tabular figures.

### Hierarchy
- **Main Figure** (600, 44px, line-height 1.1): The one figure a page leads with, such as the average Rating on a Title page or the total Games in Stats.
- **Title Name** (600, 28px, line-height 1.25): The title's name on its Title page.
- **Headline** (600, 20px, line-height 1.4): The wordmark, and the figures on the Stats page and in the tiles in Import.
- **Dialog Title** (600, 16px, line-height 1.4): Dialog titles, empty-page headings and the headings of the parts of the Stats page, and of All players and Similar titles on a Title page.
- **Title** (600, 14px, line-height 1.45): Game titles and button text. Tabs, choices and menu items use the same size at 500.
- **Body** (400, 14px, line-height 1.45): Field text and messages.
- **Secondary** (400, 13px, line-height 1.45): Status, Rating, release year or date, Notes in the list, hints and tables, usually in Muted. A number on a Rating color is 600 in Ink.
- **Field Label** (500, 13px, line-height 1.45): Labels above fields and headings of groups inside a dialog or a part of the Stats page, in Muted. So is Your Collection, above the total.

### Named Rules
**The Sentence Case Rule.** All text is in sentence case with normal letter spacing. Glossary terms may keep their capital, as in Game and Backlog. The one uppercase letter is the initial in the account button.

**The Four Sizes Rule.** 13, 14, 16 and 20px are the text sizes. Two more have one use each: 28px for a title's name on its Title page, and 44px for the main figure on a page, at most one. The theme removes Tailwind's others.

## Layout

- **Content width:** 1280px at most, centered, with side gutters of 16px on phones, 24px from 640px and 40px from 1024px.
- **Minimum width:** 375px. Below that the page scrolls sideways.
- **Header:** the logo, search, Recommend, Stats, the account menu and Add Game in one row, with a hairline under it. It scrolls away with the page. Below 768px search has its own row, and Add Game is only its icon below 640px. Recommend shows only its icon below 1280px, and Stats below 640px and from 768px to 1023px.
- **Filter row:** 60px tall on phones and 72px from 768px. Status tabs are on the left; Platform, Genre, Sort, the grid and list switch and the View menu are on the right. What doesn't fit moves into the View menu: Platform and Genre below 1280px, Sort and the layout switch below 768px. On a phone the tabs scroll sideways and fade at the cut edge.
- **Grid:** 2 columns, then 3 from 640px, 4 from 1024px and 5 from 1280px. Rows are 28px apart; columns are 16px apart on phones and 20px from 640px. Every page size (10, 50 or 100 Games) fills complete rows of 5.
- **List:** rows divided by hairlines, with 12px of padding above and below.
- **Title page:** takes the place of the Collection, without the search, filter row and page controls. From 1024px it has three columns: what the title is, what it looks like, and the decision. The left one is 200px wide, and 240px from 1280px, with the cover, then Developer, Publisher, Genres and available platforms. The middle one takes the rest, with the name, release date, Summary, Screenshots and Similar titles. The right one is 260px wide, and 300px from 1280px, with the Add choices, then All players, which is at the top when the title is in the Collection. The columns are 32px apart, and 40px from 1280px. Below 1024px everything but the cover is in one column, in this order: name, release date and Summary, the Add choices, the facts, the Screenshots, All players, and the Similar titles. It sits beside a 240px cover from 640px, and under a 176px one on phones. Tab and screen readers go down each column in turn.
- **Stats:** takes the place of the Collection in the same way, at the full content width. From 1024px it is a board of three columns, divided by hairlines from top to bottom and with one above and below it. The left one is 240px wide, and 300px from 1280px, with Your Collection, then Release decades. The middle one takes the rest, with Your Ratings, Platforms and Genres. The right one is 260px wide, and 300px from 1280px, with Waiting longest, Your year, and Added and finished. In a column each part has a hairline above it that meets the column's edges, and 24px between its content and the lines between columns. Columns can end at different heights. Below 1024px everything is in one column in the same order, with a hairline above each part. Tab and screen readers go down each column in turn.
- **Page controls:** a bar at the end of the page, with the count on the left and page numbers in the center. They stack on a phone.
- **Breakpoints:** 640, 768, 1024 and 1280px (Tailwind's defaults). In Edit, the two dates sit side by side from 420px.

## Elevation & Depth

The page is flat. Depth comes from the step between Canvas and Surface and from hairlines. One shadow marks what floats.

**Shadow Vocabulary:**
- **Float** (`0 12px 40px rgb(0 0 0 / 0.5)`): Menus, popovers, dialogs and toasts.

Dialogs also dim the page behind them with 70% black.

### Named Rules
**The Float-Only Shadow Rule.** A shadow means the element floats above the page. Covers, rows, tiles and controls never have one.

## Shapes

Corners are 8px on controls, covers, Screenshots, tiles and banners, and 12px on what floats: dialogs, menus and toasts. Columns have 4px corners at the top only, and the Ratings under them and average Ratings by Platform and Genre 4px all round. Full rounding is only for Status dots, the filters-on dot, bars and the account initial. No button is a pill.

Borders are 1px: Line for controls and panels, Edge for fields and the columns by Rating. Covers have none. The selected tab has a 2px Accent underline.

Icons are Lucide outlines, 16px in most controls and 20px in a dialog's Close. The star beside a Rating in the list is filled.

The logo is the door of a bank vault: a round Ink door in an Ink frame, six locking bolts between them, and a wheel handle cut out in Canvas. It is 28px on phones and 32px from 640px. The tab icon is the same door simplified for 16px, with four bolts, a cross-shaped handle, and a Canvas edge that keeps it visible on light tab bars. The logo never uses Accent.

## Components

The shared styles are in `src/components/controlStyles.ts`, and the dialog parts in `src/components/Modal.tsx`. Use them; don't restyle a control in place.

### Buttons
One shape: 44px tall, 8px corners, 16px side padding, 14px semibold text.
- **Primary:** Accent fill, Accent Ink text. Hover is Accent at 90%. One per dialog; on the page, Add Game, the way out of an empty page (Stats included), and Add to Collection on a Title page.
- **Secondary:** Surface fill, Line border, Control text. Hover fills with Line and turns the text Ink.
- **Destructive:** Danger fill, Canvas text. Only in the dialog or prompt that confirms the loss.
- **Quiet:** no fill or border, 12px side padding. For actions in a bar, row, banner or toast, for Close, and for Show more under a cut text. Remove in the list is quiet with Danger text.
- **Disabled:** 50% opacity and a not-allowed cursor. Page arrows dim to 30%. A button that must keep focus while it works uses `aria-disabled`, which looks the same.

### Choices and Tabs
- **Choice:** one of a set, such as a Status, a layout or a page size. Unselected looks like a secondary button at medium weight; selected fills with Accent. Exposed with `aria-pressed`.
- **Tab:** text over a 2px underline, for the Status filters and for Login and Create account. Selected is Ink text with an Accent underline. Exposed with `aria-pressed`.

### Fields
- **Text field, dropdown, date and text area:** Surface fill, 1px Edge border, 8px corners, 44px tall, Ink text and Muted placeholder. Hover turns the border Muted. Focus turns it Accent and adds the focus ring against the edge. Disabled is 60% opacity.
- **Search:** the same field with a search icon on the left. In the header, a `/` key hint shows on the right while it is empty and unfocused, on devices that can hover.
- **Label:** 6px above the field.
- **Error:** 13px medium Danger text with `role="alert"`, scrolled into view when it appears.

### Covers and Cards
- **Grid card:** a 3:4 cover, then the title on up to two lines, then one line with Status on the left and Rating on the right, on its color from the Rating scale. That line sits at the bottom, so it lines up along a row. There is no box around the card. Hover brightens the cover by 10%. The cover is a link to the Title page, in the list too.
- **Edit and Remove:** small icon buttons in the cover's top left and top right corners, on 90% Canvas. They wait for hover or keyboard focus, and always show on touch screens.
- **List row:** a 48 by 64px cover, the title, then release year, Status and a star with the Rating, on its color. Notes take one line. Edit and Remove are quiet buttons at the end, shown the same way as on a grid card.
- **No cover:** a crossed-out picture icon in Muted on Surface, at the same size as a cover. Large ones also say "No cover".

### Title page
- **Back to Collection:** a quiet link above the cover.
- **For a Game:** no action, and none of the player's own Status or Rating, since the page says the same to everyone. Edit is on the Game's card.
- **Add:** for any other title, the four Statuses as choices and a primary Add to Collection button. From 1024px the Statuses are two to a row and the button is as wide as the column; below that the section is between two hairlines.
- **Release date:** 13px Muted text under the name, written in full, such as May 19, 2015. When the Catalog knows less it is May 2015, Q2 2015 or 2015, and it is the year when the Catalog can't be reached.
- **Summary:** 14px Ink text under the release date, at most 512px wide. A long one is cut to three lines, so on a phone the Statuses under it still fit on the screen, with a quiet Show more button under it that turns into Show less. A title without one leaves no gap.
- **Facts:** a field label over 14px Ink text. A fact the Catalog doesn't have is left out, label included.
- **Screenshots:** up to six 16:9 pictures with 8px corners on Surface: the first as wide as the column, and the others in a strip of five places below it, 8px apart. With only one there is no strip. They have no visible heading. Hover brightens one by 10%, as on a cover. Each holds its space while it loads, and shows the crossed-out picture icon if it can't. A title without any leaves the section out.
- **Open Screenshot:** a dialog at most 1024px wide, titled with its place, such as Screenshot 2 of 6. The whole picture fits on the screen, on Surface, with no padding around it. Previous and Next are secondary buttons in the footer, and the left and right arrow keys do the same; after the last comes the first. One that can't be loaded says so in 14px Muted text.
- **All players:** a 16px heading, the average Rating as a 44px figure with "out of 10" and the number of Ratings beside it in Muted, then one bar split by Status as in Stats, with the four Statuses and their counts two to a row, at most 448px wide. A hairline divides it from what is above it in its column. Too few Ratings for an average, or no player with the title, is said in 14px Muted text.
- **Similar titles:** last in their column, under a 16px heading, and a hairline below 1024px, up to six 3:4 covers, three to a row and six from 1280px, 12px apart. Each has its name under it, 14px at 600 on up to two lines, and both are one link to its Title page. Hover brightens the cover by 10%. They come in after the rest of the page, with nothing in their place until then, and the section is left out when there are none or they can't be loaded. Nothing marks the ones in the Collection.
- **Nothing to show:** an unknown title, or a Catalog that can't be reached, gets a 16px heading and a Muted hint like an empty page, with Try again when that could help.

### Status and Rating
- **Status menu:** the dot and name on a card open a menu of the four Statuses, with a check on the current one.
- **Rating picker:** two rows of six cells, NR and then 0 to 10, each 44px tall and filled from the Rating scale. Unselected cells are at 75% opacity. The selected cell is full strength with an Accent ring set off by a Canvas gap. It is the same in Edit and in the popover on a card.

### Menus
A Surface panel with 12px corners, a Line border, 6px of padding and the Float shadow. Items are 44px tall and fill with Line on hover and focus. Escape closes a menu and returns focus to what opened it; tabbing out closes it too.

### Dialogs
A Canvas panel with 12px corners, a Line border and the Float shadow, at most 90% of the screen's height. Every dialog is a title bar, a body and, when it has actions, a footer, divided by hairlines. Login's tabs and Add Game's search sit in a fixed bar under the title. Only the body scrolls, so the title and actions stay on screen. The main action is last; on a phone the footer's buttons share the width, except in Remove and Delete account, which stack them with Cancel on top. Leaving unsaved work in Edit or Import puts the question in the footer, with the button that stays first. Focus stays inside, Escape closes (except while an account is being deleted, so its outcome is always seen), and focus returns to where it was.

### Stats
- **Header link:** looks like the quiet buttons beside it, but is a link, so it can open in a new tab.
- **Top of the page:** Back to Collection as on a Title page, then the board.
- **Your Collection:** a field label as the heading, the total as a 44px figure with "Games" beside it at 20px, then one bar split between the Statuses that have Games, and each of the four with its dot, its name in Muted and its count in Ink, one to a row from 1024px and wrapping below that. Then the average Rating, the Completion rate and Finished this year, one to a row from 1024px under a hairline, three to a row from 640px and two on phones.
- **Release decades:** a 16px heading and a column for each decade, with a Muted line below that counts the Games with no release year.
- **Your Ratings:** a 16px heading, a Muted line with the average and the number of rated Games, a column for each Rating, and the Top and Bottom Rated in two rows divided by a hairline. Under 5 rated Games, a 14px heading and a Muted hint take the place of the line and columns. Games that are not rated are counted in a Muted line under the columns.
- **Platforms and Genres:** each a 16px heading over a table, with a dropdown for its order beside the heading when it has more than one. By highest average, those with fewer than 3 rated Games come last. A row has the name, a bar in Control with the number of Games, and the average Rating on its color from the Rating scale, with 4px corners. The longest bar is the row with the most Games. The first 5 show, with a secondary button for the rest, and Not set is always last. Notes on how to read them are in Muted below.
- **Waiting longest:** a 16px heading and up to three Games from the Backlog, three to a row from 640px to 1023px and otherwise one: a cover 64px wide, with the title and a Muted line for the wait beside it, all one link to the Title page. With an empty Backlog, a 14px heading and a Muted hint take their place.
- **Your year:** a 16px heading with the year dropdown on the right, up to four figures, four to a row from 640px to 1023px and otherwise two, the months, and the Top Rated in rows divided by hairlines. The fastest and slowest Game have their title below the days, in Muted, as a link at least 44px tall that wraps instead of being cut. When only one Game has both dates, it has one figure, "Only Game timed". When it can't be loaded or no Game counts, a 14px heading and a Muted hint take their place, with Try again after a failed load, and the rest of the page stays.
- **Added and finished:** a 16px heading, a Muted line with the totals, the lines by month, and their numbers in a table that opens below, from a line of 14px Control text with an arrow, at least 44px tall. With nothing added or finished in 12 months, a 14px heading and a Muted hint take their place. Under both this and Your year, a Muted line counts the Complete Games with no Finished date.
- **Nothing to show:** a 16px heading and a Muted hint, as on a Title page: a login is needed, the load failed (with Try again), or the Collection is empty (with a primary Add your first Game).
- **Figure:** a field label over a 20px figure, with no box, and a Muted line below when the figure needs explaining, as Completion rate does.
- **Tile:** the same on a Surface box with a Line ring. Only for the counts at the end of an Import.
- **Bar:** a 4px rounded bar in Control on Line, for Platforms, Genres and import progress. The one split by Status uses the Status colors and is 8px, with 2px gaps, no Line behind it, and rounded only at its ends.
- **Column:** 16px wide on phones and 24px from 640px, except a month from 1024px, which is 16px, on a Line baseline, with 4px corners at the top and its count above it. A month is in Control, named below by three letters from 640px to 1023px and otherwise by one. A decade is in Control too, in a cell up to 64px wide, named "1990s" from 640px to 1023px and otherwise "90s". A Rating is in its color from the Rating scale with an Edge outline, since those colors are too dark to stand out on Canvas, and its number is below on the same color.
- **Lines:** 2px lines on a plot 128px high, between two Line hairlines marked 0 and the highest count. Added is solid in Muted and Finished is dashed in Ink, each named at its end beside a short piece of its line, or in a row above the plot from 1024px. Months are named below as under the columns.
- **Table:** 13px text with hairlines between rows and numbers on the right.

### Messages
- **Toast:** a Surface bar at the bottom center with the Float shadow, an optional action such as Undo, and Dismiss. An error has Danger text and a 30% Danger border.
- **Error banner:** an 8px-corner bar with 10% Danger fill, a 30% Danger border, Danger text and one quiet button.
- **Empty page:** a 32px icon, a 16px heading and a Muted hint, centered on the page with no panel. It has a primary button when there is something to do.
- **Loading:** pulsing Surface shapes where the Games, a title or Stats will be; a spinner with a line of text in dialogs.

### Focus and Motion
- **Focus:** a 2px Accent ring, 2px outside the control, against the edge of a field, or just inside where the container clips.
- **Motion:** color changes take 150ms. A dialog fades in and grows from 98% over 180ms; a toast rises 12px over 240ms. Both use `cubic-bezier(0.16, 1, 0.3, 1)`. With reduced motion on, movement and looping stop and only a dialog's or toast's fade is left.

## Do's and Don'ts

### Do:
- **Do** build with the shared styles in `src/components/controlStyles.ts` and the parts in `src/components/Modal.tsx`.
- **Do** take every color, text size, corner and shadow from the theme in `src/index.css`.
- **Do** keep Accent (#4f8cff) for primary actions, selected states and focus.
- **Do** name the Status wherever its color shows.
- **Do** write everything in sentence case.
- **Do** give every control a hit area of at least 44×44px, using `.hit-44` when it looks smaller.
- **Do** give fields an Edge (#6c7484) border, so an empty one meets 3:1.
- **Do** keep secondary card actions visible on touch screens, using `.reveal-on-hover`.

### Don't:
- **Don't** use neon gamer styling: no glowing gradients, no neon accents, no aggressive peripheral-brand looks.
- **Don't** add a light mode or pastel surfaces.
- **Don't** put a box, border or shadow around a cover.
- **Don't** use all-caps or widely spaced labels.
- **Don't** make a button a pill, or mix corner sizes on controls.
- **Don't** set text in anything dimmer than Muted (#9aa1ae).
- **Don't** use Line (#262a33) as the only edge of a field; at 1.3:1 it can't be seen.
- **Don't** add motion that ignores `prefers-reduced-motion`.
