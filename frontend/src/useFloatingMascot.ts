import { useLayoutEffect, type RefObject } from "react";

// Prefer the bottom corner, then the closest clear patch of the visible workspace.
export function useFloatingMascot(ref: RefObject<HTMLButtonElement | null>) {
  useLayoutEffect(() => {
    const button = ref.current;
    if (!button) return;
    let frame = 0;
    let scrollTimer = 0;
    let dx = 0,
      dy = 0;
    function place() {
      frame = 0;
      if (!button || document.querySelector("dialog[open]")) return;
      const box = button.getBoundingClientRect();
      const rtl = document.documentElement.dir === "rtl";
      const end = (rtl ? box.left : box.right) - dx;
      const bottom = box.bottom - dy;
      const width = document.documentElement.clientWidth;
      const height = window.innerHeight;
      const obstacles: DOMRect[] = [];
      const interactive =
        "button,a[href],input,textarea,select,summary,[role=button],img,canvas,svg,video,iframe,[contenteditable=true]";
      const visible = (r: DOMRect) =>
        r.width &&
        r.height &&
        r.bottom > 0 &&
        r.right > 0 &&
        r.left < width &&
        r.top < height;
      document.querySelectorAll(interactive).forEach((el) => {
        if (button.contains(el)) return;
        const r = el.getBoundingClientRect();
        if (visible(r)) obstacles.push(r);
      });
      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
      );
      const range = document.createRange();
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (
          !node.textContent?.trim() ||
          node.parentElement?.closest(
            "script,style,dialog:not([open]),.radar-launcher",
          )
        )
          continue;
        range.selectNodeContents(node);
        for (const r of range.getClientRects())
          if (visible(r)) obstacles.push(r);
      }
      // A nearest free square either sits at home or touches an obstacle edge.
      // Dense mobile screens can use the smaller accessible target.
      for (const size of [56, 48, 44]) {
        const homeX = rtl ? end : end - size,
          homeY = bottom - size;
        const maxX = width - size - 2,
          maxY = height - size - 2;
        const tops = new Set([homeY, 2, maxY]);
        for (const r of obstacles) {
          tops.add(Math.ceil(r.bottom + 1));
          tops.add(Math.floor(r.top - size - 1));
        }
        let best = Infinity,
          x = homeX,
          y = homeY;
        for (const top of [...tops].sort(
          (a, b) => Math.abs(a - homeY) - Math.abs(b - homeY),
        )) {
          const vertical = (top - homeY) ** 2;
          if (vertical >= best) break;
          if (top < 2 || top > maxY) continue;
          const occupied = obstacles
            .filter((r) => top < r.bottom + 1 && top + size > r.top - 1)
            .sort((a, b) => a.left - b.left);
          let start = 2;
          function consider(stop: number) {
            if (start > stop) return;
            const left = Math.max(start, Math.min(homeX, stop));
            const distance = vertical + (left - homeX) ** 2;
            if (distance < best) {
              best = distance;
              x = left;
              y = top;
            }
          }
          for (const r of occupied) {
            consider(Math.min(maxX, Math.floor(r.left - size - 1)));
            start = Math.max(start, Math.ceil(r.right + 1));
            if (start > maxX) break;
          }
          consider(maxX);
        }
        if (Number.isFinite(best)) {
          dx = x - homeX;
          dy = y - homeY;
          button.style.width = button.style.height = size + "px";
          break;
        }
      }
      button.style.setProperty("--radar-x", dx + "px");
      button.style.setProperty("--radar-y", dy + "px");
    }
    function schedule() {
      if (!frame && !scrollTimer) frame = requestAnimationFrame(place);
    }
    // Keep the anchor stationary through wheel, touch and keyboard scroll bursts.
    // Recheck the settled viewport once, including on engines without scrollend.
    function onScroll(event: Event) {
      if (
        event.target instanceof Element &&
        event.target.closest("aside, .drawer, dialog")
      )
        return;
      cancelAnimationFrame(frame);
      frame = 0;
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        scrollTimer = 0;
        place();
      }, 48);
    }
    const changes = new MutationObserver((records) => {
      if (records.some((r) => !button.contains(r.target))) schedule();
    });
    changes.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["open", "class", "dir", "style", "hidden"],
    });
    const resize = new ResizeObserver(schedule);
    resize.observe(document.body);
    const shifts = new PerformanceObserver(schedule);
    if (PerformanceObserver.supportedEntryTypes.includes("layout-shift"))
      shifts.observe({ type: "layout-shift" });
    document.addEventListener("animationend", schedule, true);
    document.addEventListener("transitionend", schedule, true);
    document.fonts.addEventListener("loadingdone", schedule);
    window.addEventListener("resize", schedule);
    document.addEventListener("scroll", onScroll, true);
    place();
    return () => {
      document.removeEventListener("animationend", schedule, true);
      document.removeEventListener("transitionend", schedule, true);
      window.clearTimeout(scrollTimer);
      shifts.disconnect();
      changes.disconnect();
      resize.disconnect();
      cancelAnimationFrame(frame);
      document.fonts.removeEventListener("loadingdone", schedule);
      window.removeEventListener("resize", schedule);
      document.removeEventListener("scroll", onScroll, true);
    };
  }, [ref]);
}
