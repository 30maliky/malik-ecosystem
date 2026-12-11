import {
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  Check,
  Mic,
  Play,
  RotateCw,
  Shuffle,
  Square,
  Trash2,
  Undo2,
  Volume2
} from "lucide-react";

export function SpeakerIcon({ size = 15 }: { size?: number }) {
  return <Volume2 size={size} strokeWidth={1.8} aria-hidden="true" />;
}

export function RefreshIcon({ size = 14 }: { size?: number }) {
  return <RotateCw size={size} strokeWidth={1.8} aria-hidden="true" />;
}

export function ArrowRightIcon({ size = 14 }: { size?: number }) {
  return <ArrowRight size={size} strokeWidth={1.8} aria-hidden="true" />;
}

export function ArrowLeftIcon({ size = 14 }: { size?: number }) {
  return <ArrowLeft size={size} strokeWidth={1.8} aria-hidden="true" />;
}

export function PlayIcon({ size = 14 }: { size?: number }) {
  return <Play size={size} strokeWidth={1.8} aria-hidden="true" />;
}

export function StopIcon({ size = 13 }: { size?: number }) {
  return <Square size={size} strokeWidth={1.8} aria-hidden="true" />;
}

export function MicIcon({ size = 14 }: { size?: number }) {
  return <Mic size={size} strokeWidth={1.8} aria-hidden="true" />;
}

export function BookmarkPlusIcon({ size = 15 }: { size?: number }) {
  return <BookmarkPlus size={size} strokeWidth={1.8} aria-hidden="true" />;
}

export function ShuffleIcon({ size = 14 }: { size?: number }) {
  return <Shuffle size={size} strokeWidth={1.8} aria-hidden="true" />;
}

export function UndoIcon({ size = 14 }: { size?: number }) {
  return <Undo2 size={size} strokeWidth={1.8} aria-hidden="true" />;
}

export function TrashIcon({ size = 14 }: { size?: number }) {
  return <Trash2 size={size} strokeWidth={1.8} aria-hidden="true" />;
}

export function CheckIcon({ size = 15 }: { size?: number }) {
  return <Check size={size} strokeWidth={2} aria-hidden="true" />;
}
