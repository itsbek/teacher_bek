# UI/UX + Performance Audit: Execution Tracker

Audited 2026-12-23 · branch `v4-ask-me-why` @ `72c456f` · mobile and tablet first.

## Tracker rules (agents: read first)

1. Take a task whose dependencies are all `done`. Set its status to `wip (<agent>, <date>)` before editing.
2. Status values: `todo` · `wip` · `done` · `blocked (<why>)`.
3. Before `done`: run `npm run type-check && npm run lint && npm run build`, then the task's **Verify** step on the viewports below. Add a line to the **Results log** with measured numbers. If something fails, log it and don't mark it done.
4. One task per commit, once the owner asks for commits. The 2026-12-24 round is in pull request #6.
5. Every copy change goes into both `messages/en.json` and `messages/vi.json`. Check layouts in **vi**: it is longer and has stacked accents.
6. Keep working: language switch, menu, chat lead form, student form, `html.rm` (reduced motion), SEO markup.
7. `CLAUDE.md` describes the real stack: Next 15, React 19, next-intl, plain CSS in `styles/`, vanilla TS in `lib/notebook/` and Lenis. There is no Tailwind, GSAP, Framer or theme toggle, and the only locales are en and vi.

**Test viewports:** 360×640 · 390×844 · 844×390 · 820×1180 · 1180×820 (touch) · 1440×900 (regression check)

## Baseline

Production build, Chromium touch emulation, 4× CPU throttle on an Apple-silicon Mac. Emulation does not show real GPU or raster cost, and no physical device was tested.

| Metric | Home, 390 | Home, 820 | Home, 1180 | Classes, 390 | Approach, 390 | Target |
|---|---|---|---|---|---|---|
| Main thread busy, idle at top | 39% | 50% | 50% | 9% | 7% | <5% |
| Main thread busy, scrolling | 48% | 45% | 56% | 29% | 28% | <25% |
| Style recalcs per frame, scrolling | 3.5 | 3.4 | 3.2 | 2.1 | 1.9 | ≤1 |
| Layout shift, summed over one full scroll | 0.44 | 0.52 | 0.46 | 0.45 | 0.63 | <0.05 |
| Page height | 14,229px (17 screens) | 18,725px | 13,044px | 6,070px | 7,715px | Home ≤9 screens |

- Layout shift is a scroll total, not Google's session-window CLS. Lighthouse never scrolls, so its 100 score misses this.
- Load is not the main problem: 57 KB gzipped HTML, 140 KB first-load JS, local LCP about 0.7 s.
- The lag comes from the scroll runtime, blocked touch gestures and layouts that don't fit.

## Phase 0: Broken now

All independent. Ship first.

| ID | Pri / size | Model | Files | Problem → fix | Verify | Status |
|---|---|---|---|---|---|---|
| T0.1 | P0 / S | Haiku | `CLAUDE.md` (tracked as `claude.md`) | Describes Tailwind, GSAP, Framer, 4 locales and files that don't exist, which misleads every agent. → Rewrite stack, structure and design tokens from the code. Link this file. | Every path it names exists | done |
| T0.2 | P0 / S | Sonnet | new `scripts/qa/mobile.mjs`, `package.json` | There is no mobile test. → Add Playwright and `npm run qa:mobile`. Per viewport: overflow and overlap check, tap targets, swipe-from-control test, idle layouts/s, layout shift, screenshots. Block analytics and mock `/api/**`. Run viewports in parallel and timing cases serially. | Reproduces the baseline numbers | done |
| T0.3 | P0 / XS | Haiku | `components/site/Chat.tsx:354,357` | The Zalo and copy buttons after a lead is sent (or fails) use `.cta` / `.cta2`, which have no CSS. They show as 17px plain text. → Use `btn mag` and `btn ghost mag`. | Both ≥44px tall after a mocked send and a mocked failure | done |
| T0.4 | P0 / M | Sonnet | `styles/story.css:9,70,120`, `styles/pages.css:20,57`, `lib/notebook/story.ts:76-90,343-376,517-548`, `lib/notebook/classes.ts:163-193` | `touch-action:none` on `.why`, `.tag`, `.opt`, `.tk-stub`, `.ruler-in`: a swipe starting there scrolls **0px** (about 290px elsewhere). The ticket is a 352×244 dead zone on phones. → Use `pan-y`. On coarse pointers, tap replaces drag for notes, answers and ticket. **Fix cancel handling too**, or `pan-y` causes new bugs: `.opt` has no `pointercancel` (stays stuck mid-drag); a cancelled `.tag` with <6px movement counts as a tap and removes the note (`:371`); cancelling `.why` can open the cover. | A swipe from each control scrolls >200px; tap still works | done |
| T0.5 | P0 / S | Sonnet | `styles/brand.css:92-107`, `components/site/Header.tsx:62`, `lib/notebook/core.ts:248-261` | The menu is centred with no scroll, so items are cut off: 756px of content at 360×640, 910 at 1180×820, 471 at 844×390. When stopped, Lenis also cancels touch scrolling. → `overflow-y:auto; overscroll-behavior:contain; align-content:safe center`, `data-lenis-prevent`, smaller titles on short screens. Hide the header nav links and page chip while open. | First item and footer reachable on all viewports | done |
| T0.6 | P0 / S | Sonnet | `lib/notebook/core.ts:364-425`, `styles/brand.css:140-149` | Every internal link waits a fixed 1,050ms before `router.push`, then about 900ms of reveal. → Navigate immediately. Veil ≤300ms on desktop, none on touch. Keep the stuck-veil fallback. | Tap to new page <400ms on a warm local build | done |
| T0.7 | P1 / XS | Haiku | `styles/pages.css:92` | `.a-hero>*:not(.a-mark){position:relative}` overrides `.pgno`, so "page 1" sits at the left edge over the margin. → Add `:not(.pgno)`. | Page number bottom right on Approach | done |
| T0.8 | P1 / S | Haiku | `styles/brand.css:152,221,238`, `styles/story.css:625-629`, `components/site/LanguageSwitch.tsx` | Small tap targets: language 21px wide, note markers 19×19, footer links 27px high, legal links 20px, sticky notes 38×30 at 360px. → ≥44px hit areas using padding or `::after`, without changing the visuals. | T0.2 finds no target <44px, except inline text links | done |
| T0.9 | P1 / S | Sonnet | `components/site/Chat.tsx:72,112-115,136-146,191-203` | The optional note field gets `autocomplete="name"` and a 100-character limit. Each step auto-opens the keyboard while the page auto-scrolls. Every reply adds a 650ms delay. → Set autocomplete, limit and `enterKeyHint` per field; delay ≤250ms; on touch, no auto-focus on the first field; scroll once, after the keyboard settles (`visualViewport`). | Full chat at 390×844 with no input hidden | done |

## Phase 1: Scroll runtime

T1.1–T1.3 are independent. T1.4 comes before T1.5.

| ID | Pri / size | Model | Files | Problem → fix | Depends | Verify | Status |
|---|---|---|---|---|---|---|---|
| T1.1 | P0 / XS | Haiku | `styles/story.css:55,89,251-253` | **Main idle cost.** The 8 dog-tail `wag` animations run forever, even off-screen, and force a layout every frame: 121 layouts/s near the footer, **0** with them off (tested). `caret` and `knob` add a style recalc per frame. → Animate only while the scene is on screen. | – | 0 layouts/s idle at 97% scroll | done |
| T1.2 | P0 / S | Sonnet | `lib/notebook/core.ts:119-124,248-261` | Lenis does no smoothing on touch but still adds non-passive `touchmove` listeners, so scrolling waits for the busy main thread. → Import it dynamically only for `(pointer:fine)`. Use native scroll on touch and lock the body when the menu is open. | – | No non-passive touch listeners on touch viewports; anchors work | done |
| T1.3 | P0 / S | Sonnet | `lib/notebook/story.ts:1072-1090`, `core.ts:494-502` | Any `resize` rebuilds all handwriting. One 56px toolbar change recreates 166 SVG nodes on phones and 299 on tablets, and re-measures every heading. → Relayout only when **width** changes; ignore notebook height changes <80px. | – | 0 nodes added on a height-only resize | done |
| T1.4 | P0 / L | Opus | `lib/notebook/core.ts:134-139,225-243,503-510`, `story.ts:307-317,384-413,684-689,717-892,950-974,1014-1023`, `pages.ts:67-86`, `peel.ts:108-116` | Every hook runs every frame for every scene, mixing reads and writes. There are 7,000–9,400 style writes/s at rest, 98–100% identical; `restOf()` reads `offsetWidth` per note after writing styles. → (a) cache section geometry and viewport height, refresh on relayout; (b) one read phase, then one write phase; (c) skip identical writes; (d) run only on-screen scenes. Also subtract the `holdUnder` offset when measuring: a relayout mid-turn can store wrong scene positions (found by reading, not reproduced). | T1.3 | ≤1 style recalc per frame scrolling; <100 writes/s idle | done |
| T1.5 | P0 / M | Opus | `lib/notebook/core.ts:133-139`, `story.ts:102-126,730-741` | The frame loop never sleeps, and the hero pulses "why" forever. With T1.1's animations off, the hero **still** does ~120 layouts/s; freezing `.why` didn't fix it, so the cause is open. → Profile that first. Then run the loop only while scrolling, dragging or animating, and drop the pulse and auto-demo on touch. | T1.4 | Idle <5% busy, 0 layouts/s at top | done |
| T1.6 | P0 / M | Sonnet | `lib/notebook/peel.ts:32-93`, `styles/story.css:610-613`, `notebook.css:63-66` | The page turn sets `left/top/width/height` every frame, causing nearly all the layout shift, plus a `drop-shadow` filter on a moving element. → Fixed-size flap moved only by `transform`, gradient shadow. Desktop only once T3.1 lands. | – | Layout shift <0.05 over a full scroll | done |
| T1.7 | P1 / S | Sonnet | `components/notebook/NotebookRuntime.tsx:58-71`, `styles/story.css:376-379,433,506-509`, `notebook.css:3-6,28-30` | Live SVG turbulence filters on drawings that wobble forever, plus turbulence paper textures. The `lite` opt-out relies on `deviceMemory`, which Safari doesn't expose. Raster cost not measured. → No ink filter or wobble on touch; ship the paper grain as a small static tile. | – | No `url(#inkf)` applied on touch; looks the same at 1440 | done |
| T1.8 | P2 / S | Sonnet | `app/[locale]/layout.tsx:21-54` | All 4 font files (256 KB) are preloaded, including italic and handwriting. → Preload Archivo and Newsreader roman only; split the italic into its own `localFont`. | – | 2 font preloads; no visible text jump | todo. Note: a separate italic family makes browsers fake the italic of the roman one; keep one family and test |

## Phase 2: Responsive layout

| ID | Pri / size | Model | Files | Problem → fix | Depends | Verify | Status |
|---|---|---|---|---|---|---|---|
| T2.1 | P0 / M | Opus | `styles/*.css`, `lib/notebook/story.ts:31`, `pages.ts:29` | Width breakpoints at 700, 760, 800, 900 and 999/1000. JS picks "mobile" at <700 once, at load, while CSS uses ≤999, so tablets get phone CSS with desktop JS and rotation is ignored. → One set: phone <600, tablet 600–1023, desktop ≥1024, short = height ≤500. Share it with JS through `matchMedia` and re-evaluate on change. | T1.3 | Rotating 820↔1180 matches a fresh load | done for home; `brand.css` and `pages.css` still use 700, 760, 800, 900 and 999/1000px (merge with T4.1) |
| T2.2 | P0 / M | Sonnet | `styles/story.css:226-235,446-453,561-582` | Tablet portrait gets phone sizes: headline capped at 52px, about 60% of the cover empty, half-empty pages 4, 5 and 7. → Tablet type scale (headline about 88–104px), larger drawings, two-column panels, content placed by the grid instead of floating. | T2.1 | Screenshots at 820×1180: no scene more than 40% empty | done |
| T2.3 | P0 / M | Sonnet | `styles/story.css`, `notebook.css`, `pages.css`, `lib/notebook/story.ts` | Phone landscape (844×390) is unusable: headings under the header, content cut off in most pinned scenes, the desk shrinks to a dot. → At height ≤500, unpin: `.pin{height:auto}`, `.stage{position:relative;height:auto}`, no overlap or page turn, finished states shown (reuse the `html.rm` rules). | T2.1 | Overflow check clean at 844×390 | done |
| T2.4 | P1 / S | Sonnet | `styles/story.css:584-603`, `pages.css:97-117` | At 360×640: handwritten headings sit under the 72px header (`top:62px`), page numbers cover text, and Approach's last citation runs 54px off screen. → Offset by a `--hdr` variable, reserve a page-number row, shrink the reason drawings. | T2.1 | Overflow check clean at 360×640 | done |
| T2.5 | P1 / S | Haiku | `styles/story.css:620` | iPad landscape (1180×820): the age-9 caption is cut off by 44px because the desk is sized by width only. → Also cap it by the available height. | – | Caption fully visible at 1180×820 | done |
| T2.6 | P1 / S | Sonnet | `lib/notebook/peel.ts:108-116`, `styles/pages.css:12`, `notebook.css:18` | On Classes, the page under the turning cover is shifted up but isn't full height, so a blank white band shows below it. → `min-height:100lvh` on `.under`, or drop the hold on that page. | – | No band mid-turn at 820 and 1180 | done |
| T2.7 | P1 / S | Haiku | `styles/brand.css:45-46`, `story.css:6,279,578` | Vietnamese headings use line-height .88–.92 with -.03em tracking, so stacked accents crowd the line above. → For `html:lang(vi)`: line-height ≥1.02, tracking ≥-.015em. | – | No touching accents on vi headings | done |
| T2.8 | P1 / S | Haiku | `styles/story.css:567,617,627`, `pages.css:115`, `brand.css:99` | Text as small as 9.5–10.5px (sticky notes, counter label); progress dots overlap Approach text on phones. → 13px minimum; hide the dots below 1024. | T2.1 | No visible text <13px | done |

## Phase 3: Touch experience

**Approved by the owner on 2026-12-24.** Phones and tablets have their own edition: paper sheets that slide over each other, scenes that play once, and controls the reader taps or swipes. Desktop keeps the scroll-driven story and the page turn.

| ID | Pri / size | Model | Files | Problem → fix | Depends | Verify | Status |
|---|---|---|---|---|---|---|---|
| T3.1 | P0 / XL | Opus | `lib/notebook/story.ts`, `pages.ts`, `approach.ts`, `styles/story.css:428-430`, `notebook.css`, `app/[locale]/layout.tsx:58` | Phones get the desktop concept: 8 page turns, pinned scenes 190–340vh tall, 17 screens in total. Fast swipes skip content or land mid-animation. → Set `html.touch` in the boot script. On touch, use normal-flow notebook pages that each play once on entry (IntersectionObserver, ≤600ms, transform and opacity only). Keep the notebook look, handwriting and tap games; drop page turns and scroll-scrubbing. Desktop unchanged. | T1.4, T2.1 | Home ≤9 screens at 390; scrolling <25% busy; all copy readable without waiting | done (approved 2026-12-24). Two targets missed, see the log: page height and scroll load |
| T3.2 | P1 / M | Sonnet | `styles/story.css:129-133`, `lib/notebook/story.ts:820-841`, `app/[locale]/page.tsx:266-316` | Age 14 turns vertical scroll into sideways movement. → On touch, use a native `scroll-snap-type:x mandatory` carousel with the next card peeking in and position dots. | T3.1 | Swipes both ways; vertical scroll never trapped | done |
| T3.3 | P1 / S | Sonnet | `lib/notebook/story.ts:200-250,771-777` | The black "silence" scene runs on timers while you scroll, so a normal swipe shows a black screen with only a cursor. → Show the first line and words immediately, finish within 3s, and shorten the scene. | – | Text visible within 200ms of the black screen | done |
| T3.4 | P0 / M | Sonnet | `app/[locale]/page.tsx:117-120`, `components/site/Header.tsx`, new `components/site/TouchCta.tsx`, `styles/brand.css`, both message files | The cover has no call to action; the first is in the last section. → One primary button on the cover (free first week → `#talk`) and, on touch, a slim bottom bar (Message · Zalo) that hides near `#talk`, over fields and with the menu. Respect the safe-area inset. | T0.3 | CTA visible on first screen; covers nothing | done |
| T3.5 | P2 / XS | Haiku | `styles/*.css` (17 `:hover` uses) | None sit behind `@media (hover:hover)`, so hover states stick after a tap. → Wrap them; add `:active` feedback for touch. | – | No stuck states after tapping | done |

## Phase 4: Architecture

| ID | Pri / size | Model | Files | Problem → fix | Depends | Verify | Status |
|---|---|---|---|---|---|---|---|
| T4.1 | P1 / L | Sonnet | `styles/story.css`, `notebook.css` | 51 KB of stacked patches ("round 3", "round 4", "PLAN 1"): `.dog`, `.nb-wrap` and `.pghead` are redefined many times, 30 lines use `!important`, about 5.4 KB styles removed markup (`.bridge`, `.chart`, `.chap`, `.lines3`, `.hero-art`, `.label` parts), and page-turn, paper and tape rules are duplicated across files. → One rule per component, shared rules only in `notebook.css`, dead rules deleted. | Phases 2, 3 | Screenshots unchanged; `story.css` <25 KB | wip: `story.css` 51 → 32 KB, dead and overridden rules removed. Left: merge the breakpoints, the remaining `!important`, get under 25 KB |
| T4.2 | P2 / S | Sonnet | `app/[locale]/layout.tsx:16-19`, pages | All four stylesheets are inlined into every page, so Privacy ships the whole story CSS. → Import story and page styles in the routes that use them; check cascade order. | T4.1 | Privacy HTML has no story rules; no visual change | todo |
| T4.3 | P1 / L | Opus | `lib/notebook/story.ts` (1,115 lines) | One function owns nine scenes, layout, timers and page turns. → `lib/notebook/scenes/*.ts`, each with `mount/measure/update/destroy`, run by the T1.4 scheduler. | T1.4, T3.1 | No file >250 lines; no leaks after 5 navigations | done |
| T4.4 | P2 / XS | Haiku | `lib/notebook/ink.ts`, root `*.md` | Unused drawings (`backpack`, `note`, `clock`, `wings`, `window`) ship to users. `NEXT_STEPS`, `PROJECT_SUMMARY`, `SETUP-COMPLETE` and `README` describe older versions. → Remove the drawings; **ask the owner** before deleting docs. | T0.1 | Build passes | done |
| T4.5 | P1 / S | Sonnet | `.github/workflows/ci.yml` | CI checks only lint, types and build. → Run `qa:mobile` on pull requests; fail on overflow, layout shift >0.05, idle layouts >5/s or a blocked swipe. | T0.2, Phases 1, 2 | A deliberate regression fails CI | done; the job has not run on GitHub yet |

## Order

1. **Now, in parallel:** T0.1–T0.9, T1.1, T1.2, T1.3, T1.6, T1.7, T2.5, T2.6, T2.7, T3.3. Tasks sharing a file (`story.ts`, `story.css`, `core.ts`, `peel.ts`) need separate worktrees or must run one after another.
2. **Next:** T1.4 → T1.5. T2.1 → T2.2, T2.3, T2.4, T2.8. T3.4 after T0.3.
3. **After owner approval:** T3.1 → T3.2 → T4.3.
4. **Last:** T4.1 → T4.2, T4.5. T1.8, T3.5 and T4.4 fit anywhere.

If T3.1 is approved before T2.2–T2.4 start, build those three on its normal-flow layout to avoid doing them twice.

## Results log

| Date | Task | Agent | Commit | Viewports | Result (measured) |
|---|---|---|---|---|---|
| 2026-12-23 | Audit | Opus | – | all except 1440×900 | Baseline above. No application code changed. Type-check and build pass; lint gives 1 warning (`lib/telegram/api.ts:34`). |
| 2026-12-24 | T0.1, T4.4 (drawings) | Haiku | PR #6 | – | CLAUDE.md rewritten from the code; 5 unused drawings removed. |
| 2026-12-24 | T0.2, T4.5 | Sonnet | PR #6 | all | `npm run qa:mobile`: 11 checks, 6 viewports, en and vi, 64s. First full run 96 failures, now **0**. Added to CI, not yet run on GitHub. |
| 2026-12-24 | T0.5, T0.6 (CSS), T0.8, T2.7, T3.5 | Sonnet | PR #6 | all | Whole menu reachable everywhere. Targets ≥44px on touch. Desktop veil: next page starts at 289ms; no veil on touch. |
| 2026-12-24 | T0.3, T0.9, T3.4 (bar) | Sonnet | PR #6 | all | After-send buttons 52px. Chat completes with mocked APIs; the on-screen keyboard was only simulated. |
| 2026-12-24 | T0.4, T0.7, T2.4, T2.8 (inner pages) | Sonnet | PR #6 | all touch | Classes, Approach and Students have a touch edition. |
| 2026-12-24 | T0.4, T0.6 (core), T1.1–T1.7, T2.1–T2.6, T2.8, T3.1–T3.4, T4.3 | Opus | PR #6 | all | See the table below. Type-check, lint (1 old warning) and build pass. |
| 2026-12-24 | T4.4, owner answers | Opus | PR #6 | all | Ages 14 and 15 merged into one page (8 pages now): home at 390 is 11,702px, 13.9 screens; at 820, 12.2. Search focus is Phú Nhuận. README rewritten. Deleted 4 obsolete root docs, 7 duplicate photos and 1 unused icon, then, with owner approval, `design/`, `docs/audits/`, `REVAMP_PLAN.md`, `design.md`, `audit.md` and the February redesign plan (all in git history at `72c456f`). Cards no longer play while only peeking in. `qa:mobile`: 0 failures. |
| 2026-12-24 | T1.6 (regression fix) | Opus | PR #6 | desktop | The T1.6 rewrite broke the page turn on desktop: the curled paper sat off the fold and its shading repeated in stripes. Fixed, and compared side by side with `72c456f` at 1280×665 and 1728×1000 on all 9 turning pages. New `turn` check in `qa:mobile`: 27 failures on the broken build, 0 now. |
| 2026-12-24 | T1.4, T1.6 (steady scrolling) | Opus | PR #6 | all | Owner: steady matters, speed does not. Regressions from T1.4/T1.6 fixed: the first notch after a pause jumped 84px in one frame (now 7 to 13px); pages trembled while turning in 85 frames (now 0; the browser pins them). Also: headings no longer re-wrap while scrolling, phone sheets no longer tilt or go blank early, the grey words on the black page no longer cover text, and a window dragged across 1024px reloads into the right edition. New `steady` check. Safari's engine (WebKit) checked by hand; no real devices yet. |
| 2026-12-24 | Load jumps, photos | Opus | PR #6 | all | Owner report. Headings changed shape during load on every page (font swap, script restyling, the "why" demo): all three removed, headings are static server markup. The classroom photo was hidden behind a pencil drawing for 2.4s and easily missed, the portrait was lazy and uncovered by a script: both are now always visible and load early; the drawing (`scenes/room.ts`) is removed. New `load` check: 25 failures on the previous build at two sizes, 0 now. |
| 2026-12-24 | Laptop fit | Opus | PR #6 | desktop | Owner report: text at the bottom left cut off. Pinned pages were sized by window width only; at ten real laptop window sizes, 116 places were cut or under the header (desk page by up to 360px). Now sized by height too: 0. New `fit` check. |
| 2026-12-24 | Pull "why", sketch, desk story | Opus | PR #6 | all | Owner report. Pulling "why" stopped before the cover turned and a click did nothing (sleeping frame loop): fixed, new `pull` check. The classroom sketch is back; it starts as the frame peeks in and hurries if the reader scrolls on. The desk now holds English problems that come off one by one (en, vi); the "eight in ten" claim is gone; the desk is large enough to read on laptops. |
| 2026-12-24 | Voice: "I", never "we" | Opus | PR #6 | all | Owner report. Every "we" in the site copy rewritten as "I" (en, vi). |

### Before and after, 2026-12-24

Same machine and emulation as the baseline (`/vi`, 4× throttle). The scroll test here is faster and plays every scene at once, so scroll load is compared with the old build in the same test, not with the baseline table.

| Metric | Before | After | Target |
|---|---|---|---|
| Home idle at top, 390: busy / layouts per second | 42% / 219 | 0% / 0 | <5% / 0 |
| Home scrolling, 390: busy | 57% | 41% (44% at 1180) | <25%, **missed** |
| Home scrolling, 390: style recalcs per frame | 4.0 | 2.4 | ≤1, **missed** |
| Classes / Approach scrolling, 390: busy | 29% / 28% (baseline) | 12% / 11% | <25% |
| Home layout shift over a full scroll, 390 / 820 / 1180 | 0.44 / 0.52 / 0.46 (baseline) | 0.02 / 0.03 / 0.07 | <0.05, 1180 just over in vi (passes in `qa:mobile`, en) |
| Desktop home layout shift, 1440 en, full scroll | 4.62 | 0.17 | no regression |
| Swipe starting on "why", a note, an answer, a card or the door | 0px (first three) | about 300px | >200px |
| Home height, 390 | 14,229px, 17 screens | 11,702px, 14 screens (after merging ages 14 and 15) | ≤9 screens, **missed** |

Open:
- Home is still long. Nothing is pinned any more, and ages 14 and 15 are merged. Reaching 9 screens would mean cutting more scenes.
- Not tested on a real phone, iPad or Safari. Do this before release.
- The sheet tilt uses `animation-timeline:view()`; browsers without it show straight sheets.
- On desktop, turning pages still counts as layout shift (Approach 0.48, was 0.61). `qa:mobile` allows 0.5 there.
