import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent, type TouchEvent } from "react";
import { createPortal } from "react-dom";
import {
  AlignLeft,
  BookmarkPlus,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clipboard,
  ClipboardPaste,
  Code2,
  Copy,
  Link2,
  Pin,
  Plus,
  Power,
  RotateCcw,
  Search,
  Trash2,
  X
} from "lucide-react";
import { Scroll, Tooltip, useBodyScrollLock, useToast } from "@malik/ui";
import type { ToolModalProps } from "../../core/types";
import { triggerNativeHaptic } from "../../lib/nativeBridge";
import { getClientRuntime } from "../../lib/runtime";
import {
  classifyClip,
  memoryActions,
  useMemoryStore,
  type ClipboardItem,
  type ClipKind,
  type NoteTaskItem
} from "./store";
import "./memory.css";

type SheetTab = "clips" | "notes";
type SheetPhase = "closed" | "entering" | "idle" | "closing";

const ENTER_MS = 320;
const EXIT_MS = 240;

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return "Az önce";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} dk`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} sa`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return "Dün";
  if (diffDay < 7) return `${diffDay} gün`;
  return new Date(ts).toLocaleDateString("tr-TR", { day: "2-digit", month: "short" });
}

function formatFullTime(ts: number): string {
  return new Date(ts).toLocaleString("tr-TR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function getNoteHeadline(text: string): string {
  const firstLine = text.split(/\r?\n/).find((line) => line.trim().length > 0) ?? text;
  return firstLine.trim();
}

function ClipKindIcon({ kind }: { kind: ClipKind }) {
  if (kind === "link") return <Link2 size={13} strokeWidth={1.85} aria-hidden="true" />;
  if (kind === "code") return <Code2 size={13} strokeWidth={1.85} aria-hidden="true" />;
  return <AlignLeft size={13} strokeWidth={1.85} aria-hidden="true" />;
}

export interface MemoryModalProps extends Partial<ToolModalProps> {
  open: boolean;
  onClose: () => void;
  /** Standalone frameless mini-window mode (opened via global Ctrl+Alt+V). */
  standalone?: boolean;
  /** Incremented each time the standalone window is shown so search input refocuses cleanly. */
  focusTick?: number;
  /** Called right after the exit animation finishes so Electron can hide the native window cleanly. */
  onExitComplete?: () => void;
}

export function MemoryModal({
  open,
  onClose,
  standalone = false,
  focusTick = 0,
  onExitComplete
}: MemoryModalProps) {
  const runtime = getClientRuntime();
  const { toast } = useToast();
  const { vault, watchingDesktop, watchingMobile, shortcutLabel } = useMemoryStore();
  const isWatching = runtime.kind === "desktop" ? watchingDesktop : watchingMobile;

  const [phase, setPhase] = useState<SheetPhase>(open ? "entering" : "closed");
  const [tab, setTab] = useState<SheetTab>("clips");
  const [search, setSearch] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Multi-select & inline clear confirmation state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [clearArmed, setClearArmed] = useState(false);
  const clearArmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);
  const lastTapRef = useRef<{ id: string; ts: number } | null>(null);
  const lastAnchorIdRef = useRef<string | null>(null);

  // Notes split-pane state
  const [noteInput, setNoteInput] = useState("");
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [showCompleted, setShowCompleted] = useState(false);

  // Native-grade mobile Master-Detail sheet state (<= 680px)
  const [isMobileSheet, setIsMobileSheet] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? runtime.kind === "mobile" || window.innerWidth <= 680
      : false
  );
  const [mobileView, setMobileView] = useState<"list" | "detail">("list");
  const [sheetDragY, setSheetDragY] = useState(0);
  const [isDraggingSheet, setIsDraggingSheet] = useState(false);
  const [isSwipingOut, setIsSwipingOut] = useState(false);
  const dragStartRef = useRef<{ y: number; ts: number } | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia("(max-width: 680px)");
    const sync = () => setIsMobileSheet(runtime.kind === "mobile" || mql.matches);
    sync();
    mql.addEventListener("change", sync);
    return () => mql.removeEventListener("change", sync);
  }, [runtime.kind]);

  const paletteRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const noteInputRef = useRef<HTMLInputElement>(null);
  const noteEditorRef = useRef<HTMLTextAreaElement>(null);
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const wasOpenRef = useRef(open);
  const prevNoteIdRef = useRef<string | null>(null);
  const watchingMobileRef = useRef(watchingMobile);
  watchingMobileRef.current = watchingMobile;
  const runtimeKindRef = useRef(runtime.kind);
  runtimeKindRef.current = runtime.kind;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onExitCompleteRef = useRef(onExitComplete);
  onExitCompleteRef.current = onExitComplete;

  useBodyScrollLock(!standalone && phase !== "closed");

  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (open) {
      wasOpenRef.current = true;
      setSheetDragY(0);
      setIsDraggingSheet(false);
      setIsSwipingOut(false);
      setPhase("entering");
      setSelectedIdx(0);
      if (runtimeKindRef.current === "mobile" && watchingMobileRef.current) {
        void memoryActions.captureFromSystemClipboard(true);
      }
      timerRef.current = setTimeout(() => setPhase("idle"), ENTER_MS);
      return;
    }

    if (!wasOpenRef.current) {
      setPhase("closed");
      return;
    }

    wasOpenRef.current = false;
    setPhase("closing");
    timerRef.current = setTimeout(() => {
      setPhase("closed");
      setSheetDragY(0);
      setIsDraggingSheet(false);
      setIsSwipingOut(false);
      onExitCompleteRef.current?.();
    }, EXIT_MS);
  }, [open]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (clearArmTimerRef.current) clearTimeout(clearArmTimerRef.current);
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    };
  }, []);

  // Reset multi-select and inline clear arm when switching tabs or closing
  useEffect(() => {
    setSelectedIds(new Set());
    setClearArmed(false);
    lastAnchorIdRef.current = null;
    if (clearArmTimerRef.current) {
      clearTimeout(clearArmTimerRef.current);
      clearArmTimerRef.current = null;
    }
  }, [tab, open]);

  useEffect(() => {
    if (!open) return;
    setSelectedIdx(0);
    setMobileView("list");
    // Avoid auto-popping the virtual keyboard on mobile when opening the sheet
    if (isMobileSheet) return;
    const id = window.setTimeout(() => {
      if (tab === "clips") searchInputRef.current?.focus();
      else noteInputRef.current?.focus();
    }, 36);
    return () => window.clearTimeout(id);
  }, [open, tab, focusTick, isMobileSheet]);

  const filteredClips = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr-TR");
    const sorted = [...vault.clips].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });
    if (!q) return sorted;
    return sorted.filter((c) => c.text.toLocaleLowerCase("tr-TR").includes(q));
  }, [vault.clips, search]);

  const { activeNotes, completedNotes } = useMemo(() => {
    const active: NoteTaskItem[] = [];
    const done: NoteTaskItem[] = [];
    for (const n of vault.notes) {
      if (n.done) done.push(n);
      else active.push(n);
    }
    active.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });
    done.sort((a, b) => b.updatedAt - a.updatedAt);
    return { activeNotes: active, completedNotes: done };
  }, [vault.notes]);

  const allOrderedNotes = useMemo(
    () => [...activeNotes, ...completedNotes],
    [activeNotes, completedNotes]
  );

  const selectedNote = useMemo(() => {
    if (selectedNoteId) {
      const found = allOrderedNotes.find((n) => n.id === selectedNoteId);
      if (found) return found;
    }
    return activeNotes[0] ?? completedNotes[0] ?? null;
  }, [selectedNoteId, allOrderedNotes, activeNotes, completedNotes]);

  const selectedNoteIdVal = selectedNote?.id ?? null;
  const selectedNoteText = selectedNote?.text ?? "";

  // Keep right-pane editor draft synced when switching notes or receiving remote updates
  useEffect(() => {
    const switchedNote = prevNoteIdRef.current !== selectedNoteIdVal;
    prevNoteIdRef.current = selectedNoteIdVal;
    if (switchedNote) {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      setNoteDraft(selectedNoteText);
      return;
    }
    if (document.activeElement !== noteEditorRef.current) {
      setNoteDraft(selectedNoteText);
    }
  }, [selectedNoteIdVal, selectedNoteText]);

  useEffect(() => {
    if (selectedIdx >= filteredClips.length) {
      setSelectedIdx(Math.max(0, filteredClips.length - 1));
    }
  }, [filteredClips.length, selectedIdx]);

  const activeClip = filteredClips[selectedIdx] ?? null;

  const flushNoteDraft = useCallback(
    (id: string | undefined, value: string) => {
      if (!id) return;
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      const existing = allOrderedNotes.find((n) => n.id === id);
      if (!existing || existing.text === value.trim()) return;
      void memoryActions.updateNoteText(id, value);
    },
    [allOrderedNotes]
  );

  const handleNoteDraftChange = useCallback(
    (value: string) => {
      setNoteDraft(value);
      const id = selectedNote?.id;
      if (!id) return;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        saveTimerRef.current = null;
        if (value.trim()) {
          void memoryActions.updateNoteText(id, value);
        }
      }, 320);
    },
    [selectedNote?.id]
  );

  const dismissSheet = useCallback(() => {
    if (selectedNote) {
      flushNoteDraft(selectedNote.id, noteDraft);
    }
    onClose();
  }, [flushNoteDraft, noteDraft, onClose, selectedNote]);

  const handleSheetTouchStart = useCallback(
    (e: TouchEvent<HTMLElement>) => {
      if (!isMobileSheet || e.touches.length !== 1) return;
      const touch = e.touches[0];
      if (!touch) return;
      dragStartRef.current = { y: touch.clientY, ts: Date.now() };
      setIsDraggingSheet(true);
    },
    [isMobileSheet]
  );

  const handleSheetTouchMove = useCallback((e: TouchEvent<HTMLElement>) => {
    if (!dragStartRef.current || e.touches.length !== 1) return;
    const touch = e.touches[0];
    if (!touch) return;
    const dy = touch.clientY - dragStartRef.current.y;
    // Clamp upward drag to 0 so the bottom edge never lifts off the screen
    setSheetDragY(dy > 0 ? dy : 0);
  }, []);

  const handleToggleWatching = useCallback(() => {
    const next = !isWatching;
    if (runtime.kind === "desktop") {
      void memoryActions.setWatchingDesktop(next);
    } else {
      void memoryActions.setWatchingMobile(next);
    }
    toast({
      title: next ? "Pano takibi açıldı" : "Pano takibi kapatıldı",
      description: next
        ? runtime.kind === "desktop"
          ? "Kopyaladığın metinler otomatik kaydedilecek."
          : "Uygulamaya döndüğünde panondaki metin otomatik yakalanacak."
        : "Otomatik pano kaydı durduruldu.",
      variant: next ? "success" : "info",
      durationMs: 1800
    });
  }, [isWatching, runtime.kind, toast]);

  const handleSheetTouchEnd = useCallback(() => {
    const start = dragStartRef.current;
    dragStartRef.current = null;
    setIsDraggingSheet(false);
    if (!start) return;
    const elapsed = Math.max(1, Date.now() - start.ts);
    const velocity = sheetDragY / elapsed;
    const sheetHeight = paletteRef.current?.offsetHeight || 520;
    const dismissThreshold = Math.max(110, sheetHeight * 0.32);
    const flickThreshold = Math.max(72, sheetHeight * 0.2);
    if (sheetDragY >= dismissThreshold || (sheetDragY >= flickThreshold && velocity > 0.9)) {
      // Slide cleanly from current finger position straight off-screen (zero snap-back!)
      setIsSwipingOut(true);
      dismissSheet();
      return;
    }
    setSheetDragY(0);
  }, [sheetDragY, dismissSheet]);

  const handleCopyClip = useCallback(
    async (item: ClipboardItem, closeAfter = true) => {
      const ok = await memoryActions.copyClip(item.text);
      if (!ok) {
        toast({ title: "Panoya kopyalanamadı", variant: "warning", durationMs: 1800 });
        return;
      }
      setCopiedId(item.id);
      if (standalone && closeAfter) {
        dismissSheet();
        return;
      }
      toast({
        title: "Panoya kopyalandı",
        description: item.text.length > 64 ? `${item.text.slice(0, 64)}…` : item.text,
        variant: "success",
        durationMs: 1500
      });
      window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1300);
    },
    [dismissSheet, standalone, toast]
  );

  const handleCaptureClipboard = useCallback(async () => {
    const res = await memoryActions.captureFromSystemClipboard();
    if (!res.ok) {
      toast({
        title: "Pano izni gerekli",
        description: "Tarayıcı veya sistem pano okumaya izin vermedi.",
        variant: "warning"
      });
      return;
    }
    if (res.empty) {
      toast({ title: "Pano boş", variant: "info", durationMs: 1600 });
    } else if (res.added) {
      toast({ title: "Panodan kaydedildi", variant: "success", durationMs: 1600 });
    } else {
      toast({ title: "Bu metin zaten en üstte", variant: "info", durationMs: 1500 });
    }
  }, [toast]);

  const handleAddNote = useCallback(async () => {
    if (!noteInput.trim()) return;
    const ok = await memoryActions.addNote(noteInput);
    if (ok) {
      setNoteInput("");
      setSelectedNoteId(null);
      noteInputRef.current?.focus();
    }
  }, [noteInput]);

  const selectionMode = selectedIds.size > 0;

  const currentTabIds = useMemo(
    () =>
      tab === "clips"
        ? filteredClips.map((c) => c.id)
        : [
            ...activeNotes.map((n) => n.id),
            ...(showCompleted ? completedNotes.map((n) => n.id) : [])
          ],
    [tab, filteredClips, activeNotes, completedNotes, showCompleted]
  );

  // Drop stale selected IDs if items were removed or filtered away
  useEffect(() => {
    if (selectedIds.size === 0) return;
    const valid = new Set(currentTabIds);
    let changed = false;
    const next = new Set<string>();
    for (const id of selectedIds) {
      if (valid.has(id)) next.add(id);
      else changed = true;
    }
    if (changed) setSelectedIds(next);
  }, [currentTabIds, selectedIds]);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
    lastAnchorIdRef.current = null;
  }, []);

  const toggleSelectItem = useCallback(
    (id: string, shiftKey = false) => {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (shiftKey && lastAnchorIdRef.current) {
          const a = currentTabIds.indexOf(lastAnchorIdRef.current);
          const b = currentTabIds.indexOf(id);
          if (a !== -1 && b !== -1) {
            const [lo, hi] = a <= b ? [a, b] : [b, a];
            for (let i = lo; i <= hi; i += 1) {
              const target = currentTabIds[i];
              if (target) next.add(target);
            }
            return next;
          }
        }
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      lastAnchorIdRef.current = id;
    },
    [currentTabIds]
  );

  const toggleSelectAll = useCallback(() => {
    if (currentTabIds.length === 0) return;
    const allSelected = currentTabIds.every((id) => selectedIds.has(id));
    if (allSelected) {
      clearSelection();
    } else {
      setSelectedIds(new Set(currentTabIds));
    }
  }, [currentTabIds, selectedIds, clearSelection]);

  const cancelLongPress = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressStartRef.current = null;
  }, []);

  const handleRowPointerDown = useCallback(
    (id: string, e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      longPressTriggeredRef.current = false;
      cancelLongPress();
      longPressStartRef.current = { x: e.clientX, y: e.clientY };
      longPressTimerRef.current = setTimeout(() => {
        longPressTimerRef.current = null;
        longPressTriggeredRef.current = true;
        triggerNativeHaptic();
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.add(id);
          return next;
        });
        lastAnchorIdRef.current = id;
      }, 380);
    },
    [cancelLongPress]
  );

  const handleRowPointerMove = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      const start = longPressStartRef.current;
      if (!start) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) {
        cancelLongPress();
      }
    },
    [cancelLongPress]
  );

  const handleBulkDelete = useCallback(async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    if (tab === "clips") {
      await memoryActions.removeClips(ids);
    } else {
      await memoryActions.removeNotes(ids);
    }
    triggerNativeHaptic();
    clearSelection();
    toast({
      title: `${ids.length} öğe silindi`,
      variant: "info",
      durationMs: 1600
    });
  }, [selectedIds, tab, clearSelection, toast]);

  const handleBulkPinClips = useCallback(async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    const selectedItems = vault.clips.filter((c) => selectedIds.has(c.id));
    const shouldPin = selectedItems.some((c) => !c.pinned);
    await memoryActions.pinClips(ids, shouldPin);
    triggerNativeHaptic();
    clearSelection();
    toast({
      title: shouldPin ? `${ids.length} kayıt sabitlendi` : `${ids.length} sabitleme kaldırıldı`,
      variant: "success",
      durationMs: 1500
    });
  }, [selectedIds, vault.clips, clearSelection, toast]);

  const handleBulkToggleNotesDone = useCallback(async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    const selectedItems = vault.notes.filter((n) => selectedIds.has(n.id));
    const shouldDone = selectedItems.some((n) => !n.done);
    await memoryActions.setNotesDone(ids, shouldDone);
    triggerNativeHaptic();
    clearSelection();
    toast({
      title: shouldDone ? `${ids.length} görev tamamlandı` : `${ids.length} görev tekrar açıldı`,
      variant: "success",
      durationMs: 1500
    });
  }, [selectedIds, vault.notes, clearSelection, toast]);

  const handleToggleNoteDoneWithToast = useCallback(
    async (note: NoteTaskItem) => {
      await memoryActions.toggleNoteDone(note.id);
      triggerNativeHaptic();
      toast({
        title: note.done ? "Tekrar açıldı" : "Tamamlananlara taşındı",
        variant: "success",
        durationMs: 1400
      });
    },
    [toast]
  );

  const handleClearAll = useCallback(async () => {
    if (!clearArmed) {
      setClearArmed(true);
      if (clearArmTimerRef.current) clearTimeout(clearArmTimerRef.current);
      clearArmTimerRef.current = setTimeout(() => {
        setClearArmed(false);
        clearArmTimerRef.current = null;
      }, 3500);
      return;
    }

    if (clearArmTimerRef.current) {
      clearTimeout(clearArmTimerRef.current);
      clearArmTimerRef.current = null;
    }
    setClearArmed(false);
    clearSelection();

    if (tab === "clips") {
      await memoryActions.clearAllClips();
      toast({ title: "Kalıcı pano temizlendi", variant: "info", durationMs: 1600 });
    } else {
      await memoryActions.clearAllNotes();
      toast({ title: "Aklımdakiler temizlendi", variant: "info", durationMs: 1600 });
    }
    triggerNativeHaptic();
  }, [clearArmed, clearSelection, tab, toast]);

  // Keyboard navigation: Esc, Tab, Ctrl+A, Delete (selection), ArrowUp/Down + Enter (in clips)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (selectionMode) {
          clearSelection();
          return;
        }
        dismissSheet();
        return;
      }

      const activeTag = (document.activeElement?.tagName || "").toUpperCase();
      const inEditable = activeTag === "INPUT" || activeTag === "TEXTAREA";

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a" && !inEditable) {
        if (currentTabIds.length > 0) {
          e.preventDefault();
          setSelectedIds(new Set(currentTabIds));
        }
        return;
      }

      if ((e.key === "Delete" || e.key === "Backspace") && selectionMode && !inEditable) {
        e.preventDefault();
        void handleBulkDelete();
        return;
      }

      if (e.key === "Tab" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (activeTag !== "TEXTAREA") {
          e.preventDefault();
          setTab((prev) => (prev === "clips" ? "notes" : "clips"));
          return;
        }
        // Trap Tab inside palette when focused in multiline note editor
        const box = paletteRef.current;
        if (box) {
          const focusables = Array.from(
            box.querySelectorAll<HTMLElement>(
              'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
            )
          );
          if (focusables.length > 0) {
            const first = focusables[0]!;
            const last = focusables[focusables.length - 1]!;
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last.focus();
              return;
            }
            if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first.focus();
              return;
            }
          }
        }
      }

      if (tab === "clips" && filteredClips.length > 0 && !selectionMode) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setSelectedIdx((prev) => {
            const next = (prev + 1) % filteredClips.length;
            rowRefs.current[next]?.scrollIntoView({ block: "nearest" });
            return next;
          });
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          setSelectedIdx((prev) => {
            const next = (prev - 1 + filteredClips.length) % filteredClips.length;
            rowRefs.current[next]?.scrollIntoView({ block: "nearest" });
            return next;
          });
        } else if (e.key === "Enter" && !e.shiftKey) {
          const item = filteredClips[selectedIdx];
          if (item) {
            e.preventDefault();
            void handleCopyClip(item, true);
          }
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    open,
    tab,
    filteredClips,
    selectedIdx,
    selectionMode,
    currentTabIds,
    clearSelection,
    dismissSheet,
    handleCopyClip,
    handleBulkDelete
  ]);

  if (phase === "closed") return null;

  const animClass =
    phase === "entering" ? " is-entering" : phase === "closing" ? " is-closing" : "";
  const activeClipKind = activeClip ? classifyClip(activeClip.text) : "text";
  const activeLineCount = activeClip ? activeClip.text.split(/\r?\n/).length : 0;
  const allCurrentSelected =
    currentTabIds.length > 0 && currentTabIds.every((id) => selectedIds.has(id));
  const selectedClipsNeedPin =
    tab === "clips" && vault.clips.some((c) => selectedIds.has(c.id) && !c.pinned);
  const selectedNotesNeedDone =
    tab === "notes" && vault.notes.some((n) => selectedIds.has(n.id) && !n.done);

  const renderSelectionFooter = () => (
    <footer className="mem-foot is-selection">
      <div className="mem-sel-left">
        <button
          type="button"
          className="mem-sel-close"
          onClick={clearSelection}
          aria-label="Seçimi iptal et"
        >
          <X size={13} strokeWidth={2.2} aria-hidden="true" />
        </button>
        <span className="mem-sel-count">{selectedIds.size} seçili</span>
        <button type="button" className="mem-sel-all" onClick={toggleSelectAll}>
          {allCurrentSelected ? "Bırak" : "Tümü"}
        </button>
      </div>

      <div className="mem-sel-actions">
        {tab === "clips" ? (
          <button
            type="button"
            className="mem-sel-btn"
            onClick={() => void handleBulkPinClips()}
          >
            <Pin size={12} strokeWidth={2} aria-hidden="true" />
            <span>{selectedClipsNeedPin ? "Sabitle" : "Kaldır"}</span>
          </button>
        ) : (
          <button
            type="button"
            className="mem-sel-btn"
            onClick={() => void handleBulkToggleNotesDone()}
          >
            <CheckCheck size={13} strokeWidth={2} aria-hidden="true" />
            <span>{selectedNotesNeedDone ? "Tamamla" : "Geri Aç"}</span>
          </button>
        )}

        <button
          type="button"
          className="mem-sel-btn is-danger"
          onClick={() => void handleBulkDelete()}
        >
          <Trash2 size={12} strokeWidth={2} aria-hidden="true" />
          <span>Sil ({selectedIds.size})</span>
        </button>
      </div>
    </footer>
  );

  const showMobileDetail = isMobileSheet && mobileView === "detail";
  const currentTabItemCount =
    tab === "clips" ? filteredClips.length : activeNotes.length + (showCompleted ? completedNotes.length : 0);
  const mobileHeightClass =
    isMobileSheet && !showMobileDetail
      ? currentTabItemCount === 0
        ? " is-compact"
        : currentTabItemCount <= 3
          ? " is-medium"
          : ""
      : "";

  const sheetStyle = isMobileSheet
    ? isSwipingOut
      ? {
          transform: "translateY(100%)",
          transition: "transform 240ms cubic-bezier(0.32, 0.72, 0, 1)"
        }
      : sheetDragY > 0 || isDraggingSheet
        ? {
            transform: `translateY(${sheetDragY}px)`,
            transition: isDraggingSheet ? "none" : "transform 260ms cubic-bezier(0.22, 1, 0.36, 1)"
          }
        : undefined
    : undefined;

  const scrimDragStyle = isMobileSheet
    ? isSwipingOut
      ? { opacity: 0, transition: "opacity 220ms ease-out" }
      : isDraggingSheet && sheetDragY > 0
        ? { opacity: Math.max(0.15, 1 - sheetDragY / 420), transition: "none" }
        : phase === "idle"
          ? { opacity: 1, transition: "opacity 260ms ease-out" }
          : undefined
    : undefined;

  const sheetContent = (
    <div
      ref={paletteRef}
      style={sheetStyle}
      className={`mem-palette${standalone ? " is-standalone" : ""}${isMobileSheet ? " is-mobile-sheet" : ""}${mobileHeightClass}${showMobileDetail ? " is-mobile-detail" : ""}${isDraggingSheet ? " is-dragging" : ""}${isSwipingOut ? " is-swiping-out" : ""}${animClass}`}
      role="dialog"
      aria-modal="true"
      aria-label="Hafıza — Pano ve Aklımdakiler"
    >
      {/* Mobile Bottom-Sheet Swipe-Down Drag Handle */}
      {isMobileSheet && (
        <div
          className="mem-drag-handle-wrap"
          aria-hidden="true"
          onTouchStart={handleSheetTouchStart}
          onTouchMove={handleSheetTouchMove}
          onTouchEnd={handleSheetTouchEnd}
          onTouchCancel={handleSheetTouchEnd}
        >
          <span className="mem-drag-handle" />
        </div>
      )}

      {/* Top Bar (switches cleanly to native Back bar when inspecting/editing on mobile) */}
      {showMobileDetail ? (
        <header
          className="mem-mobile-detail-bar"
          onTouchStart={handleSheetTouchStart}
          onTouchMove={handleSheetTouchMove}
          onTouchEnd={handleSheetTouchEnd}
          onTouchCancel={handleSheetTouchEnd}
        >
          <button
            type="button"
            className="mem-mobile-back"
            onClick={() => {
              if (tab === "notes" && selectedNote) {
                flushNoteDraft(selectedNote.id, noteDraft);
              }
              setMobileView("list");
            }}
          >
            <ChevronLeft size={16} strokeWidth={2.1} aria-hidden="true" />
            <span>Geri</span>
          </button>
          <span className="mem-mobile-detail-title">
            {tab === "clips" ? "Pano Detayı" : "Not Düzenle"}
          </span>
          <span aria-hidden="true" />
        </header>
      ) : (
      <header className="mem-head">
        {isMobileSheet && (
          <div
            className="mem-mobile-top-row"
            onTouchStart={handleSheetTouchStart}
            onTouchMove={handleSheetTouchMove}
            onTouchEnd={handleSheetTouchEnd}
            onTouchCancel={handleSheetTouchEnd}
          >
            <div className="mem-mobile-brand">
              <strong>Hafıza</strong>
              <span>Bulut senkron</span>
            </div>
            <div className="mem-head-right">
              <button
                type="button"
                className={`mem-watch-pill${isWatching ? " is-live" : ""}`}
                onClick={handleToggleWatching}
              >
                <Power size={12} strokeWidth={2.1} aria-hidden="true" />
                <span>{isWatching ? "İzleniyor" : "Kapalı"}</span>
              </button>
              <button
                type="button"
                className="mem-capture-btn"
                onClick={() => void handleCaptureClipboard()}
                aria-label="Panodan al"
              >
                <ClipboardPaste size={13} strokeWidth={1.9} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        <div className="mem-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "clips"}
            className={`mem-tab${tab === "clips" ? " is-active" : ""}`}
            onClick={() => {
              setTab("clips");
              setMobileView("list");
            }}
          >
            <Clipboard size={13} strokeWidth={1.9} aria-hidden="true" />
            <span>Kalıcı Pano</span>
            <span className="mem-tab-count">{vault.clips.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "notes"}
            className={`mem-tab${tab === "notes" ? " is-active" : ""}`}
            onClick={() => {
              setTab("notes");
              setMobileView("list");
            }}
          >
            <BookmarkPlus size={13} strokeWidth={1.9} aria-hidden="true" />
            <span>Aklımdakiler</span>
            <span className="mem-tab-count">{activeNotes.length}</span>
          </button>
        </div>

        {!isMobileSheet && (
          <div className="mem-head-right">
            {runtime.kind === "desktop" ? (
              <Tooltip
                content={
                  isWatching
                    ? "Pano takibi açık · Kapatmak için tıkla"
                    : "Pano takibi kapalı · Açmak için tıkla"
                }
                placement="bottom"
              >
                <button
                  type="button"
                  className={`mem-watch-pill${isWatching ? " is-live" : ""}`}
                  onClick={handleToggleWatching}
                >
                  <Power size={12} strokeWidth={2.1} aria-hidden="true" />
                  <span>{isWatching ? "İzleniyor" : "Kapalı"}</span>
                </button>
              </Tooltip>
            ) : (
              <button
                type="button"
                className="mem-capture-btn"
                onClick={() => void handleCaptureClipboard()}
              >
                <ClipboardPaste size={13} strokeWidth={1.9} aria-hidden="true" />
                <span>Panodan Al</span>
              </button>
            )}

            <button
              type="button"
              className="mem-close"
              onClick={dismissSheet}
              aria-label="Hafıza penceresini kapat"
            >
              <X size={14} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        )}
      </header>
      )}

      {/* TAB 1: SPLIT-PANE CLOUD CLIPBOARD (Desktop) / MASTER-DETAIL CARDS (Mobile) */}
      {tab === "clips" ? (
        <>
          {!showMobileDetail && (
          <div className="mem-input-bar">
            <Search size={15} strokeWidth={1.85} className="mem-input-ico" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="text"
              className="mem-input"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSelectedIdx(0);
              }}
              placeholder="Panoda ara..."
              aria-label="Panoda ara"
            />
            {search && (
              <button
                type="button"
                className="mem-input-clear"
                onClick={() => setSearch("")}
                aria-label="Aramayı temizle"
              >
                <X size={12} strokeWidth={2} aria-hidden="true" />
              </button>
            )}
            {runtime.kind === "desktop" && (
              <Tooltip content="Mevcut panoyu şimdi yakala" placement="bottom">
                <button
                  type="button"
                  className="mem-input-action"
                  onClick={() => void handleCaptureClipboard()}
                  aria-label="Mevcut panoyu yakala"
                >
                  <ClipboardPaste size={13} strokeWidth={1.85} aria-hidden="true" />
                </button>
              </Tooltip>
            )}
            <kbd className="mem-esc-kbd">ESC</kbd>
          </div>
          )}

          {!showMobileDetail && !isWatching && (
            <div className="mem-paused-bar">
              <span>
                {runtime.kind === "desktop"
                  ? "Pano takibi kapalı — yeni kopyalamalar otomatik kaydedilmiyor."
                  : "Otomatik pano yakalama kapalı."}
              </span>
              <button
                type="button"
                className="mem-paused-enable"
                onClick={handleToggleWatching}
              >
                Aç
              </button>
            </div>
          )}

          {filteredClips.length === 0 ? (
            <div className="mem-empty">
              <div className="mem-empty-ico" aria-hidden="true">
                <Clipboard size={20} strokeWidth={1.6} />
              </div>
              <strong>{search ? "Eşleşen pano kaydı yok" : "Kalıcı pano henüz boş"}</strong>
              <p>
                {search
                  ? "Farklı bir kelimeyle arayabilirsin."
                  : runtime.kind === "desktop"
                    ? "Windows'ta kopyaladığın her metin otomatik buraya düşer ve telefonunla eşitlenir."
                    : "Üstteki \"Panodan Al\" ile kopyaladığın metni buluta kaydet — PC'de anında görünür."}
              </p>
            </div>
          ) : (
            <div className="mem-split">
              <Scroll className="mem-split-list" fadeEdges>
                <div className="mem-list-pad" role="listbox" aria-label="Pano geçmişi">
                  {filteredClips.map((item, idx) => {
                    const kind = classifyClip(item.text);
                    const isSelected = idx === selectedIdx;
                    const isMultiSelected = selectedIds.has(item.id);
                    const isCopied = copiedId === item.id;
                    const singleLine = item.text.trim().replace(/\s+/g, " ");
                    const sourceLabel =
                      item.source === "mobile" ? "Mobil" : item.source === "web" ? "Web" : "PC";

                    if (isMobileSheet) {
                      return (
                        <div
                          key={item.id}
                          className={`mem-mobile-card${item.pinned ? " is-pinned" : ""}${isSelected && !selectionMode ? " is-focused" : ""}${isMultiSelected ? " is-multi-selected" : ""}${isCopied ? " is-copied" : ""}`}
                          onPointerDown={(e) => handleRowPointerDown(item.id, e)}
                          onPointerMove={handleRowPointerMove}
                          onPointerUp={cancelLongPress}
                          onPointerCancel={cancelLongPress}
                          onContextMenu={(e) => e.preventDefault()}
                        >
                          <button
                            type="button"
                            className="mem-mobile-card-main"
                            onClick={() => {
                              if (longPressTriggeredRef.current) {
                                longPressTriggeredRef.current = false;
                                return;
                              }
                              if (selectionMode) {
                                toggleSelectItem(item.id);
                                return;
                              }
                              setSelectedIdx(idx);
                              const now = Date.now();
                              const prev = lastTapRef.current;
                              if (prev && prev.id === item.id && now - prev.ts <= 340) {
                                lastTapRef.current = null;
                                void handleCopyClip(item, false);
                              } else {
                                lastTapRef.current = { id: item.id, ts: now };
                              }
                            }}
                          >
                            {selectionMode ? (
                              <span
                                className={`mem-sel-box${isMultiSelected ? " is-checked" : ""}`}
                                aria-hidden="true"
                              >
                                {isMultiSelected && <Check size={12} strokeWidth={2.6} />}
                              </span>
                            ) : (
                              <span className={`mem-item-ico is-${kind}`}>
                                {isCopied ? (
                                  <Check size={13} strokeWidth={2.4} aria-hidden="true" />
                                ) : (
                                  <ClipKindIcon kind={kind} />
                                )}
                              </span>
                            )}
                            <span className="mem-mobile-card-copy">
                              <span className={`mem-mobile-card-text is-${kind}`}>
                                {item.text.trim()}
                              </span>
                              <span className="mem-mobile-card-meta">
                                {isCopied ? (
                                  <span className="is-copied-label">Kopyalandı</span>
                                ) : (
                                  <>
                                    {item.pinned && (
                                      <Pin
                                        size={10}
                                        strokeWidth={2.2}
                                        className="mem-pin-mark"
                                        aria-hidden="true"
                                      />
                                    )}
                                    <span>{sourceLabel}</span>
                                    <span>·</span>
                                    <span>{formatRelativeTime(item.updatedAt)}</span>
                                  </>
                                )}
                              </span>
                            </span>
                          </button>

                          {!selectionMode && (
                            <button
                              type="button"
                              className="mem-mobile-card-open"
                              aria-label="Detayı aç"
                              onClick={() => {
                                setSelectedIdx(idx);
                                setMobileView("detail");
                              }}
                            >
                              <ChevronRight size={16} strokeWidth={1.9} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      );
                    }

                    return (
                      <button
                        key={item.id}
                        ref={(el) => {
                          rowRefs.current[idx] = el;
                        }}
                        type="button"
                        role="option"
                        aria-selected={selectionMode ? isMultiSelected : isSelected}
                        className={`mem-list-item${item.pinned ? " is-pinned" : ""}${isSelected && !selectionMode ? " is-selected" : ""}${isMultiSelected ? " is-multi-selected" : ""}${selectionMode ? " in-select-mode" : ""}`}
                        onPointerDown={(e) => handleRowPointerDown(item.id, e)}
                        onPointerMove={handleRowPointerMove}
                        onPointerUp={cancelLongPress}
                        onPointerCancel={cancelLongPress}
                        onClick={(e: MouseEvent<HTMLButtonElement>) => {
                          if (longPressTriggeredRef.current) {
                            longPressTriggeredRef.current = false;
                            return;
                          }
                          if (selectionMode || e.ctrlKey || e.metaKey || e.shiftKey) {
                            e.preventDefault();
                            toggleSelectItem(item.id, e.shiftKey);
                            return;
                          }
                          setSelectedIdx(idx);
                          lastAnchorIdRef.current = item.id;
                        }}
                        onDoubleClick={() => {
                          if (selectionMode) return;
                          void handleCopyClip(item, true);
                        }}
                      >
                        <span
                          className={`mem-row-check${isMultiSelected ? " is-checked" : ""}`}
                          role="checkbox"
                          aria-checked={isMultiSelected}
                          aria-label="Seç"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelectItem(item.id, e.shiftKey);
                          }}
                        >
                          {isMultiSelected && <Check size={11} strokeWidth={2.7} aria-hidden="true" />}
                        </span>
                        <span className={`mem-item-ico is-${kind}`}>
                          {isCopied ? (
                            <Check size={12} strokeWidth={2.4} aria-hidden="true" />
                          ) : (
                            <ClipKindIcon kind={kind} />
                          )}
                        </span>
                        <span className="mem-item-title">{singleLine}</span>
                        <span className="mem-item-end">
                          {item.pinned && (
                            <Pin size={11} strokeWidth={2.1} className="mem-pin-mark" aria-hidden="true" />
                          )}
                          <span className="mem-item-time">{formatRelativeTime(item.updatedAt)}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </Scroll>

              {activeClip && (
                <aside className="mem-preview" aria-label="Seçili pano önizlemesi">
                  <Scroll className="mem-preview-scroll" fadeEdges>
                    <div className={`mem-preview-text is-${activeClipKind}`}>
                      {activeClip.text}
                    </div>
                  </Scroll>

                  <div className="mem-preview-meta">
                    <div className="mem-meta-pair">
                      <span>Kaynak</span>
                      <strong>
                        {activeClip.source === "mobile"
                          ? "Mobil"
                          : activeClip.source === "web"
                            ? "Web"
                            : "Masaüstü"}
                      </strong>
                    </div>
                    <div className="mem-meta-pair">
                      <span>Tarih</span>
                      <strong className="is-mono">{formatFullTime(activeClip.updatedAt)}</strong>
                    </div>
                    <div className="mem-meta-pair">
                      <span>Boyut</span>
                      <strong className="is-mono">
                        {activeClip.text.length} krk
                        {activeLineCount > 1 ? ` · ${activeLineCount} satır` : ""}
                      </strong>
                    </div>
                  </div>

                  <div className="mem-preview-actions">
                    <button
                      type="button"
                      className="mem-act-primary"
                      onClick={() => void handleCopyClip(activeClip, true)}
                    >
                      {copiedId === activeClip.id ? (
                        <Check size={13} strokeWidth={2.3} aria-hidden="true" />
                      ) : (
                        <Copy size={13} strokeWidth={2} aria-hidden="true" />
                      )}
                      <span>{copiedId === activeClip.id ? "Kopyalandı" : "Kopyala"}</span>
                    </button>

                    <Tooltip
                      content={activeClip.pinned ? "Sabitlemeyi kaldır" : "Sabitle"}
                      placement="top"
                    >
                      <button
                        type="button"
                        className={`mem-act-icon${activeClip.pinned ? " is-active" : ""}`}
                        aria-label={activeClip.pinned ? "Sabitlemeyi kaldır" : "Sabitle"}
                        onClick={() => void memoryActions.togglePinClip(activeClip.id)}
                      >
                        <Pin size={14} strokeWidth={1.9} aria-hidden="true" />
                      </button>
                    </Tooltip>

                    <Tooltip content="Aklımdakilere aktar" placement="top">
                      <button
                        type="button"
                        className="mem-act-icon"
                        aria-label="Aklımdakilere aktar"
                        onClick={() => {
                          void memoryActions.promoteClipToNote(activeClip.id).then((ok) => {
                            if (ok) {
                              toast({
                                title: "Aklımdakilere eklendi",
                                variant: "success",
                                durationMs: 1500
                              });
                            }
                          });
                        }}
                      >
                        <BookmarkPlus size={14} strokeWidth={1.9} aria-hidden="true" />
                      </button>
                    </Tooltip>

                    <Tooltip content="Sil" placement="top">
                      <button
                        type="button"
                        className="mem-act-icon is-danger"
                        aria-label="Sil"
                        onClick={() => {
                          void memoryActions.removeClip(activeClip.id);
                          if (isMobileSheet) setMobileView("list");
                        }}
                      >
                        <Trash2 size={14} strokeWidth={1.9} aria-hidden="true" />
                      </button>
                    </Tooltip>
                  </div>
                </aside>
              )}
            </div>
          )}

          {selectionMode ? (
            renderSelectionFooter()
          ) : (
            <footer className="mem-foot">
              <div className="mem-foot-hints">
                {runtime.kind === "desktop" ? (
                  <>
                    <span>
                      <kbd>2× Tık</kbd> kopyala
                    </span>
                    <span>
                      <kbd>Ctrl+Tık</kbd> seç
                    </span>
                    <span>
                      <kbd>Tab</kbd> sekme
                    </span>
                    {shortcutLabel && (
                      <span>
                        <kbd>{shortcutLabel}</kbd> hızlı aç
                      </span>
                    )}
                  </>
                ) : (
                  <span>Çift dokun: kopyala · Basılı tut: seç</span>
                )}
              </div>
              {vault.clips.length > 0 && (
                <button
                  type="button"
                  className={`mem-foot-clear${clearArmed ? " is-armed" : ""}`}
                  onClick={() => void handleClearAll()}
                >
                  {clearArmed ? "Tümünü sil?" : "Temizle"}
                </button>
              )}
            </footer>
          )}
        </>
      ) : (
        /* TAB 2: SPLIT-PANE QUICK NOTES & TASKS (AKLIMDAKİLER) */
        <>
          {!showMobileDetail && (
          <form
            className="mem-input-bar"
            onSubmit={(e) => {
              e.preventDefault();
              void handleAddNote();
            }}
          >
            <Plus size={15} strokeWidth={2} className="mem-input-ico is-accent" aria-hidden="true" />
            <input
              ref={noteInputRef}
              type="text"
              className="mem-input"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Aklına geleni yaz, Enter'a bas..."
              aria-label="Yeni not veya görev ekle"
            />
            {noteInput.trim() ? (
              <button type="submit" className="mem-add-btn">
                Ekle
              </button>
            ) : (
              <kbd className="mem-esc-kbd">ESC</kbd>
            )}
          </form>
          )}

          {activeNotes.length === 0 && completedNotes.length === 0 ? (
            <div className="mem-empty">
              <div className="mem-empty-ico" aria-hidden="true">
                <BookmarkPlus size={20} strokeWidth={1.6} />
              </div>
              <strong>Unutulacak bir şey yok</strong>
              <p>
                Aklına gelen önemli bir fikir, yapılacak iş veya linki yukarıya yaz — PC ve
                telefonunda anında senkronlanır.
              </p>
            </div>
          ) : (
            <div className="mem-split">
              {/* Left: Clean Active + Collapsible Completed Notes */}
              <Scroll className="mem-split-list" fadeEdges>
                <div className="mem-list-pad">
                  {activeNotes.map((note) => {
                    const isSelected = selectedNote?.id === note.id;
                    const isMultiSelected = selectedIds.has(note.id);
                    return (
                      <div
                        key={note.id}
                        className={`mem-list-item mem-note-item${note.pinned ? " is-pinned" : ""}${isSelected && !selectionMode ? " is-selected" : ""}${isMultiSelected ? " is-multi-selected" : ""}${selectionMode ? " in-select-mode" : ""}`}
                        onPointerDown={(e) => handleRowPointerDown(note.id, e)}
                        onPointerMove={handleRowPointerMove}
                        onPointerUp={cancelLongPress}
                        onPointerCancel={cancelLongPress}
                        onContextMenu={isMobileSheet ? (e) => e.preventDefault() : undefined}
                        onClick={(e) => {
                          if (longPressTriggeredRef.current) {
                            longPressTriggeredRef.current = false;
                            return;
                          }
                          if (selectionMode || e.ctrlKey || e.metaKey || e.shiftKey) {
                            e.preventDefault();
                            toggleSelectItem(note.id, e.shiftKey);
                            return;
                          }
                          if (selectedNote && selectedNote.id !== note.id) {
                            flushNoteDraft(selectedNote.id, noteDraft);
                          }
                          setSelectedNoteId(note.id);
                          lastAnchorIdRef.current = note.id;
                          if (isMobileSheet) {
                            const now = Date.now();
                            const prev = lastTapRef.current;
                            if (prev && prev.id === note.id && now - prev.ts <= 340) {
                              lastTapRef.current = null;
                              void handleToggleNoteDoneWithToast(note);
                            } else {
                              lastTapRef.current = { id: note.id, ts: now };
                            }
                          }
                        }}
                        onDoubleClick={() => {
                          if (isMobileSheet || selectionMode) return;
                          void handleToggleNoteDoneWithToast(note);
                        }}
                      >
                        {selectionMode ? (
                          <span
                            className={`mem-sel-box${isMultiSelected ? " is-checked" : ""}`}
                            aria-hidden="true"
                          >
                            {isMultiSelected && <Check size={12} strokeWidth={2.6} />}
                          </span>
                        ) : (
                          <>
                            {!isMobileSheet && (
                              <span
                                className={`mem-row-check${isMultiSelected ? " is-checked" : ""}`}
                                role="checkbox"
                                aria-checked={isMultiSelected}
                                aria-label="Seç"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleSelectItem(note.id, e.shiftKey);
                                }}
                              >
                                {isMultiSelected && <Check size={11} strokeWidth={2.7} aria-hidden="true" />}
                              </span>
                            )}
                            <button
                              type="button"
                              className="mem-check"
                              aria-label="Tamamlandı olarak işaretle"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleToggleNoteDoneWithToast(note);
                              }}
                            />
                          </>
                        )}
                        <span className="mem-item-title">{getNoteHeadline(note.text)}</span>
                        <span className="mem-item-end">
                          {note.pinned && (
                            <Pin size={11} strokeWidth={2.1} className="mem-pin-mark" aria-hidden="true" />
                          )}
                          <span className="mem-item-time">{formatRelativeTime(note.updatedAt)}</span>
                          {isMobileSheet && !selectionMode && (
                            <button
                              type="button"
                              className="mem-mobile-note-open"
                              aria-label="Notu düzenle"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedNoteId(note.id);
                                setMobileView("detail");
                              }}
                            >
                              <ChevronRight size={15} strokeWidth={1.9} aria-hidden="true" />
                            </button>
                          )}
                        </span>
                      </div>
                    );
                  })}

                  {completedNotes.length > 0 && (
                    <div className="mem-done-group">
                      <div className="mem-done-head">
                        <button
                          type="button"
                          className="mem-done-toggle"
                          onClick={() => setShowCompleted((prev) => !prev)}
                        >
                          {showCompleted ? (
                            <ChevronDown size={13} strokeWidth={2} aria-hidden="true" />
                          ) : (
                            <ChevronRight size={13} strokeWidth={2} aria-hidden="true" />
                          )}
                          <span>Tamamlananlar ({completedNotes.length})</span>
                        </button>
                        <button
                          type="button"
                          className="mem-foot-clear"
                          onClick={() => void memoryActions.clearCompletedNotes()}
                        >
                          Temizle
                        </button>
                      </div>

                      {showCompleted &&
                        completedNotes.map((note) => {
                          const isSelected = selectedNote?.id === note.id;
                          const isMultiSelected = selectedIds.has(note.id);
                          return (
                            <div
                              key={note.id}
                              className={`mem-list-item mem-note-item is-done${isSelected && !selectionMode ? " is-selected" : ""}${isMultiSelected ? " is-multi-selected" : ""}${selectionMode ? " in-select-mode" : ""}`}
                              onPointerDown={(e) => handleRowPointerDown(note.id, e)}
                              onPointerMove={handleRowPointerMove}
                              onPointerUp={cancelLongPress}
                              onPointerCancel={cancelLongPress}
                              onContextMenu={isMobileSheet ? (e) => e.preventDefault() : undefined}
                              onClick={(e) => {
                                if (longPressTriggeredRef.current) {
                                  longPressTriggeredRef.current = false;
                                  return;
                                }
                                if (selectionMode || e.ctrlKey || e.metaKey || e.shiftKey) {
                                  e.preventDefault();
                                  toggleSelectItem(note.id, e.shiftKey);
                                  return;
                                }
                                if (selectedNote && selectedNote.id !== note.id) {
                                  flushNoteDraft(selectedNote.id, noteDraft);
                                }
                                setSelectedNoteId(note.id);
                                lastAnchorIdRef.current = note.id;
                                if (isMobileSheet) {
                                  const now = Date.now();
                                  const prev = lastTapRef.current;
                                  if (prev && prev.id === note.id && now - prev.ts <= 340) {
                                    lastTapRef.current = null;
                                    void handleToggleNoteDoneWithToast(note);
                                  } else {
                                    lastTapRef.current = { id: note.id, ts: now };
                                  }
                                }
                              }}
                              onDoubleClick={() => {
                                if (isMobileSheet || selectionMode) return;
                                void handleToggleNoteDoneWithToast(note);
                              }}
                            >
                              {selectionMode ? (
                                <span
                                  className={`mem-sel-box${isMultiSelected ? " is-checked" : ""}`}
                                  aria-hidden="true"
                                >
                                  {isMultiSelected && <Check size={12} strokeWidth={2.6} />}
                                </span>
                              ) : (
                                <>
                                  {!isMobileSheet && (
                                    <span
                                      className={`mem-row-check${isMultiSelected ? " is-checked" : ""}`}
                                      role="checkbox"
                                      aria-checked={isMultiSelected}
                                      aria-label="Seç"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        toggleSelectItem(note.id, e.shiftKey);
                                      }}
                                    >
                                      {isMultiSelected && <Check size={11} strokeWidth={2.7} aria-hidden="true" />}
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    className="mem-check is-checked"
                                    aria-label="Tamamlandı işaretini kaldır"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleToggleNoteDoneWithToast(note);
                                    }}
                                  >
                                    <Check size={11} strokeWidth={2.6} aria-hidden="true" />
                                  </button>
                                </>
                              )}
                              <span className="mem-item-title is-done">
                                {getNoteHeadline(note.text)}
                              </span>
                              {isMobileSheet && !selectionMode && (
                                <span className="mem-item-end">
                                  <button
                                    type="button"
                                    className="mem-mobile-note-open"
                                    aria-label="Notu düzenle"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedNoteId(note.id);
                                      setMobileView("detail");
                                    }}
                                  >
                                    <ChevronRight size={15} strokeWidth={1.9} aria-hidden="true" />
                                  </button>
                                </span>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              </Scroll>

              {/* Right: Live Auto-Save Multi-Line Note Editor & Actions */}
              {selectedNote && (
                <aside className="mem-preview" aria-label="Seçili not düzenleyici">
                  <textarea
                    ref={noteEditorRef}
                    className={`mem-note-editor${selectedNote.done ? " is-done" : ""}`}
                    value={noteDraft}
                    onChange={(e) => handleNoteDraftChange(e.target.value)}
                    onBlur={() => flushNoteDraft(selectedNote.id, noteDraft)}
                    placeholder="Not detaylarını buraya yazabilirsin — otomatik kaydedilir..."
                    aria-label="Not içeriği"
                  />

                  <div className="mem-preview-meta">
                    <div className="mem-meta-pair">
                      <span>Durum</span>
                      <strong className={selectedNote.done ? "" : "is-accent"}>
                        {selectedNote.done ? "Tamamlandı" : "Açık"}
                      </strong>
                    </div>
                    <div className="mem-meta-pair">
                      <span>Güncelleme</span>
                      <strong className="is-mono">{formatFullTime(selectedNote.updatedAt)}</strong>
                    </div>
                  </div>

                  <div className="mem-preview-actions">
                    <button
                      type="button"
                      className={selectedNote.done ? "mem-act-secondary" : "mem-act-primary"}
                      onClick={() => void memoryActions.toggleNoteDone(selectedNote.id)}
                    >
                      {selectedNote.done ? (
                        <RotateCcw size={13} strokeWidth={2} aria-hidden="true" />
                      ) : (
                        <Check size={13} strokeWidth={2.3} aria-hidden="true" />
                      )}
                      <span>{selectedNote.done ? "Tekrar Aç" : "Tamamla"}</span>
                    </button>

                    <Tooltip content="Kopyala" placement="top">
                      <button
                        type="button"
                        className="mem-act-icon"
                        aria-label="Kopyala"
                        onClick={() => {
                          void memoryActions.copyClip(noteDraft || selectedNote.text).then((ok) => {
                            if (ok) {
                              toast({ title: "Kopyalandı", variant: "success", durationMs: 1400 });
                            }
                          });
                        }}
                      >
                        <Copy size={14} strokeWidth={1.9} aria-hidden="true" />
                      </button>
                    </Tooltip>

                    <Tooltip
                      content={selectedNote.pinned ? "Sabitlemeyi kaldır" : "Başa sabitle"}
                      placement="top"
                    >
                      <button
                        type="button"
                        className={`mem-act-icon${selectedNote.pinned ? " is-active" : ""}`}
                        aria-label={selectedNote.pinned ? "Sabitlemeyi kaldır" : "Başa sabitle"}
                        onClick={() => void memoryActions.toggleNotePin(selectedNote.id)}
                      >
                        <Pin size={14} strokeWidth={1.9} aria-hidden="true" />
                      </button>
                    </Tooltip>

                    <Tooltip content="Sil" placement="top">
                      <button
                        type="button"
                        className="mem-act-icon is-danger"
                        aria-label="Sil"
                        onClick={() => {
                          void memoryActions.removeNote(selectedNote.id);
                          if (isMobileSheet) setMobileView("list");
                        }}
                      >
                        <Trash2 size={14} strokeWidth={1.9} aria-hidden="true" />
                      </button>
                    </Tooltip>
                  </div>
                </aside>
              )}
            </div>
          )}

          {selectionMode ? (
            renderSelectionFooter()
          ) : (
            <footer className="mem-foot">
              <div className="mem-foot-hints">
                {runtime.kind === "desktop" ? (
                  <>
                    <span>
                      <kbd>2× Tık</kbd> tamamla
                    </span>
                    <span>
                      <kbd>Ctrl+Tık</kbd> seç
                    </span>
                    <span>{activeNotes.length} açık</span>
                  </>
                ) : (
                  <span>Çift dokun: tamamla · Basılı tut: seç</span>
                )}
              </div>
              {vault.notes.length > 0 && (
                <button
                  type="button"
                  className={`mem-foot-clear${clearArmed ? " is-armed" : ""}`}
                  onClick={() => void handleClearAll()}
                >
                  {clearArmed ? "Tümünü sil?" : "Temizle"}
                </button>
              )}
            </footer>
          )}
        </>
      )}
    </div>
  );

  if (standalone) {
    return <div className="mem-standalone-host">{sheetContent}</div>;
  }

  return createPortal(
    <div className="mem-backdrop">
      <div
        className={`mem-scrim${isSwipingOut ? " is-swiping-out" : ""}${animClass}`}
        style={scrimDragStyle}
        aria-hidden="true"
        onMouseDown={() => {
          if (phase !== "closing") dismissSheet();
        }}
      />
      {sheetContent}
    </div>,
    document.body
  );
}
