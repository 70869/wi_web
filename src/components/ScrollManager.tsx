import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router";
import { glide, scrollToId, scrollToTop, useLenis } from "@/lib/scroll";

/**
 * One owner for scroll on navigation: same-page anchors glide through Lenis,
 * cross-page anchors jump once the new page has rendered, new pages start at the top.
 */
export function ScrollManager() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const lenis = useLenis();
  const handledKey = useRef<string | null>(null);
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    if (handledKey.current === location.key) return;
    handledKey.current = location.key;
    const firstLoad = lastPath.current === null;
    const samePage = lastPath.current === location.pathname;
    lastPath.current = location.pathname;

    let id = "";
    try {
      id = decodeURIComponent(location.hash.slice(1));
    } catch {
      id = "";
    }

    if (id) {
      // Wait a frame so a freshly routed page has laid out before measuring the target.
      requestAnimationFrame(() => scrollToId(lenis, id, !samePage));
      return;
    }
    if (firstLoad || navigationType === "POP") return;
    if (samePage && lenis) lenis.scrollTo(0, glide(0));
    else scrollToTop(lenis);
  }, [location, navigationType, lenis]);

  return null;
}
