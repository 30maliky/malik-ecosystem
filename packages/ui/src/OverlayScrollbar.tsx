import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Reads the top/bottom inset (CSS variables) so the scrollbar track can avoid fixed chrome
 * such as the desktop titlebar. Defaults to 8px each when variables are not defined.
 */
function getTrackInsets(): number {
  const styles = getComputedStyle(document.documentElement);
  const top = Number.parseFloat(styles.getPropertyValue("--scrollbar-inset-top")) || 8;
  const bottom = Number.parseFloat(styles.getPropertyValue("--scrollbar-inset-bottom")) || 8;
  return top + bottom;
}

/**
 * macOS-style zero-layout-width overlay scrollbar for the window.
 * Invisible when idle; fades in smoothly while scrolling, hovering the right edge,
 * or dragging the thumb.
 */
export function OverlayScrollbar() {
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

    const trackHeight = viewportHeight - getTrackInsets();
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
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
    }
    hideTimerRef.current = setTimeout(() => {
      setVisible(false);
    }, 900);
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
      const trackHeight = viewportHeight - getTrackInsets();
      const maxScroll = doc.scrollHeight - viewportHeight;
      const maxTop = trackHeight - thumbHeight;
      if (maxTop <= 0) return;

      const deltaY = event.clientY - dragStartYRef.current;
      const scrollDelta = (deltaY / maxTop) * maxScroll;
      window.scrollTo({ top: dragStartScrollRef.current + scrollDelta });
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
