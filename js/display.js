import { fitText } from './fitter.js';

const CONTROLS_HIDE_DELAY_MS = 2500;

export function createDisplayController({
  stageEl,
  textEl,
  controlsEl,
  onExit,
  onPulseChange,
}) {
  let active = false;
  let orientationLocked = false;
  let manualRotation = null;
  let wakeLockSentinel = null;
  let controlsTimer = null;
  let controlsVisible = true;
  let rafId = null;

  function isPortraitViewport() {
    return window.innerHeight > window.innerWidth;
  }

  function applyAutoRotation() {
    if (!stageEl) return;
    if (manualRotation !== null) {
      stageEl.classList.toggle('is-rotated', manualRotation);
      return;
    }
    if (orientationLocked) {
      stageEl.classList.remove('is-rotated');
      return;
    }
    stageEl.classList.toggle('is-rotated', isPortraitViewport());
  }

  function clearControlsTimer() {
    if (controlsTimer !== null) {
      clearTimeout(controlsTimer);
      controlsTimer = null;
    }
  }

  function setControlsVisible(visible) {
    controlsVisible = Boolean(visible);
    if (controlsEl) {
      controlsEl.classList.toggle('is-hidden', !controlsVisible);
      controlsEl.dataset.visible = controlsVisible ? 'true' : 'false';
    }
    clearControlsTimer();
    if (controlsVisible && active) {
      controlsTimer = setTimeout(() => {
        setControlsVisible(false);
      }, CONTROLS_HIDE_DELAY_MS);
    }
  }

  function refit() {
    if (!active || !textEl || !stageEl) return null;
    return fitText(textEl, stageEl);
  }

  function scheduleRefit() {
    refit();
    if (typeof requestAnimationFrame === 'function') {
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      rafId = requestAnimationFrame(() => {
        rafId = null;
        refit();
      });
    }
  }

  async function acquireWakeLock() {
    if (!active) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    if (typeof navigator === 'undefined' || !navigator.wakeLock?.request) return;
    if (wakeLockSentinel && !wakeLockSentinel.released) return;

    try {
      const sentinel = await navigator.wakeLock.request('screen');
      if (!active) {
        sentinel.release().catch(() => {});
        return;
      }
      wakeLockSentinel = sentinel;
      sentinel.addEventListener('release', () => {
        if (wakeLockSentinel === sentinel) {
          wakeLockSentinel = null;
        }
      });
    } catch {
      // Wake Lock can fail due to battery saver or unsupported browser; fail silently.
    }
  }

  function releaseWakeLock() {
    if (!wakeLockSentinel) return;
    const sentinel = wakeLockSentinel;
    wakeLockSentinel = null;
    try {
      sentinel.release().catch(() => {});
    } catch {
      // Ignore release errors.
    }
  }

  function tryFullscreenAndOrientationLock() {
    const fsTarget = document.documentElement;
    try {
      const requestFs = fsTarget?.requestFullscreen || fsTarget?.webkitRequestFullscreen;
      if (typeof requestFs === 'function' && !document.fullscreenElement) {
        Promise.resolve(requestFs.call(fsTarget)).catch(() => {});
      }
    } catch {
      // Fullscreen may be blocked or unsupported.
    }

    if (
      typeof screen !== 'undefined' &&
      screen.orientation &&
      typeof screen.orientation.lock === 'function'
    ) {
      try {
        Promise.resolve(screen.orientation.lock('landscape'))
          .then(() => {
            if (!active) return;
            orientationLocked = true;
            if (manualRotation === null) {
              stageEl.classList.remove('is-rotated');
            }
            scheduleRefit();
          })
          .catch(() => {
            if (!active) return;
            orientationLocked = false;
            applyAutoRotation();
            scheduleRefit();
          });
      } catch {
        orientationLocked = false;
      }
    }
  }

  function handleResize() {
    if (!active) return;
    applyAutoRotation();
    scheduleRefit();
  }

  function handleOrientationChange() {
    if (!active) return;
    manualRotation = null;
    applyAutoRotation();
    scheduleRefit();
  }

  function handleFullscreenChange() {
    if (!active) return;
    scheduleRefit();
  }

  function handleVisibilityChange() {
    if (active && document.visibilityState === 'visible') {
      acquireWakeLock();
    }
  }

  function handleKeyDown(event) {
    if (active && event.key === 'Escape') {
      event.preventDefault();
      exit();
    }
  }

  function handleStageClick(event) {
    if (!active) return;
    if (controlsEl && controlsEl.contains(event.target)) {
      setControlsVisible(true);
      return;
    }
    setControlsVisible(!controlsVisible);
  }

  function attachListeners() {
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleOrientationChange);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('keydown', handleKeyDown);
    stageEl?.addEventListener('click', handleStageClick);
  }

  function detachListeners() {
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('orientationchange', handleOrientationChange);
    document.removeEventListener('fullscreenchange', handleFullscreenChange);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    document.removeEventListener('keydown', handleKeyDown);
    stageEl?.removeEventListener('click', handleStageClick);
  }

  function updateColors(bgColor, textColor) {
    if (!stageEl) return;
    stageEl.style.setProperty('--display-bg', bgColor);
    stageEl.style.setProperty('--display-fg', textColor);
  }

  function setPulse(enabled) {
    const next = Boolean(enabled);
    if (textEl) {
      textEl.classList.toggle('is-pulsing', next);
    }
    if (typeof onPulseChange === 'function') {
      onPulseChange(next);
    }
  }

  function toggleRotation() {
    if (!stageEl) return;
    const next = !stageEl.classList.contains('is-rotated');
    manualRotation = next;
    stageEl.classList.toggle('is-rotated', next);
    scheduleRefit();
    if (active) {
      setControlsVisible(true);
    }
  }

  function enter(text, { bgColor, textColor, pulseEnabled = false } = {}) {
    active = true;
    orientationLocked = false;
    manualRotation = null;

    if (textEl) {
      textEl.textContent = typeof text === 'string' ? text : '';
    }
    if (bgColor && textColor) {
      updateColors(bgColor, textColor);
    }
    setPulse(Boolean(pulseEnabled));

    document.body.classList.add('is-displaying');
    applyAutoRotation();
    attachListeners();
    setControlsVisible(true);
    tryFullscreenAndOrientationLock();
    acquireWakeLock();
    scheduleRefit();
  }

  function exit() {
    if (!active) return;
    active = false;

    clearControlsTimer();
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
      rafId = null;
    }

    detachListeners();
    releaseWakeLock();

    if (orientationLocked && typeof screen !== 'undefined' && screen.orientation?.unlock) {
      try {
        screen.orientation.unlock();
      } catch {
        // Ignore unlock errors.
      }
    }
    orientationLocked = false;
    manualRotation = null;

    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      document.exitFullscreen().catch(() => {});
    }

    stageEl?.classList.remove('is-rotated');
    textEl?.classList.remove('is-pulsing');
    document.body.classList.remove('is-displaying');

    if (typeof onExit === 'function') {
      onExit();
    }
  }

  function isActive() {
    return active;
  }

  return {
    enter,
    exit,
    updateColors,
    setPulse,
    toggleRotation,
    refit,
    isActive,
  };
}
