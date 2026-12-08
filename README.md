# Personal website

A static portfolio template based on https://tenderclaws.com/, with Projects,
Extra, CV, and About navigation. No build or dependencies required.

## Local preview

Run `python3 -m http.server 8080 --bind 127.0.0.1` from this directory, then open
http://localhost:8080.

## Checks

Run `node --test tests/filter.test.cjs` to check filter gestures, keyboard controls,
category tagging, navigation persistence, and project destinations.

## Personalize

- Update the project list in `script.js`. The `small` flag places a project in
  Extra instead of the main Projects view.
- Cards use red, blue, orange, and green placeholders sampled from the supplied
  reference. The palette and per-project colors are defined in `script.js`.
- Each card links to a local project view at `#project/<id>`. Edit the galleries
  and writeups for The Grandest Tour and Day 271 in `index.html`; other details
  use placeholder visuals.
- Each project's `tag` is `film` or `swe`. The centered filter highlights that
  category without hiding or rearranging cards. Hold for the 360ms radial wipe
  to complete before the labels and dragging activate. Releasing early resets
  the wipe. Drag from the center left/right to select, or click anywhere on the
  control to clear. The blue dot shrinks as
  it moves outward and fades away on release; the center stays draggable even
  after selection. Keyboard Left/Right selects; Enter/Space clears.
- Category selection is remembered during page navigation. The filter appears
  only on Projects and Extra, scrolls with the header, and uses a separate row
  on narrow screens. The mobile menu button stays fixed while scrolling.
- `filter.js` owns gesture handling and selection; `script.js` owns page routing.
- The header uses `assets/ratfish-logo.svg`, black by default and its original
  blue (`#6d91cb`) on hover or keyboard focus. Adjust its size in `styles.css`.
- Edit the native CV content in `index.html`. Its Chivo typography and responsive
  layout follow the supplied resume's header, section rules, dates, and bullets.
- Replace `assets/documents/vanTilburgMoritz.pdf` to update the downloadable CV.
- Edit your biography in `index.html`.

The reference typeface is Chivo, served locally from `assets/fonts/chivo-latin.woff2`.
Its SIL Open Font License is included in `assets/fonts/OFL.txt`.
