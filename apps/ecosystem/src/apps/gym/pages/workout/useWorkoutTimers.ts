import { useEffect, useRef, useState } from "react";
import { useToast } from "@malik/ui";
import type { GymActiveSession } from "../../types";
import { playRestCompleteFeedback } from "../../workoutStats";

export interface UseWorkoutTimersOptions {
  session: GymActiveSession | null;
  restSound?: boolean;
  restVibrate?: boolean;
}

/**
 * Antrenman canlı süre sayacını ve timestamp tabanlı dinlenme geri sayımını yönetir.
 */
export function useWorkoutTimers({ session, restSound, restVibrate }: UseWorkoutTimersOptions) {
  const { toast } = useToast();

  // Live elapsed clock
  const [elapsedSec, setElapsedSec] = useState(0);
  useEffect(() => {
    if (!session) {
      setElapsedSec(0);
      return;
    }
    const startMs = Date.parse(session.startedAt);
    const update = () => {
      if (!Number.isFinite(startMs)) return;
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [session?.id, session?.startedAt]);

  // Rest countdown timer (timestamp-based)
  const [restEndMs, setRestEndMs] = useState<number | null>(null);
  const [restTotalSec, setRestTotalSec] = useState<number>(90);
  const [restRemainingSec, setRestRemainingSec] = useState<number>(0);
  const restAlertedRef = useRef(false);

  useEffect(() => {
    if (restEndMs === null) {
      setRestRemainingSec(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((restEndMs - Date.now()) / 1000));
      setRestRemainingSec(rem);
      if (rem === 0 && !restAlertedRef.current) {
        restAlertedRef.current = true;
        playRestCompleteFeedback({
          sound: restSound,
          vibrate: restVibrate
        });
        toast({
          variant: "info",
          title: "Dinlenme süresi doldu",
          description: "Sıradaki sete geçebilirsin."
        });
        setRestEndMs(null);
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [restEndMs, toast, restSound, restVibrate]);

  function startRestTimer(seconds: number) {
    const safe = Math.max(15, Math.min(600, Math.round(seconds)));
    restAlertedRef.current = false;
    setRestTotalSec(safe);
    setRestEndMs(Date.now() + safe * 1000);
    setRestRemainingSec(safe);
  }

  function adjustRestTimer(deltaSec: number) {
    if (restEndMs === null) return;
    const nextEnd = restEndMs + deltaSec * 1000;
    const rem = Math.ceil((nextEnd - Date.now()) / 1000);
    if (rem <= 0) {
      setRestEndMs(null);
      setRestRemainingSec(0);
      return;
    }
    setRestTotalSec((prev) => Math.max(prev, rem));
    setRestEndMs(nextEnd);
    setRestRemainingSec(rem);
  }

  function cancelRestTimer() {
    setRestEndMs(null);
    setRestRemainingSec(0);
  }

  const restPct =
    restEndMs !== null && restTotalSec > 0
      ? Math.max(0, Math.min(100, (restRemainingSec / restTotalSec) * 100))
      : 0;

  return {
    elapsedSec,
    restEndMs,
    restRemainingSec,
    restPct,
    startRestTimer,
    adjustRestTimer,
    cancelRestTimer
  };
}
