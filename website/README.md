# DSD-8 Processor Portfolio

Standalone static website for the **DSD-8 Processor** Digital System Design course project. Plain HTML, CSS and JavaScript: no framework and no build step. All content is kept in sync with the repository README (`DSD8-HAQ/README.md`), which is the source of truth.

## Opening locally

Open `index.html` in any modern browser, or serve the folder (`python -m http.server` inside it) for the closest match to GitHub Pages.

- GSAP and ScrollTrigger load from `cdn.jsdelivr.net` (pinned development flow and hero parallax only), and the fonts from Google Fonts. If they are unreachable, the page still works: scroll reveals use `IntersectionObserver`, the development flow becomes a horizontal scroller, and system fonts are used.
- Scrolling is deliberately native (no smooth-scroll library), content panels have no `backdrop-filter`, and looping animations pause when their region is off screen: these keep mouse-wheel and touchpad scrolling smooth.
- `prefers-reduced-motion` is honoured everywhere: animations are skipped, and every simulator starts in its final state and is stepped by hand.
- The theme follows the system setting until the toggle is used; the choice is stored in `localStorage`.

## Structure

| Path | Contents |
|---|---|
| `index.html` | the page: overview, team, process, architecture, instruction lifecycle, components W1–W11, verification, RSA enclave and W12–W16, silicon, results, bugs, limitations, how to run |
| `css/tokens.css` | colour, type and motion tokens; owner colours (A blue, B orange, C green) and FSM state colours match the README figures |
| `css/base.css`, `layout.css`, `components.css`, `diagrams.css`, `sections.css` | primitives, page layout, shared components, diagrams and waveforms, section-specific visualisations |
| `js/lifecycle.js` | instruction-lifecycle simulator (FSM, datapath, enables, retire line); data from README §5–§7 |
| `js/protocol.js` | secure-channel protocol stepper, correct and wrong key byte (README §8.3) |
| `js/interactive.js` | hero trace, project pipeline, push replay, testbench replay, trace diff, filters, tabs, RSA latency calculator, performance bars, ASIC flow, figure lightbox, copy buttons |
| `js/waveform.js` + `waveforms/W1.json`–`W16.json` | animated component waveforms; `js/waveform-data.js` is the same specs bundled for `file://` use (regenerate it whenever a JSON file changes) |
| `js/scroll.js`, `main.js`, `dialog.js`, `diagrams.js`, `theme.js` | scrolling, reveals and pinned flow; component filter and buttons; team dialog and mobile menu; system-diagram packets; theme |
| `assets/figures/` | Project architecture, protocol, GTKWave, and layout figures |

## Hosting on GitHub Pages

The `main` branch deploys this site automatically using `.github/workflows/pages.yml`. The workflow publishes the site files and excludes this plan and the archived backup. Enable **GitHub Actions** as the Pages build and deployment source in the repository's **Settings → Pages** the first time.

Once deployment completes, visit <https://iraslav.github.io/DSD8-HAQ/>.

## Photo credit

`assets/hero-board.webp` is a Digilent Basys 3 product photograph used for educational course presentation; Digilent is credited in the page footer and `assets/hero-credit.txt`. All other figures are the project's own, from `DSD8-HAQ/doc/`.
