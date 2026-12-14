import { useEffect } from "react";

let activeLockCount = 0;
let lockedScrollY = 0;
let lockedScrollX = 0;

function findScrollableInsideOverlay(target: HTMLElement | null): HTMLElement | null {
  if (!target) return null;
  const overlay = target.closest(
    '[role="dialog"], [role="menu"], .shell-sidebar'
  ) as HTMLElement | null;
  if (!overlay) return null;

  let cur: HTMLElement | null = target;
  while (cur && cur !== overlay.parentElement) {
    if (cur.classList.contains("ui-scroll-viewport")) {
      return cur;
    }
    const style = window.getComputedStyle(cur);
    const oy = style.overflowY;
    if ((oy === "auto" || oy === "scroll") && cur.scrollHeight > cur.clientHeight + 1) {
      return cur;
    }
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

function handleTouchMove(event: TouchEvent) {
  const target = event.target as HTMLElement | null;
  const scrollable = findScrollableInsideOverlay(target);
  if (!scrollable) {
    event.preventDefault();
  }
}

/**
 * Fallback scroll guard: even if an embedded <iframe> chains wheel scroll to the parent
 * window (where parent `wheel` listeners never fire), pin the window scroll position.
 */
function handleWindowScroll() {
  if (window.scrollY !== lockedScrollY || window.scrollX !== lockedScrollX) {
    window.scrollTo(lockedScrollX, lockedScrollY);
  }
}

/**
 * Ref-counted background scroll & shortcut lock for Modal, CommandPalette, and backdrop DropdownMenu.
 * Never mutates html/body `overflow` so `position: sticky` Sidebar & Topbar never jump.
 */
export function useBodyScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return;

    if (activeLockCount === 0) {
      lockedScrollY = window.scrollY;
      lockedScrollX = window.scrollX;
      document.documentElement.dataset.overlayLock = "true";
      window.addEventListener("wheel", handleWheel, { passive: false });
      window.addEventListener("touchmove", handleTouchMove, { passive: false });
      window.addEventListener("scroll", handleWindowScroll, { passive: true });
    }
    activeLockCount += 1;

    return () => {
      activeLockCount = Math.max(0, activeLockCount - 1);
      if (activeLockCount === 0) {
        delete document.documentElement.dataset.overlayLock;
        window.removeEventListener("wheel", handleWheel);
        window.removeEventListener("touchmove", handleTouchMove);
        window.removeEventListener("scroll", handleWindowScroll);
      }
    };
  }, [locked]);
}
