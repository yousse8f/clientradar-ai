import { useSyncExternalStore } from "react";

const events = new EventTarget();
let visible = 0;
function subscribe(notify: () => void) {
  events.addEventListener("change", notify);
  return () => events.removeEventListener("change", notify);
}
export function useOperationPending() {
  return useSyncExternalStore(subscribe, () => visible > 0);
}
export async function trackOperation<T>(request: Promise<T>): Promise<T> {
  let shown = false;
  const timer = window.setTimeout(() => {
    shown = true;
    if (++visible === 1) events.dispatchEvent(new Event("change"));
  }, 400);
  try {
    return await request;
  } finally {
    window.clearTimeout(timer);
    if (shown && --visible === 0) events.dispatchEvent(new Event("change"));
  }
}
