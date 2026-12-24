"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { ZALO_URL } from "@/lib/leads/client";

/* The touch edition's way to reach Bek from anywhere: a slip of paper taped to the bottom of the screen
   (styles/cta.css). It stays out of the way on the first screen, at the chat and footer, while a field has
   focus, while the menu is open, and whenever a page button reaches the strip it sits in. */

const FIELD = "input,textarea,select,[contenteditable=true]";
const COVERABLE = "main :is(.btn,.door,button:not(.nm))";
const BAND_PX = 76;

export function TouchCta({ label, message, zalo }: { label: string; message: string; zalo: string }) {
  const pathname = usePathname();
  const bar = useRef<HTMLElement>(null);
  const first = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = bar.current;
    const root = document.documentElement;
    if (!el || !first.current) return;
    let onFirst = true;
    const atEnd = new Set<Element>();
    const under = new Set<Element>();

    const update = () => {
      const show =
        !onFirst &&
        !atEnd.size &&
        ![...under].some((n) => !n.closest(".covered")) &&
        !root.classList.contains("menu-open") &&
        !document.activeElement?.matches(FIELD);
      el.classList.toggle("on", show);
      el.inert = !show;
    };
    const collect = (set: Set<Element>) => (entries: IntersectionObserverEntry[]) => {
      for (const e of entries) {
        if (e.isIntersecting) set.add(e.target);
        else set.delete(e.target);
      }
      update();
    };

    const firstIO = new IntersectionObserver((es) => {
      onFirst = es[es.length - 1].isIntersecting;
      update();
    });
    firstIO.observe(first.current);

    const endIO = new IntersectionObserver(collect(atEnd), { rootMargin: "0px 0px 15% 0px" });
    document.querySelectorAll("#talk, footer.foot").forEach((n) => endIO.observe(n));

    /* only the strip of the viewport the slip sits in */
    let bandIO: IntersectionObserver | null = null;
    const watchBand = () => {
      bandIO?.disconnect();
      under.clear();
      bandIO = new IntersectionObserver(collect(under), {
        rootMargin: `-${Math.max(0, innerHeight - BAND_PX)}px 0px 0px 0px`,
      });
      document.querySelectorAll(COVERABLE).forEach((n) => bandIO?.observe(n));
    };
    // page scripts add their buttons after mounting
    const later = setTimeout(watchBand, 400);

    const menu = new MutationObserver(update);
    menu.observe(root, { attributes: true, attributeFilter: ["class"] });
    // the story's sheets stay in place under the next one: a covered button no longer counts
    document.querySelectorAll("main > *").forEach((n) => menu.observe(n, { attributes: true, attributeFilter: ["class"] }));
    // focusout fires before the next element has focus
    let blur: ReturnType<typeof setTimeout>;
    const onFocus = () => {
      clearTimeout(blur);
      blur = setTimeout(update, 60);
    };
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onFocus);
    addEventListener("resize", watchBand);
    update();

    return () => {
      clearTimeout(later);
      clearTimeout(blur);
      firstIO.disconnect();
      endIO.disconnect();
      bandIO?.disconnect();
      menu.disconnect();
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onFocus);
      removeEventListener("resize", watchBand);
    };
  }, [pathname]);

  return (
    <>
      <div ref={first} className="tcta-first" aria-hidden="true" />
      <nav ref={bar} className="tcta" aria-label={label} inert>
        <a className="tcta-msg" href="#talk">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 20c3-1 5-2 6-3L20 6c1-1-1-4-3-3L6 14c-1 2-2 4-3 6z" />
          </svg>
          {message}
        </a>
        <a className="tcta-zalo" href={ZALO_URL} target="_blank" rel="noopener noreferrer">
          {zalo}
        </a>
      </nav>
    </>
  );
}
