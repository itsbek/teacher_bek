# Teacher Bek: project context

Read `UIUXaudit.md` (repo root) before changing code. It is the shared task tracker: status, verify steps and the results log.

## The site
- Teacher Bek teaches English to children and teens aged 5–17 in Phú Nhuận, Ho Chi Minh City. Small groups. The first week is free (`messages/en.json`, `site.footer` and `site.menu`).
- Audience: parents of Vietnamese children and teens, and English-speaking visitors. Mobile and tablet are over 66% of users, so they come first.
- Creative direction: "One student's English notebook, age 5 to 17." Paper, ink, handwriting, tape, one blue. Award-level craft, never a template look, but parents must read it with ease. The home page is the story.
- Tone: professional teaching service. Warm and plain. No slang or jokes in site copy.
- Voice: Bek teaches alone. Always "I / me / my" (Vietnamese "mình"), never "we / our / us" ("chúng mình", "chúng tôi") (owner, 2026-12-24).

## Stack (from package.json)
- Next.js 15 (App Router), React 19, TypeScript strict. next-intl 3 with `en` (default) and `vi` only.
- Plain CSS in `styles/`. Animation is a vanilla TypeScript runtime in `lib/notebook/`, with Lenis 1.1.13 for desktop smooth scroll only.
- Fonts via `next/font/local` (files in `public/fonts/`). Zod 4 for validation. `@sentry/nextjs` for errors. GA4 via gtag.
- No Tailwind, GSAP, Framer Motion, shadcn or theme toggle. Dark sections use `[data-tone=dark]`.

## Directory map
```
app/
  layout.tsx                  metadata base only; the <html> shell is in [locale]
  [locale]/layout.tsx         html/body, fonts, BOOT script, CSS imports, GA, NotebookRuntime
  [locale]/page.tsx           home: the story (server markup; StoryRuntime animates it)
  [locale]/classes, approach, students, privacy, terms
  [locale]/opengraph-image.tsx, twitter-image.tsx, not-found.tsx
  api/contact, api/pricing-lead, api/students, api/telegram    route handlers
  robots.ts, sitemap.ts, icon.tsx
components/
  site/        Header, Footer, LanguageSwitch, NavLink, AgeChip, Chat ("Your turn" lead chat),
               StudentNoteForm, LegalPage
  notebook/    NotebookRuntime (core, cursor, veil, progress), StoryRuntime, PageRuntime, Mark
  monitoring/  Analytics (page views), ErrorMonitor (lazy Sentry)
  seo/         schema.ts (JSON-LD nodes), JsonLd
lib/
  notebook/    runtime (below)          leads/    client, guard, handler, submit, sheet, pricing
  students/    notes, guard             telegram/ bot: router, handlers, notify, config
  analytics.ts, seo.ts, og/image.tsx, sentry/
i18n/          routing.ts, request.ts
messages/      en.json, vi.json (keep in sync)
styles/        brand.css, pages.css, story.css, notebook.css, cta.css, touch.css
public/fonts/  Archivo, Newsreader, Patrick Hand (woff2) and OFL licences
docs/v4/       brand.md (brand source), PLAN.md, proto2/ (prototype, reference only)
docs/setup/    leads-setup.md, google-apps-script.gs, phase-0-owner-checklist.md
scripts/       telegram-setup.mjs; qa/mobile.mjs (npm run qa:mobile)
middleware.ts  next-intl routing; serves `/` as `/en` without a redirect
next.config.ts redirects (zh and ru go to en; old blog, community and services URLs), security headers, CSP, Sentry
instrumentation.ts, instrumentation-node.ts   Sentry server setup
```
Root `*.md` files: this one, `UIUXaudit.md` and `README.md`. Older plans and the v3 design system were removed on 2026-12-24; they are in git history (`git show 72c456f:<path>`).

## Notebook runtime (lib/notebook)
- `core.ts` `initCore()` runs once per locale layout (NotebookRuntime). `core.destroy()` removes everything it added. `core.mountPage()` runs on every pathname change.
- Page scripts call `getCore()` in their own effect and return a cleanup. Mounts: `mountStory` (story.ts, home on desktop), `mountTouchStory` (story-touch.ts, home on touch), `mountClasses`, `mountApproach`, `mountPaper` (pages.ts).
- The frame loop sleeps when nothing moves. Anything animated from a hook must call `core.wake(ms)`.
- `core.addHook((y, t) => …)` registers a per-frame hook and returns a remover. Remove it in cleanup. Don't add raw rAF loops.
- `core.enter(el, fn, amount)` runs `fn` once when `el` is on screen. `core.scrollToY(y, seconds)`, `core.sy()` and `core.lenis()` (null on touch) handle scrolling.
- `setVar(el, '--x', v)` in util.ts writes a CSS variable only when it changed. Use it in per-frame code.
- Flags on `core`: `TOUCH`, `RM` (reduced motion), `LITE` (low-end), `FINE` (fine pointer; the custom cursor runs only here, not under `html.rm`).
- Drawings: `ink.ts` exports `INK.<name>()`. Approach fills `.r-ill[data-ill]` by name. Handwriting: `write.ts` and `strokes.ts`. Page turn: `peel.ts`.
- **Desktop edition** (no `html.touch`): Lenis smooth scroll, scroll-scrubbed story, page turns.
- **Touch edition** (`html.touch`): coarse pointer OR width under 1024px. Set before first paint by the BOOT script in `app/[locale]/layout.tsx` and by `applyFlags()` in `core.ts`. Keep `TOUCH_QUERY` in `core.ts` identical to the BOOT query. iPad landscape (1180×820) is touch at a desktop width, so test `html.touch`, not width alone.
- The two home editions share their scenes: `lib/notebook/scenes/*.ts`. A scene exposes `seek(0…1)`; desktop feeds it scroll progress, touch feeds it time. Change a scene there, change choreography in `story.ts` or `story-touch.ts`.
- Touch behaviour: native scroll, no scroll-scrubbing, no page turn. Pages are sticky paper sheets that slide over each other (`--sheet`, resting place in svh; they never tilt), and each scene plays once on entry. Controls use `touch-action:pan-y` and must handle `pointercancel`.
- **Steady before fast (owner, 2026-12-24).** Scrolling must never jump, tremble or flash on any device. Never hold a page in place from a script: pin it with `position:sticky`. On desktop the page under a turning page is pinned by CSS (`.under`, `--turn`, `--len`, `.lay` in `notebook.css`; `TURN` in `peel.ts` is the same number). `qa:mobile --checks=steady,turn` guards this; also look at the page turns full size.
- **Nothing moves by itself (owner, 2026-12-24).** Headings are rendered in their final shape (`OpenEnd`, `.t-open`): never change font width or weight from a script, on load or on scroll. "why" moves only when pulled. Photos are visible by default (CSS) and never lazy; the classroom sketch (`scenes/room.ts`) may cover its photo for under 2 seconds. Fonts use `display: block`. `qa:mobile --checks=load` guards this.
- **Pinned laptop pages are one window high.** Real laptop windows are 585 to 830px high, not 900. Size type and drawings there with `min(…vw, …vh)` ("laptop fit" in `notebook.css`). `qa:mobile --checks=fit` tests ten window sizes.
- The desk scene is about **English problems** being taken off, never about a busy week: these are extra classes, so the copy must not suggest doing less (owner, 2026-12-24). The print hand has no capital E: look at new handwriting before shipping it.
- Per-frame code reads the layout first and only writes afterwards. Don't read `innerHeight`, rects or `getPointAtLength` after a write.
- Other flags: `html.js`; `html.rm` (`?rm` or reduced motion: finished states, no movement); `html.lite` (`?lite`, save-data, ≤4 cores or memory); `html.intro` (first home visit, skip with `?noload`); `html.arriving` (arrival from a locale switch).

## CSS
- Load order (`app/[locale]/layout.tsx`): `brand.css` → `pages.css` → `story.css` → `notebook.css` → `cta.css` → `touch.css` (last; the touch edition of the home page. The touch rules for the inner pages are in `pages.css`).
- `brand.css`: tokens, type roles, header, menu, cursor, page veil, note card. `pages.css`: classes, approach and legal layouts. `story.css`: home scenes. `notebook.css`: shared paper, page turn and tape.
- One rule per component. Shared rules go in `brand.css` or `notebook.css`. No new `!important`. Known duplication is being removed (UIUXaudit T4.1).

### Tokens (`styles/brand.css` `:root`)
- Base: `--paper #FFFFFF`, `--mist #F5F5F7`, `--ink #1D1D1F`, `--ink-2 #2C2C2E`, `--grey #48484A`, `--line #D2D2D7`
- Brand: `--blue #0071E3` for every action and link; `--blue-deep #0058B0`; `--sky #E8F1FD`
- Highlight: `--sun #BFDBFE`, `--sun-soft #EEF5FF` (set in `notebook.css`; a pale blue, so the site keeps one colour). The moment something is understood. Never text on white.
- Feedback: `--ok #248A3D`, `--no #D70015`
- Type: `--sans` (Archivo), `--serif` (Newsreader), `--hand` (Patrick Hand)
- Layout: `--m: clamp(20px, 5vw, 96px)` page margin
- Motion: `--release cubic-bezier(.16,1,.3,1)` arrivals; `--settle cubic-bezier(.65,0,.35,1)` state changes; `--pop cubic-bezier(.34,1.56,.64,1)` tactile feedback only

### Type
- Archivo: variable, weight 300–800, width 62–125%. Headlines use 800 at 62% width; `.t-open` is 300 at 125%.
- Newsreader: roman and italic, 300–500. The teacher's voice (`.t-voice`, 24–40px).
- Patrick Hand: 400. Margin notes only (`.t-hand`, 24–32px). Never a signature.
- Roles: `.t-xl` clamp(54px, 10.8vw, 200px)/.88; `.t-l` clamp(40px, 6.4vw, 112px)/.92; `.t-body` clamp(19px, 1.5vw, 22px)/1.6; `.t-label` 15px uppercase.
- All three cover Vietnamese. Vietnamese headings need more line height and looser tracking than English (UIUXaudit T2.7).

### Breakpoints and sizing
- Target (UIUXaudit T2.1): phone under 600px, tablet 600–1023px, desktop 1024px and up, short = height 500px or less.
- Today's CSS still mixes 700, 760, 800, 900, 999 and 1000px. Don't add new ones.
- Touch targets at least 44px (hit area). Text at least 13px.
- QA viewports: 360×640, 390×844, 844×390, 820×1180, 1180×820 (touch), 1440×900 (desktop regression).

## i18n
- Locales: `en` (default, `/en/…`) and `vi`. Routing in `i18n/routing.ts`. zh and ru are removed; `next.config.ts` redirects them to `/en`.
- Every key must exist in **both** `messages/en.json` and `messages/vi.json`, added in the same commit.
- Use `useTranslations()` or `getTranslations()`. No hard-coded display text. Notebook strings reach the runtime as props from the layout and `page.tsx`.
- Test in Vietnamese as well as English: it is longer and has stacked accents.

## Leads, forms and pricing
- Chat ("Your turn", `components/site/Chat.tsx`) posts to `/api/contact` through `postLead()` in `lib/leads/client.ts`, which also loads Turnstile. Student notes (`StudentNoteForm.tsx`) post to `/api/students`.
- `lib/leads/handler.ts` validates with zod, then checks: origin (`guard.ts` `isAllowedOrigin`: teacherbek.com, localhost, *.vercel.app), a honeypot, a minimum fill time, 3 requests per minute per IP, and Turnstile when `TURNSTILE_SECRET_KEY` is set. `submit.ts` then writes to the Google Sheet (`sheet.ts`) and notifies Telegram (`lib/telegram/notify.ts`).
- **Pricing stays server-side.** Prices exist only in `lib/leads/pricing.ts` and are returned by `/api/pricing-lead` on success. Never put prices in `messages/`, components or client bundles.
- Setup and env names: `docs/setup/leads-setup.md` and `.env.local.example`. Never read, print or commit `.env.local`.
- **Test safety:** never send real leads, student notes or analytics. In every browser test, block `googletagmanager.com` and `google-analytics.com`, and mock `/api/**`. Never call `/api/contact`, `/api/students` or `/api/telegram` against production.

## Analytics, SEO and security
- GA4 (`lib/analytics.ts`): gtag runs with `send_page_view: false`; `components/monitoring/Analytics.tsx` sends `page_view` on each route change. Events via `track()`: `contact_click`, `generate_lead`, `language_switch`, `lead_error`, `student_note`. Use GA4 recommended names where they exist.
- Sentry reports errors only. It is a no-op without the DSN; the browser SDK loads lazily (`ErrorMonitor`).
- SEO: `lib/seo.ts` (`getPageSeo`, `buildPageMetadata`, hreflang for en and vi), `components/seo/schema.ts` (JSON-LD), `app/sitemap.ts`, `app/robots.ts`, per-route OG and Twitter images.
- Focus area for search (owner, 2026-12-24): **Phú Nhuận**. Keywords: "giáo viên tiếng Anh Phú Nhuận", "học tiếng Anh Phú Nhuận", "dạy tiếng Anh Phú Nhuận", "English teacher Phú Nhuận", "English classes Phú Nhuận". Other districts appear only as facts (where students come from), never as targets.
- CSP and security headers live in `next.config.ts`. Any new third-party host (script, connect, image or frame) must be added there.

## Commands
```bash
npm run dev          # dev server, localhost:3000
npm run build        # production build
npm run start        # serve the production build
npm run lint         # ESLint (next lint); npm run lint:fix to fix
npm run type-check   # tsc --noEmit
npm run qa:mobile    # mobile QA: overflow, tap targets, swipes, layout shift, screenshots; needs a running server, BASE_URL to change it
```
- CI (`.github/workflows/ci.yml`): lint, then type-check, then build, on push and PR to `main`. Pull requests also run `qa:mobile` and fail on overflow, clipped text, small targets, blocked swipes, idle layouts or layout shift.
- When several agents share one working tree, build a copy, not the shared folder.

## Git
- Main branch: `main`. Work on a branch. Conventional commits: `feat:`, `fix:`, `perf:`, `docs:`, `chore:`. Working from `UIUXaudit.md`: one task per commit.
- End every commit message with a co-author trailer naming the model that wrote the change: `Co-Authored-By: <model name> <noreply@anthropic.com>`.

## Do
- Update the task status and results log in `UIUXaudit.md` as you work.
- Fix with CSS first. Change components only when CSS can't do it.
- Keep working, in both locales: language switch, menu, navigation, chat and student forms, `html.rm`, and SEO markup.
- Check each change in en and vi, at the QA viewports, in light and dark sections.
- Animate only `transform` and `opacity`. Respect `html.rm`. In runtime code, use `setVar`, `core.wake` and `core.addHook`.

## Don't
- Add Tailwind, GSAP, Framer Motion, shadcn, a theme toggle, or a locale, without owner approval.
- Put prices, lead data or secrets in client code, messages or docs.
- Add a breakpoint, a third-party host (without CSP) or an `!important`.
- Round the corners of layout containers or build boxed card grids. Paper notes and tape are the exception (`brand.css`).
- Leave gaps between sections. Sections join edge to edge.
- Use slang, jokes or hype in site copy.
- Run an animation that ignores `html.rm`, or keep the frame loop awake when nothing moves.
- Edit or delete root `*.md` documents without owner approval.

## Performance and accessibility targets (owner)
- Lighthouse 95+ in every category. LCP under 2.5s. FID under 100ms. CLS under 0.1. Fonts use `block` (steady headings, see above), with preloads limited to what the first screen uses.
- Scroll targets (UIUXaudit baseline): main thread under 25% busy while scrolling, at most 1 style recalc per frame, layout shift under 0.05 over a full scroll.
- WCAG 2.1 AA: semantic HTML, correct heading order, keyboard access, visible focus (`:focus-visible` in `brand.css`), reduced motion, and text alternatives for drawings.
