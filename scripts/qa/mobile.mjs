/* Mobile / tablet QA against a running server:  npm run qa:mobile
   BASE_URL   server to test (default http://localhost:3000)
   --viewports=390x844,1440x900   --pages=home,classes,approach,students   --locales=en,vi
   --checks=overflow,clip,text,tap,swipe,menu,chat,bar,turn,steady,load,pull,fit,idle,cls,resize
   --cpu=4 (throttle for idle)    --jobs=12   --out=qa-screenshots    --no-shots    --strict (skipped also fails)
   Nothing leaves the machine: other origins are blocked and /api/** is mocked. Exit code 1 on any failure. */
import { chromium } from "playwright";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import path from "node:path";

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const ORIGIN = new URL(BASE).origin;
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, "").split("=");
    return [k, v.length ? v.join("=") : true];
  }),
);
const list = (key, all) => {
  if (!args[key]) return all;
  const want = String(args[key]).split(",");
  const bad = want.filter((w) => !all.includes(w));
  if (bad.length) {
    console.error(`Unknown --${key}: ${bad.join(", ")} (choose from ${all.join(", ")})`);
    process.exit(2);
  }
  return want;
};

const ALL_VIEWPORTS = ["360x640", "390x844", "844x390", "820x1180", "1180x820", "1440x900"];
const MOUSE = new Set(["1440x900"]);
const PATHS = { home: "", classes: "/classes", approach: "/approach", students: "/students" };
const VIEWPORTS = list("viewports", ALL_VIEWPORTS);
const PAGES = list("pages", Object.keys(PATHS));
const LOCALES = list("locales", ["en", "vi"]);
const CHECKS = list("checks", ["overflow", "clip", "text", "tap", "swipe", "menu", "chat", "bar", "turn", "steady", "load", "pull", "fit", "idle", "cls", "resize"]);
const CPU = Number(args.cpu || 4);
const JOBS = Number(args.jobs || Math.min(12, availableParallelism()));
const OUT = path.resolve(String(args.out || "qa-screenshots"));
const SHOTS = !args["no-shots"];
/* real laptop windows: the screen minus the browser's own bars */
const LAPTOPS = ["1024x640", "1280x585", "1280x665", "1366x650", "1440x700", "1440x754", "1512x830", "1440x900", "1728x960", "1920x950"];
const LIMITS = { text: 13, tap: 44, swipe: 100, idle: 5, cls: 0.05, clsMouse: 0.5 };
/* clsMouse: the desktop edition turns pages, which the browser counts as shift. The limit only catches regressions */
/* [control, the surface the finger lands on]. The touch edition drags the ruler, not the hidden range input */
const SWIPES = { home: [["#why"], [".tag"], [".opt"]], classes: [["#stub"], ["#age2", ".ruler"]] };

/* ── results ─────────────────────────────────────────────────────────────── */
const results = new Map(); // "check|viewport" -> { fail:[], skip:[], pass:n, info:[] }
const cell = (check, vp) => {
  const k = `${check}|${vp}`;
  if (!results.has(k)) results.set(k, { fail: [], skip: [], pass: 0, info: [] });
  return results.get(k);
};
const pass = (c, vp, info) => {
  const x = cell(c, vp);
  x.pass++;
  if (info !== undefined) x.info.push(info);
};
const fail = (c, vp, msg) => cell(c, vp).fail.push(msg);
const skip = (c, vp, msg) => cell(c, vp).skip.push(msg);

/* ── browser helpers ─────────────────────────────────────────────────────── */
let browser;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TURNSTILE_STUB =
  "window.turnstile={render:(e,o)=>(setTimeout(()=>o.callback('qa'),50),'qa'),remove(){},reset(){}}";

async function open(vp, urlPath, { init } = {}) {
  const [width, height] = vp.split("x").map(Number);
  const touch = !MOUSE.has(vp);
  const context = await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch });
  const posts = [];
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.host === "challenges.cloudflare.com")
      return route.fulfill({ contentType: "application/javascript", body: TURNSTILE_STUB });
    if (url.origin !== ORIGIN) return route.abort();
    if (url.pathname.startsWith("/api/")) {
      posts.push(url.pathname);
      return route.fulfill({ json: { ok: true } });
    }
    return route.continue();
  });
  const page = await context.newPage();
  if (init) await page.addInitScript(init);
  const res = await page.goto(BASE + urlPath, { waitUntil: "load", timeout: 20000 });
  if (!res || !res.ok()) throw new Error(`${urlPath} answered ${res?.status()}`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  return { page, context, width, height, touch, posts };
}

/* Scroll positions covering every section. offsetTop, never getBoundingClientRect: the desktop page turn
   shifts sections with `translate`. */
const positions = (page) =>
  page.evaluate(() => {
    const vh = innerHeight;
    const max = document.documentElement.scrollHeight - vh;
    const top = (e) => {
      let y = 0;
      for (; e; e = e.offsetParent) y += e.offsetTop;
      return y;
    };
    const ys = [0, max];
    for (const s of document.querySelectorAll("main > *, main section, footer, footer section")) {
      if (!s.offsetHeight) continue;
      const t = top(s);
      const span = Math.max(0, s.offsetHeight - vh);
      const n = Math.ceil(span / (vh * 0.9));
      for (let i = 0; i <= n; i++) ys.push(t + (n ? (span * i) / n : 0));
    }
    const out = [];
    for (const y of ys.map((v) => Math.round(Math.min(Math.max(v, 0), max))).sort((a, b) => a - b))
      if (!out.length || y - out.at(-1) > vh * 0.3) out.push(y);
    return out.slice(0, 40);
  });

/* Runs in the page: one sample of the current screen. */
function sample({ minText, minTap, want }) {
  const W = document.documentElement.clientWidth;
  const H = innerHeight;
  const ids = (window.__qaIds ??= new WeakMap());
  const idOf = (e) => {
    if (!ids.has(e)) ids.set(e, (window.__qaN = (window.__qaN || 0) + 1));
    return ids.get(e);
  };
  const name = (e) => {
    const tag = e.tagName.toLowerCase();
    const id = e.id ? "#" + e.id : "";
    const cls = typeof e.className === "string" && e.className.trim() ? "." + e.className.trim().split(/\s+/)[0] : "";
    const sec = e.closest("section,footer,header,nav");
    const where = sec && sec !== e ? (sec.id ? "#" + sec.id : "." + String(sec.className).split(" ")[0]) + " " : "";
    const text = (e.textContent || e.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 24);
    return `${where}${tag}${id || cls}${text ? ` "${text}"` : ""}`;
  };
  const shown = (e, minOpacity) => {
    let o = 1;
    for (let x = e; x; x = x.parentElement) {
      const c = getComputedStyle(x);
      if (c.display === "none" || c.visibility === "hidden") return false;
      o *= +c.opacity;
      if (c.clipPath === "inset(50%)") return false; // for screen readers only
      if (x.inert || x.classList.contains("vh") || x.classList.contains("gone")) return false;
    }
    return o >= minOpacity;
  };
  const moving = new Set(
    document
      .getAnimations()
      .filter((a) => a.playState === "running" && a.effect?.getComputedTiming().iterations !== Infinity)
      .map((a) => a.effect?.target)
      .filter(Boolean),
  );
  const inMotion = (e) => {
    for (let x = e; x; x = x.parentElement) if (moving.has(x)) return true;
    return false;
  };
  const sectionOf = (e) => e.closest("section,footer,header,.menu");
  const covered = (e, x, y) => {
    const hit = document.elementFromPoint(x, y);
    if (!hit || e.contains(hit) || hit.contains(e)) return false;
    return !hit.closest(".hdr") && sectionOf(hit) !== sectionOf(e);
  };
  /* a sticky ancestor that is currently stuck: what it cuts off cannot be scrolled into view */
  const pinnedBy = (e) => {
    for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) {
      const c = getComputedStyle(x);
      if (c.position !== "sticky" && c.position !== "fixed") continue;
      const r = x.getBoundingClientRect();
      if (Math.abs(r.top - (parseFloat(c.top) || 0)) < 2 && r.height >= H * 0.6) return r;
    }
    return null;
  };

  /* inside a row of cards that scrolls sideways (or, on desktop, slides with the scroll): the rest is one swipe away */
  const swipeable = (e) => {
    for (let x = e; x; x = x.parentElement) if (x.id === "track" || x.scrollWidth > x.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(x).overflowX)) return true;
    return false;
  };

  const out = { overflow: null, clip: [], text: [], tap: [] };
  const sw = document.documentElement.scrollWidth;
  if (sw > W + 1) out.overflow = `page is ${sw}px wide in a ${W}px screen`;

  if (want.clip || want.text) {
    const hdr = document.querySelector(".hdr")?.getBoundingClientRect().bottom ?? 0;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const seen = new Set();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent.trim()) continue;
      const e = n.parentElement;
      if (!e || seen.has(e) || e.closest("script,style,noscript,.cur,.menu,.note-card,option,.veil")) continue;
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (r.width < 3 || r.height < 3 || r.bottom <= 0 || r.top >= H || r.right <= 0 || r.left >= W) continue;
      seen.add(e);
      if (!shown(e, 0.6) || inMotion(e)) continue;
      const cx = Math.min(Math.max(r.left + r.width / 2, 1), W - 1);
      const cy = Math.min(Math.max(r.top + r.height / 2, hdr + 1), H - 1);
      if (covered(e, cx, cy)) continue;
      const size = parseFloat(getComputedStyle(e).fontSize);
      if (want.text && !(e instanceof SVGElement) && size < minText - 0.05)
        out.text.push({ id: idOf(e), msg: `${name(e)} ${size.toFixed(1)}px` });
      if (!want.clip || e.closest(".hdr,[aria-hidden=true]")) continue;
      const pin = pinnedBy(e);
      const why = [];
      if (pin && pin.height <= H + 2 && r.bottom > Math.min(H, pin.bottom) + 4)
        why.push(`cut off below by ${Math.round(r.bottom - Math.min(H, pin.bottom))}px`);
      if (!swipeable(e) && r.right > W + 2) why.push(`cut off right by ${Math.round(r.right - W)}px`);
      if (!swipeable(e) && r.left < -2) why.push(`cut off left by ${Math.round(-r.left)}px`);
      if (((pin && pin.height <= H + 2) || scrollY < 2) && r.top < hdr - 6) why.push(`under header by ${Math.round(hdr - r.top)}px`);
      if (why.length) out.clip.push({ id: idOf(e), msg: `${name(e)} ${why.join(", ")}`, at: Math.round(r.top) + "," + Math.round(r.left) });
    }
  }

  if (want.tap) {
    const sel = "a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[data-drag]";
    for (const el of document.querySelectorAll(sel)) {
      const target = el.matches("input[type=checkbox],input[type=radio]") ? el.closest("label") || el : el;
      const r = target.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      if (r.width < 3 || r.height < 3 || cx < 0 || cx > W || cy < 0 || cy > H) continue;
      if (!shown(target, 0.9) || inMotion(target) || getComputedStyle(target).pointerEvents === "none") continue;
      if (el.matches("a") && getComputedStyle(el).display === "inline") {
        const p = el.closest("p,li");
        if (p && p.textContent.trim().length > el.textContent.trim().length + 8) continue; // link in running text
      }
      /* foreshortened by a 3D turn or a scale that is part of a scene */
      if (target.offsetWidth && (r.width < target.offsetWidth * 0.9 || r.height < target.offsetHeight * 0.9)) continue;
      const mine = (x, y) => {
        const hit = document.elementFromPoint(x, y);
        return !!hit && target.contains(hit);
      };
      if (!mine(cx, cy)) continue; // something is on top of it
      const rec = { id: idOf(target), msg: `${name(target)} ${Math.round(r.width)}x${Math.round(r.height)}`, ok: true };
      if (r.width < minTap - 0.5 || r.height < minTap - 0.5) {
        const d = minTap / 2 - 1;
        const pts = [];
        if (r.width < minTap - 0.5) pts.push([cx - d, cy], [cx + d, cy]);
        if (r.height < minTap - 0.5) pts.push([cx, cy - d], [cx, cy + d]);
        if (pts.some(([x, y]) => x < 0 || x >= W || y < 0 || y >= H)) continue; // test it at another position
        rec.ok = pts.every(([x, y]) => mine(x, y));
      }
      out.tap.push(rec);
    }
  }
  return out;
}

/* overflow, clipped text, small text, tap targets, screenshots: one walk down each page */
async function layoutJob(vp, locale, pageName, sheets) {
  const { page, context, touch } = await open(vp, `/${locale}${PATHS[pageName]}`);
  const want = Object.fromEntries(["overflow", "clip", "text", "tap"].map((c) => [c, CHECKS.includes(c)]));
  if (!touch) want.tap = false;
  const found = { overflow: new Map(), clip: new Map(), text: new Map() };
  const taps = new Map();
  const where = `${locale}/${pageName}`;
  const arg = { minText: LIMITS.text, minTap: LIMITS.tap, want };
  for (const y of await positions(page)) {
    await page.evaluate((y) => scrollTo(0, y), y);
    await page.waitForTimeout(300);
    const a = await page.evaluate(sample, arg);
    await page.waitForTimeout(100);
    const b = await page.evaluate(sample, arg);
    if (b.overflow && !found.overflow.size) found.overflow.set(1, b.overflow);
    for (const x of b.text) found.text.set(x.id, x.msg);
    for (const x of b.clip) {
      /* only what stands still counts */
      if (a.clip.some((p) => p.id === x.id && p.at === x.at)) found.clip.set(x.id, `${x.msg} (y=${y})`);
    }
    for (const x of b.tap) {
      const prev = taps.get(x.id);
      if (!prev || x.ok) taps.set(x.id, x);
    }
    if (SHOTS) {
      const jpg = await page.screenshot({ type: "jpeg", quality: 45, scale: "css" });
      (sheets[`${vp}-${locale}`] ??= []).push({ label: `${pageName} y=${y}`, order: PAGES.indexOf(pageName), y, jpg });
    }
  }
  for (const c of ["overflow", "clip", "text"]) {
    if (!want[c]) continue;
    if (!found[c].size) pass(c, vp);
    else for (const m of found[c].values()) fail(c, vp, `${where}: ${m}`);
  }
  if (CHECKS.includes("tap")) {
    if (!touch) cell("tap", vp);
    else if (!taps.size) skip("tap", vp, `${where}: no controls found`);
    else {
      const bad = [...taps.values()].filter((t) => !t.ok);
      if (!bad.length) pass("tap", vp);
      for (const t of bad) fail("tap", vp, `${where}: ${t.msg}`);
    }
  }
  await context.close();
}

/* a real finger swipe that starts on the control must scroll the page */
async function swipeJob(vp, pageName) {
  const { page, context, touch } = await open(vp, `/${LOCALES[0]}${PATHS[pageName]}`);
  if (!touch) {
    cell("swipe", vp);
    return context.close();
  }
  const cdp = await context.newCDPSession(page);
  const touchEvent = (type, x, y) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  for (const [sel, surface] of SWIPES[pageName]) {
    const candidates = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const top = (e) => {
        let y = 0;
        for (; e; e = e.offsetParent) y += e.offsetTop;
        return y;
      };
      const s = el.closest("section") || el;
      const span = Math.max(0, s.offsetHeight - innerHeight);
      const centred = top(el) - (innerHeight - el.offsetHeight) / 2;
      return [centred, ...[0, 0.15, 0.3, 0.37, 0.45, 0.55, 0.65, 0.8, 1].map((q) => top(s) + span * q)];
    }, sel);
    if (!candidates) {
      skip("swipe", vp, `${sel}: not on the page`);
      continue;
    }
    let point = null;
    for (const y of candidates) {
      await page.evaluate((y) => scrollTo(0, y), y);
      await page.waitForTimeout(350);
      point = await page.evaluate(([sel, surface]) => {
        for (const el of document.querySelectorAll(sel)) {
          const r = el.getBoundingClientRect();
          const x = r.left + r.width / 2;
          const y = r.top + r.height / 2;
          const hit = document.elementFromPoint(x, y);
          if (r.width > 2 && hit && (el.closest(surface || sel) || el).contains(hit)) return { x, y };
        }
        return null;
      }, [sel, surface]);
      if (point) break;
    }
    if (!point) {
      skip("swipe", vp, `${sel}: present but never touchable`);
      continue;
    }
    const before = await page.evaluate(() => ({ y: scrollY, max: document.documentElement.scrollHeight - innerHeight }));
    const dir = before.max - before.y < 250 ? 1 : -1; // swipe the other way at the very bottom
    await touchEvent("touchStart", point.x, point.y);
    for (let i = 1; i <= 12; i++) {
      await touchEvent("touchMove", point.x, point.y + dir * i * 16);
      await page.waitForTimeout(12);
    }
    await touchEvent("touchEnd");
    await page.waitForTimeout(400);
    const moved = Math.round(Math.abs((await page.evaluate(() => scrollY)) - before.y));
    if (moved > LIMITS.swipe) pass("swipe", vp, `${sel} ${moved}px`);
    else fail("swipe", vp, `${sel}: swipe scrolled ${moved}px (need >${LIMITS.swipe})`);
  }
  await context.close();
}

async function menuJob(vp, locale) {
  const { page, context, touch } = await open(vp, `/${locale}`);
  const btn = page.locator("#menuBtn");
  if (!(await btn.isVisible().catch(() => false))) {
    skip("menu", vp, `${locale}: no #menuBtn`);
    return context.close();
  }
  await (touch ? btn.tap() : btn.click());
  await page.waitForTimeout(1300);
  const problems = await page.evaluate(() => {
    const menu = document.querySelector("#menu");
    const items = menu ? [...menu.querySelectorAll("li")] : [];
    if (!items.length) return null;
    const last = menu.querySelector(".menu-foot") || items.at(-1);
    const scrolls = /auto|scroll/.test(getComputedStyle(menu).overflowY);
    const out = [];
    for (const [label, el, to, edge] of [
      ["first item", items[0], 0, "top"],
      ["footer / last item", last, 1e6, "bottom"],
    ]) {
      if (scrolls) menu.scrollTop = to;
      const r = el.getBoundingClientRect();
      const x = r.left + Math.min(r.width / 2, 40);
      const y = edge === "top" ? r.top + 6 : r.bottom - 6;
      const hit = y >= 0 && y < innerHeight ? document.elementFromPoint(x, y) : null;
      if (!hit || !el.contains(hit)) {
        const where = y < 0 || y >= innerHeight ? "off screen" : "covered";
        out.push(`${label} ${where} (${Math.round(r.top)}..${Math.round(r.bottom)} of ${innerHeight}, overflow-y ${getComputedStyle(menu).overflowY})`);
      }
    }
    menu.scrollTop = 0;
    return { out, long: menu.scrollHeight > menu.clientHeight + 4 };
  });
  if (!problems) skip("menu", vp, `${locale}: menu has no items`);
  else {
    if (touch && problems.long) {
      const cdp = await context.newCDPSession(page);
      const vh = page.viewportSize().height;
      await cdp.send("Input.synthesizeScrollGesture", { x: 20, y: vh * 0.8, yDistance: -vh * 0.5, speed: 1500, gestureSourceType: "touch" });
      await page.waitForTimeout(300);
      if (!(await page.evaluate(() => document.querySelector("#menu").scrollTop)))
        problems.out.push("menu is taller than the screen and a swipe does not scroll it");
    }
    if (SHOTS) await page.screenshot({ path: path.join(OUT, `menu-${vp}-${locale}.jpg`), type: "jpeg", quality: 60, scale: "css" });
    if (!problems.out.length) pass("menu", vp);
    else for (const m of problems.out) fail("menu", vp, `${locale}: ${m}`);
  }
  await context.close();
}

async function chatJob(vp) {
  const locale = LOCALES[0];
  const { page, context, touch, posts } = await open(vp, `/${locale}/classes`);
  if (!(await page.locator("#talk #chat").count())) {
    skip("chat", vp, "no #talk #chat");
    return context.close();
  }
  const press = (loc) => (touch ? loc.tap({ timeout: 8000 }) : loc.click({ timeout: 8000 }));
  let step = "open";
  try {
    await page.evaluate(() => document.querySelector("#chat").parentElement.scrollIntoView());
    step = "who";
    await press(page.locator("#chatIn .chip-o").first());
    step = "age";
    await press(page.locator("#chatIn .ages button").nth(3));
    for (const value of ["QA Person", "0900000000", "qa note"]) {
      step = `field "${value}"`;
      const input = page.locator("#chatIn .inp");
      await input.fill(value, { timeout: 8000 });
      await press(page.locator("#chatIn .go"));
      await page.waitForTimeout(150); // the field is replaced by the next question
    }
    step = "consent";
    await page.locator("#cons").waitFor({ timeout: 8000 });
    /* the page glides to the new step (Chat.tsx scrollIn): aim once it has been still for 300ms, as a reader would */
    await page.evaluate(
      () =>
        new Promise((done) => {
          const t0 = performance.now();
          let y = scrollY,
            since = t0;
          const f = (now) => {
            if (scrollY !== y) [y, since] = [scrollY, now];
            if (now - since > 300 || now - t0 > 4000) done();
            else requestAnimationFrame(f);
          };
          requestAnimationFrame(f);
        }),
    );
    await press(page.locator("#cons"));
    if (!(await page.locator("#cons").isChecked())) throw new Error("a tap does not tick the consent box");
    step = "send";
    await press(page.locator("#send"));
    step = "after send";
    await page.locator("#chatIn .after-send").waitFor({ timeout: 8000 });
    await page.waitForTimeout(700);
    const small = await page.evaluate((min) => {
      const all = [...document.querySelectorAll("#chatIn .after-send > *")];
      if (all.length < 2) return [`expected two buttons, found ${all.length}`];
      return all
        .map((e) => [e, e.getBoundingClientRect()])
        .filter(([, r]) => r.height < min - 0.5 || r.width < min - 0.5)
        .map(([e, r]) => `"${e.textContent.trim()}" is ${Math.round(r.width)}x${Math.round(r.height)}`);
    }, LIMITS.tap);
    if (!posts.includes("/api/contact")) small.push("the lead was never posted to /api/contact");
    if (SHOTS) await page.screenshot({ path: path.join(OUT, `chat-${vp}.jpg`), type: "jpeg", quality: 60, scale: "css" });
    if (!small.length) pass("chat", vp);
    else for (const m of small) fail("chat", vp, `after send: ${m}`);
  } catch (e) {
    fail("chat", vp, `stuck at ${step}: ${e.message.split("\n")[0]}`);
  }
  await context.close();
}

/* the "message Bek" bar: hidden on the first screen, on screen for a good part of the page */
async function barJob(vp, pageName) {
  const { page, context, touch } = await open(vp, `/${LOCALES[0]}${PATHS[pageName]}`);
  if (!touch) {
    cell("bar", vp);
    return context.close();
  }
  const shown = () => page.evaluate(() => !!document.querySelector(".tcta.on"));
  if (await shown()) fail("bar", vp, `${pageName}: visible on the first screen`);
  let on = 0;
  const N = 14;
  for (let i = 1; i <= N; i++) {
    await page.evaluate((k) => scrollTo(0, k * (document.querySelector("#talk").getBoundingClientRect().top + scrollY - innerHeight)), i / (N + 1));
    await page.waitForTimeout(250);
    if (await shown()) on++;
  }
  if (on >= 3) pass("bar", vp, `${pageName} shown at ${on} of ${N} stops`);
  else fail("bar", vp, `${pageName}: shown at only ${on} of ${N} stops`);
  await context.close();
}

/* desktop page turns: mid-turn, the curled paper must lie exactly on the fold and be shaded once, not in stripes */
async function turnJob(vp, pageName) {
  const { page, context, touch } = await open(vp, `/${LOCALES[0]}${PATHS[pageName]}`);
  if (touch) {
    cell("turn", vp);
    return context.close();
  }
  await page.waitForTimeout(800);
  const n = await page.evaluate(() => document.querySelectorAll("main > .turns").length);
  if (!n) skip("turn", vp, `${pageName}: no turning pages`);
  for (let i = 0; i < n; i++)
    for (const at of [0.25, -0.05, -0.3]) {
      const r = await page.evaluate(
        async ([i, at]) => {
          const sec = document.querySelectorAll("main > .turns")[i];
          let y = 0;
          for (let e = sec; e; e = e.offsetParent) y += e.offsetTop;
          scrollTo(0, y + sec.offsetHeight - innerHeight - at * innerHeight);
          await new Promise((r) => setTimeout(r, 700));
          const flap = sec.querySelector(".peel");
          const name = `${sec.id || sec.className.split(" ")[0]} at ${at}`;
          if (!flap || getComputedStyle(flap).display === "none") return { name, off: null };
          const cs = getComputedStyle(flap);
          const [ox, oy] = cs.transformOrigin.split(" ").map(parseFloat);
          const m = new DOMMatrix(cs.transform);
          const map = (x, y) => {
            const p = m.transformPoint(new DOMPoint(x - ox, y - oy));
            return [p.x + ox + flap.offsetLeft, p.y + oy + flap.offsetTop];
          };
          const poly = [...flap.parentElement.style.clipPath.matchAll(/(-?[\d.]+)(?:px)? (-?[\d.]+)(?:px)?/g)].map((q) => [+q[1], +q[2]]);
          const [T, B] = [poly[1], poly[2]];
          const len = Math.hypot(B[0] - T[0], B[1] - T[1]);
          const dist = ([x, y]) => Math.abs((B[0] - T[0]) * (y - T[1]) - (B[1] - T[1]) * (x - T[0])) / len;
          const w = flap.offsetWidth;
          const bg = getComputedStyle(flap.firstElementChild);
          const start = map(w, 0);
          return { name, off: Math.max(dist(start), dist(map(w, len)), start[1] - T[1]), repeat: bg.backgroundRepeat, pos: bg.backgroundPosition };
        },
        [i, at],
      );
      if (r.off === null) {
        if (at !== 0.25) fail("turn", vp, `${pageName}: ${r.name}: no curled paper mid-turn`);
      } else if (r.off > 2) fail("turn", vp, `${pageName}: ${r.name}: the paper is ${Math.round(r.off)}px off the fold`);
      else if (r.repeat !== "no-repeat" || !r.pos.startsWith("100%")) fail("turn", vp, `${pageName}: ${r.name}: shading repeats or is not on the fold (${r.repeat}, ${r.pos})`);
      else pass("turn", vp);
    }
  await context.close();
}

/* steady scrolling, with real wheel input: a pinned page never trembles, a scroll after a pause glides instead of jumping,
   no word changes line on the way, and no page on screen is hidden */
async function steadyJob(vp, pageName) {
  const { page, context, touch } = await open(vp, `/${LOCALES[0]}${PATHS[pageName]}`);
  const [w, h] = vp.split("x").map(Number);
  await page.waitForTimeout(1500);
  await page.mouse.move(w / 2, h / 2);
  await page.evaluate(() => {
    const pages = [...document.querySelectorAll("main > *")].map((e) => [e, e.querySelector(":scope > .stage, :scope > .lay") ?? e]);
    const words = (el) => {
      const out = [];
      const size = parseFloat(getComputedStyle(el).fontSize);
      let row = 0,
        prev = NaN;
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode())
        for (const m of n.data.matchAll(/\S+/g)) {
          const r = document.createRange();
          r.setStart(n, m.index);
          r.setEnd(n, m.index + m[0].length);
          const { bottom } = r.getBoundingClientRect();
          if (Math.abs(bottom - prev) > size * 0.5) row++;
          prev = bottom;
          out.push(row);
        }
      return out.join();
    };
    const heads = [...document.querySelectorAll("main :is(.t-l,.t-xl)")];
    const S = (window.__steady = { shake: 0, by: 0, step: 0, wrap: new Set(), hidden: new Set(), frames: 0 });
    const move = pages.map(() => ({ d: 0, at: -99 }));
    let last = pages.map(() => NaN),
      y = scrollY,
      was = heads.map(words);
    const f = () => {
      S.frames++;
      const tops = pages.map(([, p]) => p.getBoundingClientRect());
      tops.forEach((r, i) => {
        /* a tremble goes one way and back within a few frames; a page that arrives and stops only goes one way */
        const d = r.top - last[i];
        if (!(Math.abs(d) > 0.05) || Math.abs(d) > 4) return;
        if (move[i].d * d < 0 && S.frames - move[i].at < 8) {
          S.shake++;
          S.by = Math.max(S.by, Math.abs(d));
        }
        move[i] = { d, at: S.frames };
      });
      const mid = document.elementsFromPoint(innerWidth / 2, innerHeight / 2);
      if (!mid.some((e) => e.closest("main > *, footer, .foot, #talk"))) S.hidden.add(Math.round(scrollY));
      last = tops.map((r) => r.top);
      S.step = Math.max(S.step, Math.abs(scrollY - y));
      y = scrollY;
      if (S.frames % 6 === 0) {
        const now = heads.map(words);
        now.forEach((s, i) => s !== was[i] && S.wrap.add(heads[i].textContent.trim().slice(0, 40)));
        was = now;
      }
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  const read = () => page.evaluate(() => ({ ...__steady, wrap: [...__steady.wrap], hidden: [...__steady.hidden] }));
  if (!touch) {
    /* one notch after a pause */
    await page.waitForTimeout(1500);
    await page.evaluate(() => (__steady.step = 0));
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(700);
    const { step } = await read();
    if (step > 30) fail("steady", vp, `${pageName}: the first notch after a pause jumps ${Math.round(step)}px in one frame`);
    else pass("steady", vp, `${pageName} step ${step.toFixed(0)}px`);
  }
  for (let i = 0; i < 70; i++) {
    await page.mouse.wheel(0, h * 0.18);
    await page.waitForTimeout(60);
  }
  for (let i = 0; i < 12; i++) {
    await page.mouse.wheel(0, -h * 0.9);
    await page.waitForTimeout(50);
  }
  await page.waitForTimeout(600);
  const r = await read();
  if (r.shake) fail("steady", vp, `${pageName}: a page trembles in ${r.shake} frames, by up to ${r.by.toFixed(1)}px`);
  if (r.wrap.length) fail("steady", vp, `${pageName}: words change line while scrolling: ${r.wrap.join(" / ")}`);
  if (r.hidden.length) fail("steady", vp, `${pageName}: blank screen at ${r.hidden.slice(0, 4).join(", ")}px`);
  if (!r.shake && !r.wrap.length && !r.hidden.length) pass("steady", vp);
  await context.close();
}

/* nothing moves by itself: headings keep one shape while a page loads and after, and both photos are simply there */
async function loadJob(vp, locale, pageName) {
  const init = () => {
    const seen = (window.__shapes = new Map());
    const f = () => {
      /* before the fonts arrive the text is invisible (display: block) */
      if (document.readyState !== "loading" && document.fonts.status === "loaded")
        document.querySelectorAll("main :is(h1, h1 span, h1 em, h2, h2 span)").forEach((e) => {
          const r = e.getBoundingClientRect();
          if (r.bottom < 0 || r.top > innerHeight) return;
          const s = `${e.offsetWidth}x${e.offsetHeight}`;
          if (!seen.has(e)) seen.set(e, new Set());
          seen.get(e).add(s);
        });
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  };
  const { page, context } = await open(vp, `/${locale}${PATHS[pageName]}`, { init });
  await page.waitForTimeout(3000);
  /* walk to each photo like a reader, give the drawing its two seconds, and the photo must be there */
  const photos = [];
  if (pageName === "home")
    for (const sel of [".ab-photo", ".room-photo"]) {
      for (let i = 0; i < 80; i++) {
        const top = await page.evaluate((s) => document.querySelector(s).getBoundingClientRect().top / innerHeight, sel);
        if (top < 0.6) break;
        await page.mouse.wheel(0, top > 3 ? 1500 : 250);
        await page.waitForTimeout(60);
      }
      await page.waitForTimeout(2600);
      photos.push(
        await page.evaluate((s) => {
          const i = document.querySelector(`${s} img`);
          if (!i.naturalWidth) return `${s} has not loaded`;
          for (let e = i; e && e.tagName !== "SECTION"; e = e.parentElement) {
            const c = getComputedStyle(e);
            if (+c.opacity < 1 || c.visibility === "hidden" || c.display === "none" || c.clipPath !== "none") return `${s} is still covered after 2.6s`;
          }
          return null;
        }, sel),
      );
    }
  const r = await page.evaluate(() => ({
    moved: [...window.__shapes].filter(([, s]) => s.size > 1).map(([e, s]) => `"${e.textContent.trim().slice(0, 24)}" ${[...s].join(" > ")}`),
    swap: [...document.fonts].filter((f) => !/fallback/i.test(f.family) && f.display !== "block").map((f) => f.family),
  }));
  const where = `${locale} ${pageName}`;
  if (r.moved.length) fail("load", vp, `${where}: heading changes shape by itself: ${r.moved.slice(0, 2).join("; ")}`);
  if (r.swap.length) fail("load", vp, `${where}: font swaps after the first paint: ${[...new Set(r.swap)].join(", ")}`);
  const lost = pageName === "home" ? photos.filter(Boolean) : [];
  if (lost.length) fail("load", vp, `${where}: photo ${lost.join("; ")}`);
  if (!r.moved.length && !r.swap.length && !lost.length) pass("load", vp);
  await context.close();
}

/* the cover promises "grab the why and pull it": a pull and a click must both open the notebook */
async function pullJob(vp, act) {
  const { page, context, width } = await open(vp, `/${LOCALES[0]}?noload`);
  await page.waitForTimeout(1200);
  const box = await page.locator("#why").boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  /* long enough for the frame loop to fall asleep */
  await page.waitForTimeout(1200);
  await page.mouse.down();
  let grown = 1;
  if (act === "pull") {
    for (let i = 1; i <= 12; i++) {
      await page.mouse.move(x + (width * 0.2 * i) / 12, y);
      await page.waitForTimeout(20);
    }
    grown = (await page.locator("#why").boundingBox()).width / box.width;
  }
  await page.mouse.up();
  await page.waitForTimeout(3600);
  const sees = await page.evaluate(() => document.elementsFromPoint(innerWidth * 0.2, innerHeight / 2).map((e) => e.closest("main > *")?.id).find(Boolean));
  if (act === "pull" && grown < 1.2) fail("pull", vp, "the word does not stretch when it is pulled");
  else if (sees !== "wall") fail("pull", vp, `a ${act} on "why" does not open the notebook (still on ${sees})`);
  else pass("pull", vp);
  await context.close();
}

/* a pinned laptop page is one window high: nothing to read may fall below it or slide under the header */
async function fitJob(vp, locale, pageName) {
  const { page, context } = await open(vp, `/${locale}${PATHS[pageName]}?noload`);
  for (const size of LAPTOPS) {
    const [width, height] = size.split("x").map(Number);
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(500);
    const bad = await page.evaluate(() => {
      const out = [];
      const header = document.querySelector(".hdr").offsetHeight;
      for (const st of document.querySelectorAll("main > * > .stage")) {
        if (getComputedStyle(st).position !== "sticky") continue;
        const box = st.getBoundingClientRect();
        const name = st.parentElement.id || st.className.split(" ")[0];
        for (const e of st.querySelectorAll("p,h1,h2,h3,li,button,a,svg:not(.pghead)")) {
          if (e.closest(".pgno,.peel,.vh,.say,.ghosts,.pghead,.a-mark,[hidden],.tag,.nb-pen,.hes,.r-dots")) continue;
          const r = e.getBoundingClientRect();
          if (!r.height) continue;
          const what = (e.textContent || "a drawing").trim().slice(0, 28);
          if (r.bottom - box.top > innerHeight - 8) out.push(`${name}: "${what}" is cut by ${Math.round(r.bottom - box.top - innerHeight + 8)}px`);
          else if (r.top - box.top < header - 2) out.push(`${name}: "${what}" is under the header`);
        }
      }
      return out;
    });
    if (bad.length) fail("fit", vp, `${locale} ${pageName} at ${size}: ${bad[0]}${bad.length > 1 ? ` (and ${bad.length - 1} more)` : ""}`);
    else pass("fit", vp);
  }
  await context.close();
}

/* summed layout shift over a full scroll */
async function clsJob(vp, pageName) {
  const init = () => {
    window.__cls = [];
    new PerformanceObserver((l) =>
      l.getEntries().forEach((e) => {
        if (e.hadRecentInput) return;
        const n = e.sources?.[0]?.node;
        window.__cls.push([e.value, n ? n.id || n.className?.baseVal || n.className || n.nodeName : "?"]);
      }),
    ).observe({ type: "layout-shift", buffered: true });
  };
  const { page, context, height, touch } = await open(vp, `/${LOCALES[0]}${PATHS[pageName]}`, { init });
  /* real scroll gestures: programmatic scrollTo() inflates the number several times over */
  const cdp = await context.newCDPSession(page);
  const at = () => page.evaluate(() => [scrollY, document.documentElement.scrollHeight - innerHeight]);
  for (let i = 0, [y, max] = await at(); i < 40 && y < max - 2; i++, [y, max] = await at())
    await cdp.send("Input.synthesizeScrollGesture", {
      x: 12,
      y: Math.round(height * 0.9),
      yDistance: -Math.round(height * 1.3),
      speed: 4000,
      gestureSourceType: touch ? "touch" : "mouse",
    });
  await page.waitForTimeout(400);
  const shifts = await page.evaluate(() => window.__cls);
  const sum = shifts.reduce((a, s) => a + s[0], 0);
  const limit = touch ? LIMITS.cls : LIMITS.clsMouse;
  if (sum <= limit) pass("cls", vp, `${pageName} ${sum.toFixed(3)}`);
  else {
    const by = new Map();
    for (const [v, n] of shifts) by.set(String(n), (by.get(String(n)) || 0) + v);
    const worst = [...by].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n, v]) => `${n} ${v.toFixed(2)}`);
    fail("cls", vp, `${pageName}: ${sum.toFixed(3)} (limit ${limit}; ${worst.join(", ")})`);
  }
  await context.close();
}

/* a height-only resize (the phone toolbar) must not rebuild the handwriting */
async function resizeJob(vp) {
  const { page, context, width, height, touch } = await open(vp, `/${LOCALES[0]}`);
  if (!touch) {
    cell("resize", vp);
    return context.close();
  }
  const found = await page.evaluate(() => {
    const svg = document.querySelector("#nbSvg");
    if (!svg) return false;
    let y = 0;
    for (let e = svg.closest("section") || svg; e; e = e.offsetParent) y += e.offsetTop;
    scrollTo(0, y + innerHeight * 0.8);
    return true;
  });
  await page.waitForTimeout(1200);
  if (!found || !(await page.evaluate(() => document.querySelector("#nbSvg").childElementCount))) {
    skip("resize", vp, found ? "#nbSvg is empty" : "no #nbSvg");
    return context.close();
  }
  await page.evaluate(() => {
    window.__added = 0;
    new MutationObserver((r) => r.forEach((m) => (window.__added += m.addedNodes.length))).observe(
      document.querySelector("#nbSvg"),
      { childList: true, subtree: true },
    );
  });
  await page.setViewportSize({ width, height: height - 56 });
  await page.waitForTimeout(900);
  const added = await page.evaluate(() => window.__added);
  if (added === 0) pass("resize", vp);
  else fail("resize", vp, `${added} SVG nodes re-added by a 56px height change`);
  await context.close();
}

/* main-thread layouts while nobody touches the page. Run alone: it is a timing measurement */
async function idleJob(vp) {
  const { page, context } = await open(vp, `/${LOCALES[0]}`);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });
  const metrics = async () =>
    Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  for (const [label, at] of [["top", 0], ["97%", 0.97]]) {
    await page.evaluate((at) => scrollTo(0, at * (document.documentElement.scrollHeight - innerHeight)), at);
    await page.waitForTimeout(label === "top" ? 600 : 500);
    const a = await metrics();
    await page.waitForTimeout(700);
    const z = await metrics();
    const s = z.Timestamp - a.Timestamp;
    const rate = (z.LayoutCount - a.LayoutCount) / s;
    const busy = Math.round(((z.TaskDuration - a.TaskDuration) / s) * 100);
    if (rate <= LIMITS.idle) pass("idle", vp, `${label} ${rate.toFixed(0)}/s ${busy}%`);
    else fail("idle", vp, `${label}: ${rate.toFixed(0)} layouts/s, main thread ${busy}% busy (limit ${LIMITS.idle}/s)`);
  }
  await context.close();
}

async function contactSheet(key, frames) {
  const [w, h] = key.split("-")[0].split("x").map(Number);
  const cw = w > h ? 300 : w > 700 ? 215 : 170;
  frames.sort((a, b) => a.order - b.order || a.y - b.y);
  const context = await browser.newContext({ viewport: { width: 1560, height: 900 } });
  const page = await context.newPage();
  await page.setContent(
    '<body style="margin:4px;display:flex;flex-wrap:wrap;gap:6px;font:11px sans-serif">' +
      frames
        .map((f) => `<div style="width:${cw}px">${f.label}<img style="width:100%;border:1px solid #999" src="data:image/jpeg;base64,${f.jpg.toString("base64")}"></div>`)
        .join(""),
  );
  await writeFile(path.join(OUT, `sheet-${key}.jpg`), await page.screenshot({ type: "jpeg", quality: 70, fullPage: true }));
  await context.close();
}

async function pool(jobs, size) {
  let next = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (next < jobs.length) {
        const [check, vp, run] = jobs[next++];
        try {
          await run();
        } catch (e) {
          fail(check, vp, `could not run: ${e.message.split("\n")[0]}`);
        }
      }
    }),
  );
}

function report(seconds) {
  const pad = (s, n) => String(s).padEnd(n);
  console.log(`\n${pad("check", 10)}${VIEWPORTS.map((v) => pad(v, 11)).join("")}`);
  let failed = 0;
  let skipped = 0;
  for (const check of CHECKS) {
    const row = VIEWPORTS.map((vp) => {
      const c = results.get(`${check}|${vp}`);
      if (!c) return pad("-", 11);
      failed += c.fail.length;
      skipped += c.skip.length;
      if (c.fail.length) return pad(`FAIL ${c.fail.length}`, 11);
      if (c.skip.length) return pad("skipped", 11);
      return pad(c.pass ? "pass" : "n/a", 11);
    });
    console.log(pad(check, 10) + row.join(""));
  }
  for (const [title, key] of [["Failures", "fail"], ["Skipped", "skip"], ["Measured (passing)", "info"]]) {
    const lines = [];
    for (const check of CHECKS) {
      /* the same message in several viewports is printed once */
      const byMsg = new Map();
      for (const vp of VIEWPORTS)
        for (const m of results.get(`${check}|${vp}`)?.[key] ?? []) {
          const k = m.replace(/ \(y=\d+\)$/, "");
          if (!byMsg.has(k)) byMsg.set(k, new Set());
          byMsg.get(k).add(vp);
        }
      const max = args.verbose ? Infinity : key === "info" ? 6 : 8;
      for (const [m, vps] of [...byMsg].slice(0, max)) lines.push(`  ${pad(check, 9)}${m}  [${[...vps].join(" ")}]`);
      if (byMsg.size > max) lines.push(`  ${pad(check, 9)}... ${byMsg.size - max} more (--verbose)`);
    }
    if (lines.length) console.log(`\n${title}:\n${lines.join("\n")}`);
  }
  console.log(`\n${failed} failure(s), ${skipped} skipped, ${seconds}s. ${SHOTS ? "Screenshots: " + OUT : ""}`);
  return failed + (args.strict ? skipped : 0);
}

const started = Date.now();
try {
  await fetch(`${BASE}/${LOCALES[0]}`);
} catch {
  console.error(`No server at ${BASE}. Start one first (npm run build && npm start) or set BASE_URL.`);
  process.exit(1);
}
if (SHOTS) {
  await mkdir(OUT, { recursive: true });
  /* clear only what an earlier run wrote: --out may point anywhere */
  for (const f of await readdir(OUT)) if (/^(sheet|menu|chat)-.*\.jpg$/.test(f)) await rm(path.join(OUT, f));
}
browser = await chromium.launch();
const sheets = {};
const parallel = [];
const has = (...c) => c.some((x) => CHECKS.includes(x));
for (const vp of VIEWPORTS) {
  if (has("swipe"))
    for (const p of PAGES.filter((p) => SWIPES[p])) parallel.push(["swipe", vp, () => swipeJob(vp, p)]);
  if (has("menu")) for (const l of LOCALES) parallel.push(["menu", vp, () => menuJob(vp, l)]);
  if (has("bar")) for (const p of ["home", "classes"].filter((p) => PAGES.includes(p))) parallel.push(["bar", vp, () => barJob(vp, p)]);
  if (has("turn")) for (const p of ["home", "classes", "approach"].filter((p) => PAGES.includes(p))) parallel.push(["turn", vp, () => turnJob(vp, p)]);
  if (has("steady")) for (const p of ["home", "classes", "approach"].filter((p) => PAGES.includes(p))) parallel.push(["steady", vp, () => steadyJob(vp, p)]);
  if (has("load")) for (const l of LOCALES) for (const p of PAGES) parallel.push(["load", vp, () => loadJob(vp, l, p)]);
  if (has("pull") && PAGES.includes("home")) for (const a of ["pull", "click"]) parallel.push(["pull", vp, () => pullJob(vp, a)]);
  if (has("fit") && MOUSE.has(vp)) for (const l of LOCALES) for (const p of ["home", "classes", "approach"].filter((p) => PAGES.includes(p))) parallel.push(["fit", vp, () => fitJob(vp, l, p)]);
  if (has("chat")) parallel.push(["chat", vp, () => chatJob(vp)]);
  if (has("cls")) for (const p of PAGES) parallel.push(["cls", vp, () => clsJob(vp, p)]);
  if (has("resize") && PAGES.includes("home")) parallel.push(["resize", vp, () => resizeJob(vp)]);
}
if (has("overflow", "clip", "text", "tap"))
  /* longest pages first, so the pool drains evenly */
  for (const p of PAGES)
    for (const vp of VIEWPORTS)
      for (const l of LOCALES)
        parallel.push([CHECKS.find((c) => ["overflow", "clip", "text", "tap"].includes(c)) ?? "overflow", vp, () => layoutJob(vp, l, p, sheets)]);
await pool(parallel, JOBS);
if (args.time) console.log(`parallel phase ${((Date.now() - started) / 1000).toFixed(0)}s`);
if (has("idle") && PAGES.includes("home"))
  await pool(VIEWPORTS.map((vp) => ["idle", vp, () => idleJob(vp)]), 1);
for (const [key, frames] of Object.entries(sheets)) await contactSheet(key, frames);
await browser.close();
process.exit(report(Math.round((Date.now() - started) / 1000)) ? 1 : 0);
