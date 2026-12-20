import { COLOR_PRESETS, saveState, getContrastRatio } from './state.js';
import { fitText } from './fitter.js';

function formatContrast(ratio) {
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

function initLanding() {
  const screen = document.getElementById('billboard-screen');
  const textEl = document.getElementById('billboard-text');
  const input = document.getElementById('billboard-input');
  const clearBtn = document.getElementById('billboard-clear');
  const phraseButtons = document.querySelectorAll('.preset-phrase');
  const presetList = document.getElementById('hero-preset-list');
  const bgPicker = document.getElementById('hero-bg-color');
  const textPicker = document.getElementById('hero-text-color');
  const swapBtn = document.getElementById('hero-swap-colors');
  const pulseBtn = document.getElementById('hero-pulse-btn');
  const contrastReadout = document.getElementById('hero-contrast');
  const launchLinks = document.querySelectorAll('.js-launch-app');
  const installBtn = document.getElementById('btn-pwa-install');

  if (!screen || !textEl || !input) return;

  const state = {
    message: input.value || 'MEET BY LEFT SPEAKER',
    bgColor: COLOR_PRESETS[0].bg,
    textColor: COLOR_PRESETS[0].fg,
    presetId: COLOR_PRESETS[0].id,
    pulseEnabled: false,
  };

  let hasCustomized = false;
  let deferredInstallPrompt = null;
  const swatchButtons = new Map();

  function renderSwatches() {
    if (!presetList) return;
    presetList.textContent = '';
    swatchButtons.clear();

    COLOR_PRESETS.forEach((preset) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-swatch';
      btn.dataset.presetId = preset.id;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-label', preset.name);
      btn.setAttribute('title', preset.name);
      btn.setAttribute('aria-checked', String(state.presetId === preset.id));
      btn.style.setProperty('--swatch-bg', preset.bg);
      btn.style.setProperty('--swatch-fg', preset.fg);
      btn.textContent = 'Aa';

      btn.addEventListener('click', () => {
        hasCustomized = true;
        state.bgColor = preset.bg;
        state.textColor = preset.fg;
        state.presetId = preset.id;
        syncColors();
      });

      swatchButtons.set(preset.id, btn);
      presetList.appendChild(btn);
    });
  }

  function refit() {
    const displayValue = state.message.trim() ? state.message : 'TYPE YOUR MESSAGE';
    textEl.textContent = displayValue;
    fitText(textEl, screen, { minFont: 16 });
  }

  function syncClearButton() {
    if (clearBtn) {
      clearBtn.hidden = input.value.length === 0;
    }
  }

  function syncPhraseButtons() {
    phraseButtons.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.text === state.message));
    });
  }

  function syncColors() {
    screen.style.setProperty('--screen-bg', state.bgColor);
    screen.style.setProperty('--screen-fg', state.textColor);
    if (bgPicker) bgPicker.value = state.bgColor;
    if (textPicker) textPicker.value = state.textColor;

    swatchButtons.forEach((btn, id) => {
      btn.setAttribute('aria-checked', String(state.presetId === id));
    });

    if (contrastReadout) {
      const ratio = getContrastRatio(state.bgColor, state.textColor);
      const { text, level } = formatContrast(ratio);
      contrastReadout.textContent = text;
      contrastReadout.dataset.contrastLevel = level;
    }
  }

  function syncPulse() {
    screen.classList.toggle('is-pulsing', state.pulseEnabled);
    if (pulseBtn) {
      pulseBtn.setAttribute('aria-pressed', String(state.pulseEnabled));
    }
  }

  screen.addEventListener('click', () => {
    input.focus();
  });

  input.addEventListener('input', () => {
    hasCustomized = true;
    state.message = input.value;
    syncClearButton();
    syncPhraseButtons();
    refit();
  });

  clearBtn?.addEventListener('click', () => {
    hasCustomized = true;
    state.message = '';
    input.value = '';
    syncClearButton();
    syncPhraseButtons();
    refit();
    input.focus();
  });

  phraseButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      hasCustomized = true;
      state.message = btn.dataset.text || '';
      input.value = state.message;
      syncClearButton();
      syncPhraseButtons();
      refit();
    });
  });

  bgPicker?.addEventListener('input', () => {
    hasCustomized = true;
    state.bgColor = bgPicker.value.toUpperCase();
    state.presetId = findMatchingPresetId(state.bgColor, state.textColor);
    syncColors();
  });

  textPicker?.addEventListener('input', () => {
    hasCustomized = true;
    state.textColor = textPicker.value.toUpperCase();
    state.presetId = findMatchingPresetId(state.bgColor, state.textColor);
    syncColors();
  });

  swapBtn?.addEventListener('click', () => {
    hasCustomized = true;
    const prevBg = state.bgColor;
    state.bgColor = state.textColor;
    state.textColor = prevBg;
    state.presetId = findMatchingPresetId(state.bgColor, state.textColor);
    syncColors();
  });

  pulseBtn?.addEventListener('click', () => {
    hasCustomized = true;
    state.pulseEnabled = !state.pulseEnabled;
    syncPulse();
  });

  launchLinks.forEach((link) => {
    link.addEventListener('click', () => {
      if (!hasCustomized) return;
      saveState({
        message: state.message,
        bgColor: state.bgColor,
        textColor: state.textColor,
        presetId: state.presetId,
        pulseEnabled: state.pulseEnabled,
      });
    });
  });

  if (installBtn) {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      deferredInstallPrompt = event;
      installBtn.hidden = false;
    });

    installBtn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      try {
        const result = await deferredInstallPrompt.userChoice;
        if (result?.outcome === 'accepted') {
          installBtn.hidden = true;
        }
      } catch {
        // Ignore prompt errors.
      } finally {
        deferredInstallPrompt = null;
      }
    });
  }

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => refit());
    ro.observe(screen);
  } else {
    window.addEventListener('resize', refit);
  }

  renderSwatches();
  syncClearButton();
  syncPhraseButtons();
  syncColors();
  syncPulse();
  refit();

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(refit).catch(() => {});
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initLanding);
} else {
  initLanding();
}
