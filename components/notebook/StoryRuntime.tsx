"use client";

import { useEffect, useRef } from "react";
import { getCore } from "@/lib/notebook/core";
import type { StoryStrings } from "@/lib/notebook/scenes/ctx";

interface StoryRuntimeProps {
  strings: StoryStrings;
}

/** Runs the story over the server-rendered home page: the desktop edition (story.ts) or the touch edition
    (story-touch.ts). Each visitor downloads only the one they see. */
export function StoryRuntime({ strings }: StoryRuntimeProps) {
  const ref = useRef(strings);
  useEffect(() => {
    let stop: (() => void) | undefined;
    let gone = false;
    const core = getCore();
    if (!core) return;
    const load = core.TOUCH
      ? import("@/lib/notebook/story-touch").then((m) => m.mountTouchStory)
      : import("@/lib/notebook/story").then((m) => m.mountStory);
    void load.then((mount) => {
      if (!gone) stop = mount(core, ref.current);
    });
    return () => {
      gone = true;
      stop?.();
    };
  }, []);
  return null;
}
