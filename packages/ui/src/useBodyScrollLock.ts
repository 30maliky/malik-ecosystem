import { useEffect } from "react";

let activeLockCount = 0;
let lockedScrollY = 0;
let lockedScrollX = 0;
let lockedRootEl: HTMLElement | null = null;
let lastTouchY = 0;

function getMobileScroller(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  if (document.documentElement.dataset.runtime !== "mobile") return null;
  return document.getElementById("root");
}

function findScrollableInsideOverlay(target: HTMLElement | null): HTMLElement | null {
  if (!target) return null;
  const overlay = target.closest(
    '[role="dialog"], [role="menu"], .shell-sidebar'
  ) as HTMLElement | null;
  const boundary = overlay ?? (target.closest('[role="listbox"]') as HTMLElement | null);
  if (!boundary) return null;

  let cur: HTMLElement | null = target;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    if (cur.classList.contains("ui-scroll-viewport") && cur.scrollHeight > cur.clientHeight + 1) {
      return cur;
    }
    const style = window.getComputedStyle(cur);
    const oy = style.overflowY;
    if ((oy === "auto" || oy === "scroll") && cur.scrollHeight > cur.clientHeight + 1) {
      return cur;
    }
    if (cur === boundary) break;
    cur = cur.parentElement;
  }
  return null;
}

function handleWheel(event: WheelEvent) {
  const target = event.target as HTMLElement | null;
  const scrollable = findScrollableInsideOverlay(target);

  if (!scrollable) {
    event.preventDefault();
    return;
  }

  if (scrollable.scrollHeight <= scrollable.clientHeight + 1) {
    event.preventDefault();
    return;
  }

  const atTop = scrollable.scrollTop <= 0 && event.deltaY < 0;
  const atBottom =
    scrollable.scrollTop + scrollable.clientHeight >= scrollable.scrollHeight - 1 &&
    event.deltaY > 0;
  if (atTop || atBottom) {
    event.preventDefault();
  }
}

function handleTouchStart(event: TouchEvent) {
  lastTouchY = event.touches[0]?.clientY ?? 0;
}

function handleTouchMove(event: TouchEvent) {
  const target = event.target as HTMLElement | null;
  const scrollable = findScrollableInsideOverlay(target);
  if (!scrollable || scrollable.scrollHeight <= scrollable.clientHeight + 1) {
    event.preventDefault();
    return;
  }

  const currentY = event.touches[0]?.clientY ?? lastTouchY;
  const deltaY = lastTouchY - currentY; // > 0 means scrolling down
  lastTouchY = currentY;

  const atTop = scrollable.scrollTop <= 0 && deltaY < 0;
  const atBottom =
    scrollable.scrollTop + scrollable.clientHeight >= scrollable.scrollHeight - 1 &&
    deltaY > 0;
  if (atTop || atBottom) {
    event.preventDefault();
  }
}

/**
 * Fallback scroll guard: pins window OR mobile #root scroll position while an overlay is open.
 */
function handleWindowScroll() {
  if (lockedRootEl) {
    if (lockedRootEl.scrollTop !== lockedScrollY) {
      lockedRootEl.scrollTop = lockedScrollY;
    }
    return;
  }
  if (window.scrollY !== lockedScrollY || window.scrollX !== lockedScrollX) {
    window.scrollTo(lockedScrollX, lockedScrollY);
  }
}

/**
 * Ref-counted background scroll & shortcut lock for Modal, CommandPalette, and backdrop DropdownMenu.
 * Supports both window scrolling (desktop/web) and `#root` scrolling (Android/iOS WebView).
 */
export function useBodyScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return;

    if (activeLockCount === 0) {
      lockedRootEl = getMobileScroller();
      lockedScrollY = lockedRootEl ? lockedRootEl.scrollTop : window.scrollY;
      lockedScrollX = lockedRootEl ? lockedRootEl.scrollLeft : window.scrollX;
      document.documentElement.dataset.overlayLock = "true";
      window.addEventListener("wheel", handleWheel, { passive: false });
      window.addEventListener("touchstart", handleTouchStart, { passive: true });
      window.addEventListener("touchmove", handleTouchMove, { passive: false });
      if (lockedRootEl) {
        lockedRootEl.addEventListener("scroll", handleWindowScroll, { passive: true });
      } else {
        window.addEventListener("scroll", handleWindowScroll, { passive: true });
      }
    }
    activeLockCount += 1;

    return () => {
      activeLockCount = Math.max(0, activeLockCount - 1);
      if (activeLockCount === 0) {
        delete document.documentElement.dataset.overlayLock;
        window.removeEventListener("wheel", handleWheel);
        window.removeEventListener("touchstart", handleTouchStart);
        window.removeEventListener("touchmove", handleTouchMove);
        if (lockedRootEl) {
          lockedRootEl.removeEventListener("scroll", handleWindowScroll);
          lockedRootEl = null;
        } else {
          window.removeEventListener("scroll", handleWindowScroll);
        }
      }
    };
  }, [locked]);
}
