import { useEffect, useRef } from "react";
import { usePathname, useLocationProperty } from "wouter/use-browser-location";

/** How long a page that is still loading may take to show the place that a link names. */
const WAIT_MS = 3000;

/** The header stays on top of the page, so the place has to stop below it. */
const HEADER_MARGIN = "72px";

/** The element that `#some-id` names, if the page has it yet. */
function placeOf(hash: string): HTMLElement | null {
  try {
    return hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
  } catch {
    return null; // A stray % in the address names nothing.
  }
}

/**
 * Following a link shows the place it names, or the top of the new page. The browser does
 * this only when it loads a document, and here the pages change without one. Back and
 * Forward are left to the browser, which returns to where the reader was.
 */
export function useScrollOnNavigate(): void {
  const pathname = usePathname();
  const hash = useLocationProperty(() => window.location.hash, () => "");
  const shown = useRef<string | null>(null);
  /** Where Back or Forward last led. */
  const returnedTo = useRef<string | null>(null);

  useEffect(() => {
    // Capture, so that this is known before the router draws the page.
    const note = () => { returnedTo.current = window.location.pathname + window.location.hash; };
    window.addEventListener("popstate", note, true);
    return () => window.removeEventListener("popstate", note, true);
  }, []);

  useEffect(() => {
    const first = shown.current === null;
    const newPage = shown.current !== pathname;
    shown.current = pathname;
    const back = returnedTo.current === pathname + hash;
    returnedTo.current = null;
    if (back && !first) return;

    if (hash.length < 2) {
      if (newPage && !first) window.scrollTo(0, 0);
      return;
    }
    const show = () => {
      const place = placeOf(hash);
      if (!place) return false;
      if (!parseFloat(getComputedStyle(place).scrollMarginTop)) place.style.scrollMarginTop = HEADER_MARGIN;
      place.scrollIntoView();
      return true;
    };
    if (show()) return;
    if (newPage && !first) window.scrollTo(0, 0);
    // Most pages load when they are opened, so the place can appear a moment later.
    const watcher = new MutationObserver(() => { if (show()) stop(); });
    const timer = setTimeout(() => stop(), WAIT_MS);
    function stop() {
      watcher.disconnect();
      clearTimeout(timer);
    }
    watcher.observe(document.body, { childList: true, subtree: true });
    return stop;
  }, [pathname, hash]);
}
