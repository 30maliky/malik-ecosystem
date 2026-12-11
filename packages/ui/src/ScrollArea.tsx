import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

export interface ScrollAreaProps {
  children: ReactNode;
  className?: string;
}

/**
 * Reusable scrollable container with a zero-layout-width macOS-style overlay scrollbar.
 * Matches the window OverlayScrollbar: invisible when idle, fades in on scroll/hover/drag,
 * and takes 0px of horizontal layout space.
 */
export function ScrollArea({ children, className = "" }: ScrollAreaProps) {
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
    if (el.firstElementChild) {
      observer.observe(el.firstElementChild);
    }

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
