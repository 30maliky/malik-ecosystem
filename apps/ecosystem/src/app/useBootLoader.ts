import { useCallback, useEffect, useRef, useState } from "react";

export type BootLoaderPhase = "playing" | "cycle-done" | "paused" | "fading" | "hidden";

export interface UseBootLoaderOptions {
  needsInteractiveGate: boolean;
  authReady: boolean;
  isOtaChecking: boolean;
  transitionsEnabled: boolean;
}

/**
 * Açılış logosu ve hub/uygulama geçiş animasyonunun durum makinesini yönetir.
 * İlk açılışta her zaman en az 1 tam LogoLoader döngüsü oynar; bu sırada önce
 * güncelleme kontrolü (isOtaChecking), ardından oturum kontrolü (authReady)
 * tamamlanır ve ekran sıçramadan hedef görünüme geçer.
 */
export function useBootLoader({
  needsInteractiveGate,
  authReady,
  isOtaChecking,
  transitionsEnabled
}: UseBootLoaderOptions) {
  const [loaderPhase, setLoaderPhase] = useState<BootLoaderPhase>("playing");
  const [loaderKey, setLoaderKey] = useState(0);
  const [initialBootDone, setInitialBootDone] = useState(false);
  const transitionsEnabledRef = useRef(transitionsEnabled);

  useEffect(() => {
    transitionsEnabledRef.current = transitionsEnabled;
  }, [transitionsEnabled]);

  const triggerTransitionLoader = useCallback(() => {
    if (!transitionsEnabledRef.current) return;
    setLoaderKey((prev) => prev + 1);
    setLoaderPhase("playing");
  }, []);

  const handleLoaderCycleComplete = useCallback(() => {
    setLoaderPhase((prev) => (prev === "playing" ? "cycle-done" : prev));
  }, []);

  useEffect(() => {
    // İlk açılışta en az 1 tam LogoLoader döngüsü + güncelleme ve oturum kontrolü tamamlanana kadar bekle
    if (!initialBootDone) {
      if (loaderPhase === "cycle-done" && !isOtaChecking && authReady) {
        setInitialBootDone(true);
        setLoaderPhase("fading");
      }
      return;
    }

    if (needsInteractiveGate) {
      setLoaderPhase((prev) => (prev === "playing" || prev === "cycle-done" ? "paused" : prev));
      return;
    }

    if (loaderPhase === "paused") {
      setLoaderKey((prev) => prev + 1);
      setLoaderPhase("playing");
      return;
    }

    if (loaderPhase === "cycle-done" && authReady && !isOtaChecking) {
      setLoaderPhase("fading");
    }
  }, [initialBootDone, needsInteractiveGate, loaderPhase, authReady, isOtaChecking]);

  useEffect(() => {
    if (loaderPhase !== "playing") return undefined;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const reducedTimer = window.setTimeout(() => handleLoaderCycleComplete(), 500);
      return () => window.clearTimeout(reducedTimer);
    }
    return undefined;
  }, [loaderPhase, handleLoaderCycleComplete]);

  useEffect(() => {
    if (loaderPhase !== "fading") return undefined;
    const doneTimer = window.setTimeout(() => {
      setLoaderPhase("hidden");
    }, 340);
    return () => window.clearTimeout(doneTimer);
  }, [loaderPhase]);

  const showBootSplash =
    !initialBootDone ||
    (!needsInteractiveGate &&
      (loaderPhase === "playing" || loaderPhase === "cycle-done" || loaderPhase === "fading"));

  return {
    loaderPhase,
    loaderKey,
    showBootSplash,
    triggerTransitionLoader,
    handleLoaderCycleComplete
  };
}
