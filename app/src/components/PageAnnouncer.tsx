import { useEffect, useRef, useState } from "react";
import { usePathname } from "wouter/use-browser-location";

/** Time for the new page to set its title, after its heading is there. */
const SETTLE_MS = 300;
/** How long to wait for a page that is still loading. */
const WAIT_MS = 10_000;

/**
 * Says the title of the new page after a link is followed. The browser does this only when it
 * loads a document, and here the pages change without one.
 */
export function PageAnnouncer() {
  const pathname = usePathname();
  const announced = useRef(pathname);
  const [title, setTitle] = useState("");

  useEffect(() => {
    if (announced.current === pathname) return;
    announced.current = pathname;
    setTitle("");
    let settle: ReturnType<typeof setTimeout> | undefined;
    const watcher = new MutationObserver(announce);
    const limit = setTimeout(() => watcher.disconnect(), WAIT_MS);
    function announce() {
      // While a page loads, React hides the old one but keeps its heading.
      if (settle !== undefined || document.querySelector("[data-page-loading]") || !document.querySelector("main h1")) return;
      settle = setTimeout(() => setTitle(document.title), SETTLE_MS);
      watcher.disconnect();
      clearTimeout(limit);
    }
    // Most pages load when they are opened, so the heading can appear a moment later.
    watcher.observe(document.body, { childList: true, subtree: true });
    announce();
    return () => {
      watcher.disconnect();
      clearTimeout(limit);
      clearTimeout(settle);
    };
  }, [pathname]);

  return <p role="status" className="sr-only" data-testid="page-live-region">{title}</p>;
}
