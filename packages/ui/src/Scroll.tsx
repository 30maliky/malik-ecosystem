import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

export interface ScrollProps {
  /**
   * - `"box"` (default): Scrollable container with macOS-style zero-layout-width overlay scrollbar.
   * - `"window"`: Global window overlay scrollbar (replaces legacy OverlayScrollbar).
   */
  mode?: "box" | "window";
  children?: ReactNode;
  className?: string;
}

function getWindowTrackInsets(): number {
  const styles = getComputedStyle(document.documentElement);
  const top = Number.parseFloat(styles.getPropertyValue("--scrollbar-inset-top")) || 8;
  const bottom = Number.parseFloat(styles.getPropertyValue("--scrollbar-inset-bottom")) || 8;
  return top + bottom;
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
    const doc = document.documentElement;
    const viewportHeight = window.innerHeight;
    const scrollHeight = doc.scrollHeight;

    if (scrollHeight <= viewportHeight + 2) {
      setThumbHeight(0);
      return;
    }

    const trackHeight = viewportHeight - getWindowTrackInsets();
    const ratio = viewportHeight / scrollHeight;
    const nextHeight = Math.max(36, Math.round(trackHeight * ratio));
    const maxScroll = scrollHeight - viewportHeight;
    const maxTop = trackHeight - nextHeight;
    const nextTop = maxScroll > 0 ? (window.scrollY / maxScroll) * maxTop : 0;

    setThumbHeight(nextHeight);
    setThumbTop(nextTop);
  }, []);

  const revealTemporarily = useCallback(() => {
    setVisible(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => setVisible(false), 900);
  }, []);

  useEffect(() => {
    updateMetrics();
    function handleScroll() {
      updateMetrics();
      revealTemporarily();
    }
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", updateMetrics);
    const observer = new ResizeObserver(() => updateMetrics());
    observer.observe(document.body);
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", updateMetrics);
      observer.disconnect();
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [updateMetrics, revealTemporarily]);

  useEffect(() => {
    if (!dragging) return;
    function handleMouseMove(event: MouseEvent) {
      const doc = document.documentElement;
      const viewportHeight = window.innerHeight;
      const trackHeight = viewportHeight - getWindowTrackInsets();
      const maxScroll = doc.scrollHeight - viewportHeight;
      const maxTop = trackHeight - thumbHeight;
      if (maxTop <= 0) return;
      const deltaY = event.clientY - dragStartYRef.current;
      window.scrollTo({ top: dragStartScrollRef.current + (deltaY / maxTop) * maxScroll });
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
          dragStartYRef.current = event.clientY;
          dragStartScrollRef.current = window.scrollY;
          setDragging(true);
        }}
      />
    </div>
  );
}

function BoxScroll({ children, className = "" }: { children?: ReactNode; className?: string }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [thumbHeight, setThumbHeight] = useState(0);
  const [thumbTop, setThumbTop] = useState(0);
  const [visible, setVisible] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [dragging, setDragging] = useState(false);

  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragStartYRef = useRef(0);
  const dragStartScrollRef = useRef(0);

  const updateMetrics = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const clientHeight = el.clientHeight;
    const scrollHeight = el.scrollHeight;
    if (scrollHeight <= clientHeight + 2) {
      setThumbHeight(0);
      return;
    }
    const trackHeight = Math.max(0, clientHeight - 12);
    const ratio = clientHeight / scrollHeight;
    const nextHeight = Math.max(28, Math.round(trackHeight * ratio));
    const maxScroll = scrollHeight - clientHeight;
    const maxTop = trackHeight - nextHeight;
    const nextTop = maxScroll > 0 ? (el.scrollTop / maxScroll) * maxTop : 0;
    setThumbHeight(nextHeight);
    setThumbTop(nextTop);
  }, []);

  const revealTemporarily = useCallback(() => {
    setVisible(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => setVisible(false), 900);
  }, []);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    updateMetrics();
    const observer = new ResizeObserver(() => updateMetrics());
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => {
      observer.disconnect();
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [updateMetrics, children]);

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

  return (
    <div
      className={`ui-scroll-area ${className}`.trim()}
      onMouseEnter={() => {
        updateMetrics();
        setHovering(true);
      }}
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
 * - `<Scroll mode="window" />` renders the global window overlay scrollbar.
 * - `<Scroll className="...">...</Scroll>` renders a zero-layout-width scrollable container.
 */
export function Scroll({ mode = "box", children, className = "" }: ScrollProps) {
  if (mode === "window") return <WindowScroll />;
  return <BoxScroll className={className}>{children}</BoxScroll>;
}
