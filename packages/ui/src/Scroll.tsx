import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

export interface ScrollProps {
  /**
   * - `"box"` (default): Scrollable container with macOS-style zero-layout-width overlay scrollbar.
   * - `"window"`: Global window overlay scrollbar (replaces legacy OverlayScrollbar).
   */
  mode?: "box" | "window";
  /** Adds a soft dynamic opacity fade at top/bottom edges while more content is scrollable. */
  fadeEdges?: boolean;
  children?: ReactNode;
  className?: string;
}

function getWindowTrackInsets(): number {
  const styles = getComputedStyle(document.documentElement);
  const top = Number.parseFloat(styles.getPropertyValue("--scrollbar-inset-top")) || 8;
  const bottom = Number.parseFloat(styles.getPropertyValue("--scrollbar-inset-bottom")) || 8;
  return top + bottom;
}

function getMobileRootScroller(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  if (document.documentElement.dataset.runtime !== "mobile") return null;
  return document.getElementById("root");
}

function WindowScroll() {
  const [thumbHeight, setThumbHeight] = useState(0);
  const [thumbTop, setThumbTop] = useState(0);
  const [visible, setVisible] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [dragging, setDragging] = useState(false);

  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragStartYRef = useRef(0);
  const dragStartScrollRef = useRef(0);

  const updateMetrics = useCallback(() => {
    const mobileRoot = getMobileRootScroller();
    const viewportHeight = mobileRoot ? mobileRoot.clientHeight : window.innerHeight;
    const scrollHeight = mobileRoot ? mobileRoot.scrollHeight : document.documentElement.scrollHeight;
    const scrollTop = mobileRoot ? mobileRoot.scrollTop : window.scrollY;

    if (scrollHeight <= viewportHeight + 2) {
      setThumbHeight(0);
      return;
    }

    const trackHeight = viewportHeight - getWindowTrackInsets();
    const ratio = viewportHeight / scrollHeight;
    const nextHeight = Math.max(36, Math.round(trackHeight * ratio));
    const maxScroll = scrollHeight - viewportHeight;
    const maxTop = trackHeight - nextHeight;
    const nextTop = maxScroll > 0 ? (scrollTop / maxScroll) * maxTop : 0;

    setThumbHeight(nextHeight);
    setThumbTop(nextTop);
  }, []);

  const revealTemporarily = useCallback(() => {
    setVisible(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => setVisible(false), 900);
  }, []);

  const [runtimeKind, setRuntimeKind] = useState<string>(() =>
    typeof document !== "undefined" ? (document.documentElement.dataset.runtime ?? "") : ""
  );

  useEffect(() => {
    const syncRuntime = () => {
      const next = document.documentElement.dataset.runtime ?? "";
      setRuntimeKind((prev) => (prev === next ? prev : next));
    };
    syncRuntime();
    const mo = new MutationObserver(syncRuntime);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-runtime"] });
    return () => mo.disconnect();
  }, []);

  useEffect(() => {
    const mobileRoot = runtimeKind === "mobile" ? document.getElementById("root") : null;
    updateMetrics();
    function handleScroll() {
      updateMetrics();
      revealTemporarily();
    }
    const scrollTarget: EventTarget = mobileRoot ?? window;
    scrollTarget.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", updateMetrics);
    const observer = new ResizeObserver(() => updateMetrics());
    observer.observe(mobileRoot ?? document.body);
    if (mobileRoot) {
      for (const child of Array.from(mobileRoot.children)) {
        observer.observe(child);
      }
    }
    const childMo = mobileRoot
      ? new MutationObserver(() => {
          for (const child of Array.from(mobileRoot.children)) {
            observer.observe(child);
          }
          updateMetrics();
        })
      : null;
    if (mobileRoot && childMo) {
      childMo.observe(mobileRoot, { childList: true });
    }
    return () => {
      scrollTarget.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", updateMetrics);
      observer.disconnect();
      childMo?.disconnect();
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [runtimeKind, updateMetrics, revealTemporarily]);

  useEffect(() => {
    if (!dragging) return;
    function handleMouseMove(event: MouseEvent) {
      const mobileRoot = getMobileRootScroller();
      const viewportHeight = mobileRoot ? mobileRoot.clientHeight : window.innerHeight;
      const scrollHeight = mobileRoot ? mobileRoot.scrollHeight : document.documentElement.scrollHeight;
      const trackHeight = viewportHeight - getWindowTrackInsets();
      const maxScroll = scrollHeight - viewportHeight;
      const maxTop = trackHeight - thumbHeight;
      if (maxTop <= 0) return;
      const deltaY = event.clientY - dragStartYRef.current;
      const nextTop = dragStartScrollRef.current + (deltaY / maxTop) * maxScroll;
      if (mobileRoot) {
        mobileRoot.scrollTop = nextTop;
      } else {
        window.scrollTo({ top: nextTop });
      }
    }
    function handleMouseUp() {
      setDragging(false);
      revealTemporarily();
    }
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [dragging, thumbHeight, revealTemporarily]);

  if (thumbHeight === 0) return null;
  const isShown = visible || hovering || dragging;

  return (
    <div
      className={`ui-overlay-scrollbar ${isShown ? "is-visible" : ""} ${dragging ? "is-dragging" : ""}`}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      aria-hidden="true"
    >
      <div
        className="ui-overlay-thumb"
        style={{
          height: `${thumbHeight}px`,
          transform: `translateY(${thumbTop}px)`
        }}
        onMouseDown={(event) => {
          event.preventDefault();
          const mobileRoot = getMobileRootScroller();
          dragStartYRef.current = event.clientY;
          dragStartScrollRef.current = mobileRoot ? mobileRoot.scrollTop : window.scrollY;
          setDragging(true);
        }}
      />
    </div>
  );
}

function BoxScroll({
  children,
  fadeEdges = false,
  className = ""
}: {
  children?: ReactNode;
  fadeEdges?: boolean;
  className?: string;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [thumbHeight, setThumbHeight] = useState(0);
  const [thumbTop, setThumbTop] = useState(0);
  const [visible, setVisible] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [fade, setFade] = useState<{ top: boolean; bottom: boolean }>({ top: false, bottom: false });

  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragStartYRef = useRef(0);
  const dragStartScrollRef = useRef(0);

  const updateMetrics = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const clientHeight = el.clientHeight;
    const scrollHeight = el.scrollHeight;
    const hasOverflow = scrollHeight > clientHeight + 2;

    if (fadeEdges) {
      const top = hasOverflow && el.scrollTop > 4;
      const bottom = hasOverflow && el.scrollTop + clientHeight < scrollHeight - 4;
      setFade((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
    }

    if (!hasOverflow) {
      setThumbHeight(0);
      return;
    }
    const trackHeight = Math.max(0, clientHeight - 12);
    const ratio = clientHeight / scrollHeight;
    const nextHeight = Math.min(trackHeight, Math.max(28, Math.round(trackHeight * ratio)));
    const maxScroll = scrollHeight - clientHeight;
    const maxTop = Math.max(0, trackHeight - nextHeight);
    const nextTop = maxScroll > 0 ? (el.scrollTop / maxScroll) * maxTop : 0;
    setThumbHeight(nextHeight);
    setThumbTop(nextTop);
  }, [fadeEdges]);

  const revealTemporarily = useCallback(() => {
    setVisible(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => setVisible(false), 900);
  }, []);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    updateMetrics();
    const raf = requestAnimationFrame(updateMetrics);
    const observer = new ResizeObserver(() => updateMetrics());
    observer.observe(el);
    for (const child of Array.from(el.children)) {
      observer.observe(child);
    }
    const childMo = new MutationObserver(() => {
      for (const child of Array.from(el.children)) {
        observer.observe(child);
      }
      updateMetrics();
    });
    childMo.observe(el, { childList: true });
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      childMo.disconnect();
    };
  }, [updateMetrics]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!dragging) return;
    function handleMouseMove(event: MouseEvent) {
      const el = viewportRef.current;
      if (!el) return;
      const trackHeight = Math.max(0, el.clientHeight - 12);
      const maxScroll = el.scrollHeight - el.clientHeight;
      const maxTop = trackHeight - thumbHeight;
      if (maxTop <= 0) return;
      const deltaY = event.clientY - dragStartYRef.current;
      el.scrollTop = dragStartScrollRef.current + (deltaY / maxTop) * maxScroll;
    }
    function handleMouseUp() {
      setDragging(false);
      revealTemporarily();
    }
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [dragging, thumbHeight, revealTemporarily]);

  const isShown = visible || hovering || dragging;
  const fadeCls = fadeEdges
    ? `${fade.top ? " has-fade-top" : ""}${fade.bottom ? " has-fade-bottom" : ""}`
    : "";

  return (
    <div
      className={`ui-scroll-area${fadeCls}${className ? ` ${className}` : ""}`}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
    >
      <div
        ref={viewportRef}
        className="ui-scroll-viewport"
        onScroll={() => {
          updateMetrics();
          revealTemporarily();
        }}
      >
        {children}
      </div>

      {thumbHeight > 0 && (
        <div
          className={`ui-scroll-track ${isShown ? "is-visible" : ""} ${dragging ? "is-dragging" : ""}`}
          aria-hidden="true"
        >
          <div
            className="ui-scroll-thumb"
            style={{
              height: `${thumbHeight}px`,
              transform: `translateY(${thumbTop}px)`
            }}
            onMouseDown={(event) => {
              const el = viewportRef.current;
              if (!el) return;
              event.preventDefault();
              dragStartYRef.current = event.clientY;
              dragStartScrollRef.current = el.scrollTop;
              setDragging(true);
            }}
          />
        </div>
      )}
    </div>
  );
}

/**
 * Single unified Scroll component across Malik Ecosystem.
 * - `<Scroll mode="window" />` renders the global window overlay scrollbar (tracks `#root` on mobile WebView to avoid native Android scrollbar).
 * - `<Scroll fadeEdges className="...">...</Scroll>` renders a zero-layout-width scrollable container with optional soft edge fade masks.
 */
export function Scroll({ mode = "box", fadeEdges = false, children, className = "" }: ScrollProps) {
  if (mode === "window") return <WindowScroll />;
  return (
    <BoxScroll fadeEdges={fadeEdges} className={className}>
      {children}
    </BoxScroll>
  );
}
