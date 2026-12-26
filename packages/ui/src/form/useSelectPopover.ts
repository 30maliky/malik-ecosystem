import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useBodyScrollLock } from "../useBodyScrollLock.js";
import { computeSelectPopoverLayout } from "./selectOptions.js";

export interface UseSelectPopoverOptions {
  searchable: boolean;
  backdrop: boolean;
}

const POPOVER_EXIT_MS = 140;

/**
 * Shared popover lifecycle for Select / MultiSelect: open state, smooth exit transition,
 * fixed-position layout (recomputed on resize / scroll), outside-click dismissal,
 * search focus and body scroll lock.
 */
export function useSelectPopover({ searchable, backdrop }: UseSelectPopoverOptions) {
  const [open, setOpen] = useState(false);
  const [rendered, setRendered] = useState(false);
  const [closing, setClosing] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const [popoverStyle, setPopoverStyle] = useState<CSSProperties | undefined>(undefined);
  const [triggerStyle, setTriggerStyle] = useState<CSSProperties | undefined>(undefined);
  const [query, setQuery] = useState("");

  const rootRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const spotlightRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useBodyScrollLock(open && backdrop);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setClosing(false);
      return;
    }
    if (!rendered) return;
    setClosing(true);
    const timer = window.setTimeout(() => {
      setRendered(false);
      setClosing(false);
      setQuery("");
      setPopoverStyle(undefined);
      setTriggerStyle(undefined);
    }, POPOVER_EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [open, rendered]);

  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      const layout = computeSelectPopoverLayout({
        rect,
        viewportWidth: window.visualViewport?.width ?? window.innerWidth,
        viewportHeight: window.visualViewport?.height ?? window.innerHeight,
        windowInnerHeight: window.innerHeight,
        triggerFontSize: window.getComputedStyle(
          rootRef.current?.querySelector(".ui-select-trigger") ?? document.body
        ).fontSize
      });
      setTriggerStyle(layout.triggerStyle);
      setOpenUp(layout.openUp);
      setPopoverStyle(layout.popoverStyle);
    };

    updatePosition();

    if (searchable) {
      requestAnimationFrame(() => searchRef.current?.focus());
    }

    function handleOutsideClick(event: PointerEvent) {
      const target = event.target as Node;
      const insideRoot = rootRef.current?.contains(target);
      const insideMenu = popoverRef.current?.contains(target);
      const insideSpotlight = spotlightRef.current?.contains(target);
      if (!insideRoot && !insideMenu && !insideSpotlight) {
        setOpen(false);
      }
    }

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("pointerdown", handleOutsideClick);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("pointerdown", handleOutsideClick);
    };
  }, [open, searchable]);

  return {
    open,
    setOpen,
    rendered,
    closing,
    openUp,
    popoverStyle,
    triggerStyle,
    query,
    setQuery,
    rootRef,
    popoverRef,
    spotlightRef,
    searchRef
  };
}
