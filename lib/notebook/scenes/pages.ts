/* The story is one notebook: every scene is a numbered paper page, and the header chip says which one is open */
import type { Ctx } from "./ctx";
import { $, need } from "../util";

export const PAGES = ["wall", "test", "turn", "wrong", "six", "own", "about", "room"];

export function pageCount(c: Ctx) {
  const age = $("#age");
  const chip = $(".age-chip");
  PAGES.forEach((id, i) => {
    const el = need("#" + id);
    const tag = document.createElement("span");
    tag.className = "pgno";
    tag.setAttribute("aria-hidden", "true");
    tag.textContent = c.S.pageWord + " " + (i + 1);
    ($(".stage", el) ?? el).appendChild(tag);
    c.undo(() => tag.remove());
  });
  let shown = -1;
  return (n: number): void => {
    if (n === shown) return;
    shown = n;
    chip?.classList.toggle("is-cover", !n);
    if (!age) return;
    age.textContent = n ? String(n) : c.S.chipCover;
    age.classList.remove("flip");
    void age.offsetWidth;
    age.classList.add("flip");
  };
}
