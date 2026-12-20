import {
  COLOR_PRESETS,
  loadState,
  saveState,
  clearSavedMessage,
  getContrastRatio,
} from './state.js';
import { createDisplayController } from './display.js';

function formatContrastBadge(ratio) {
  const fixed = ratio.toFixed(1);
  if (ratio >= 7) return { text: `${fixed}:1 · AAA`, level: 'aaa' };
  if (ratio >= 4.5) return { text: `${fixed}:1 · AA`, level: 'aa' };
  if (ratio >= 3) return { text: `${fixed}:1 · AA Large`, level: 'aa-large' };
  return { text: `${fixed}:1 · Low contrast`, level: 'low' };
}

function findMatchingPresetId(bgColor, textColor) {
  const bg = bgColor.toUpperCase();
  const fg = textColor.toUpperCase();
  const match = COLOR_PRESETS.find(
    (preset) => preset.bg.toUpperCase() === bg && preset.fg.toUpperCase() === fg,
  );
  return match ? match.id : null;
}

function registerServiceWorker(updateBanner, btnUpdate) {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  const hadController = Boolean(navigator.serviceWorker.controller);
  let activeRegistration = null;
  let userRequestedUpdate = false;
  let reloading = false;

  function showUpdateBanner() {
    if (updateBanner) {
      updateBanner.hidden = false;
    }
  }

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    if (!hadController && !userRequestedUpdate) return;
    reloading = true;
    window.location.reload();
  });

  btnUpdate?.addEventListener('click', () => {
    const waiting = activeRegistration?.waiting;
    if (waiting) {
      userRequestedUpdate = true;
      waiting.postMessage({ type: 'SKIP_WAITING' });
    } else if (updateBanner) {
      updateBanner.hidden = true;
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      activeRegistration?.update().catch(() => {});
    }
  });

  navigator.serviceWorker
    .register('./sw.js')
    .then((registration) => {
      activeRegistration = registration;

      if (registration.waiting) {
        showUpdateBanner();
      }

      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;

        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            showUpdateBanner();
          }
        });
      });
    })
    .catch(() => {
      // Service worker registration may fail on non-HTTPS or unsupported contexts.
    });
}

function initApp() {
  const composerView = document.getElementById('composer-view');
  const displayView = document.getElementById('display-view');
  const messageInput = document.getElementById('message-input');
  const btnClear = document.getElementById('btn-clear');
  const btnDisplay = document.getElementById('btn-display');
  const presetList = document.getElementById('preset-list');
  const bgColorInput = document.getElementById('bg-color-input');
  const textColorInput = document.getElementById('text-color-input');
  const btnSwapColors = document.getElementById('btn-swap-colors');
  const contrastBadge = document.getElementById('contrast-badge');
  const pulseToggle = document.getElementById('pulse-toggle');

  const displayStage = document.getElementById('display-stage');
  const displayText = document.getElementById('display-text');
  const displayControls = document.getElementById('display-controls');
  const btnEdit = document.getElementById('btn-edit');
  const btnRotate = document.getElementById('btn-rotate');
  const btnDisplayPulse = document.getElementById('btn-display-pulse');

  const updateBanner = document.getElementById('update-banner');
  const btnUpdate = document.getElementById('btn-update');

  let state = loadState();
  let mode = 'composing';

  const presetButtons = new Map();

  function renderPresets() {
    if (!presetList) return;
    presetList.innerHTML = '';
    presetButtons.clear();

    for (const preset of COLOR_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('role', 'radio');
      btn.className = 'preset-swatch';
      btn.dataset.presetId = preset.id;
      btn.setAttribute('aria-label', preset.name);
      btn.setAttribute('title', preset.name);
      btn.setAttribute('aria-checked', state.presetId === preset.id ? 'true' : 'false');
      btn.style.setProperty('--swatch-bg', preset.bg);
      btn.style.setProperty('--swatch-fg', preset.fg);
      btn.textContent = 'Aa';

      btn.addEventListener('click', () => {
        state = saveState({
          bgColor: preset.bg,
          textColor: preset.fg,
          presetId: preset.id,
        });
        syncUI();
        if (displayController.isActive()) {
          displayController.updateColors(state.bgColor, state.textColor);
        }
      });

      presetList.appendChild(btn);
      presetButtons.set(preset.id, btn);
    }
  }

  function syncContrastBadge() {
    if (!contrastBadge) return;
    const ratio = getContrastRatio(state.bgColor, state.textColor);
    const { text, level } = formatContrastBadge(ratio);
    contrastBadge.textContent = text;
    contrastBadge.dataset.contrastLevel = level;
  }

  function syncUI() {
    if (messageInput) {
      // Keep low-contrast color experiments readable while editing.
      const readable = getContrastRatio(state.bgColor, state.textColor) >= 4.5;
      messageInput.style.backgroundColor = readable ? state.bgColor : '';
      messageInput.style.color = readable ? state.textColor : '';
      messageInput.style.caretColor = 'currentColor';
    }
    if (messageInput && messageInput.value !== state.message) {
      messageInput.value = state.message;
    }
    if (bgColorInput) {
      bgColorInput.value = state.bgColor;
    }
    if (textColorInput) {
      textColorInput.value = state.textColor;
    }
    if (pulseToggle) {
      pulseToggle.checked = state.pulseEnabled;
    }
    if (btnDisplayPulse) {
      btnDisplayPulse.setAttribute('aria-pressed', state.pulseEnabled ? 'true' : 'false');
    }
    if (btnDisplay) {
      btnDisplay.disabled = state.message.trim().length === 0;
    }
    for (const [id, btn] of presetButtons.entries()) {
      const selected = state.presetId === id;
      btn.setAttribute('aria-checked', selected ? 'true' : 'false');
      btn.classList.toggle('is-active', selected);
    }
    syncContrastBadge();
  }

  function handleDisplayExit() {
    mode = 'composing';
    if (displayView) {
      displayView.hidden = true;
    }
    if (composerView) {
      composerView.hidden = false;
    }
    messageInput?.focus();
  }

  const displayController = createDisplayController({
    stageEl: displayStage,
    textEl: displayText,
    controlsEl: displayControls,
    onExit: handleDisplayExit,
    onPulseChange: (enabled) => {
      if (state.pulseEnabled !== enabled) {
        state = saveState({ pulseEnabled: enabled });
      }
      if (pulseToggle) {
        pulseToggle.checked = enabled;
      }
      if (btnDisplayPulse) {
        btnDisplayPulse.setAttribute('aria-pressed', enabled ? 'true' : 'false');
      }
    },
  });

  function setDraft(text, _source = 'manual') {
    const nextMessage = typeof text === 'string' ? text : '';
    state = saveState({ message: nextMessage });
    syncUI();
    return { ...state };
  }

  function clearDraft() {
    state = clearSavedMessage();
    syncUI();
    messageInput?.focus();
    return { ...state };
  }

  function commitDisplay() {
    if (mode === 'displaying' || displayController.isActive()) {
      return true;
    }
    if (state.message.trim().length === 0) {
      messageInput?.focus();
      return false;
    }
    mode = 'displaying';
    if (composerView) {
      composerView.hidden = true;
    }
    if (displayView) {
      displayView.hidden = false;
    }
    displayController.enter(state.message, {
      bgColor: state.bgColor,
      textColor: state.textColor,
      pulseEnabled: state.pulseEnabled,
    });
    return true;
  }

  function exitDisplay() {
    if (displayController.isActive()) {
      displayController.exit();
    } else if (mode !== 'composing') {
      handleDisplayExit();
    }
  }

  messageInput?.addEventListener('input', () => {
    state = saveState({ message: messageInput.value });
    if (btnDisplay) {
      btnDisplay.disabled = state.message.trim().length === 0;
    }
  });

  messageInput?.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      if (state.message.trim().length > 0) {
        event.preventDefault();
        commitDisplay();
      }
    }
  });

  btnClear?.addEventListener('click', () => {
    clearDraft();
  });

  btnDisplay?.addEventListener('click', () => {
    commitDisplay();
  });

  function handleColorInputChange() {
    const bgColor = bgColorInput ? bgColorInput.value : state.bgColor;
    const textColor = textColorInput ? textColorInput.value : state.textColor;
    const presetId = findMatchingPresetId(bgColor, textColor);
    state = saveState({ bgColor, textColor, presetId });
    syncUI();
    if (displayController.isActive()) {
      displayController.updateColors(state.bgColor, state.textColor);
    }
  }

  bgColorInput?.addEventListener('input', handleColorInputChange);
  textColorInput?.addEventListener('input', handleColorInputChange);

  btnSwapColors?.addEventListener('click', () => {
    const nextBg = state.textColor;
    const nextFg = state.bgColor;
    const presetId = findMatchingPresetId(nextBg, nextFg);
    state = saveState({ bgColor: nextBg, textColor: nextFg, presetId });
    syncUI();
    if (displayController.isActive()) {
      displayController.updateColors(state.bgColor, state.textColor);
    }
  });

  pulseToggle?.addEventListener('change', () => {
    const enabled = Boolean(pulseToggle.checked);
    state = saveState({ pulseEnabled: enabled });
    syncUI();
    if (displayController.isActive()) {
      displayController.setPulse(enabled);
    }
  });

  btnEdit?.addEventListener('click', () => {
    exitDisplay();
  });

  btnRotate?.addEventListener('click', () => {
    displayController.toggleRotation();
  });

  btnDisplayPulse?.addEventListener('click', () => {
    displayController.setPulse(!state.pulseEnabled);
  });

  renderPresets();
  syncUI();
  registerServiceWorker(updateBanner, btnUpdate);

  window.__CROWDTEXT__ = {
    getMode: () => mode,
    setDraft,
    clearDraft,
    commitDisplay,
    exitDisplay,
    getState: () => ({ ...state }),
  };
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp, { once: true });
  } else {
    initApp();
  }
}
