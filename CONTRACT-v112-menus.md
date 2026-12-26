# v112 (Shine): "make the tabs in the menu easier to read"

- **Font.** `--bd` is now `"Hardwood Text"` (vendor/fonts, @font-face in style.css): Jersey 20 (SIL OFL) drawn 1.2x per em, so every old size
  still fits. The font before it drew 5 as S, C as 0 and B as 6. It is one weight on purpose. Anything smaller than 9px uses `--bd` at about
  1.8x the size, never `--hd` (Press Start 2P), which is for headings and big numbers.
- **Bottom bar.** Names are 16px and nearly white. PLAYER carries the number of unspent skill points.
- **Pages.** `subPages(id, [[key, 'LABEL', html], ...])` in ui.js splits a long tab: a row of buttons that sticks under the top bar, and one
  `<section class="subpg" data-sub="id:key">` each. All pages are in the DOM; `HR.UI.reveal(el)` opens the page an element is on (the tutorial
  does it for every step), `HR.UI.openSub('player:career')` opens one by name. Leaving the tab puts it back on its first page.
  PLAYER: ratings, profile, stats, career. TEAM: roster, playbook, coach, history. OFFICE: gm, pay. LEAGUE keeps `leagueSub`, same look (`.snav`).
- A new card goes on the page it belongs to, as one function that returns its HTML.
- Saving shows a small note above the tab bar instead of a button over your name. A failed save is still the big button.
- **Tests** `tests/menus.js [shots folder]`.

## v114: polish pass
- BUILD step: START CAREER stands alone. The clipped EXHIBITION button is gone (it is still on the title screen).
- The save note shows only on the hub with nothing open over it.
- `relMeter` puts the person's name beside the label (`.rel-row.named`), with the bar full width.
- `money(0)` in endorse.js is `$0`.
- All-Star rosters use "D. Quintero" style names.
- Career-code boxes use `.mv-ta`. Close buttons are bigger. The lottery table fits 320px.
