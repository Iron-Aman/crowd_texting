function getContentBoxSize(containerEl) {
  let padX = 0;
  let padY = 0;

  if (typeof getComputedStyle === 'function') {
    const style = getComputedStyle(containerEl);
    padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
  }

  return {
    width: Math.max(0, Math.floor(containerEl.clientWidth - padX)),
    height: Math.max(0, Math.floor(containerEl.clientHeight - padY)),
  };
}

function fitsWithin(textEl, availWidth, availHeight) {
  return textEl.scrollWidth <= availWidth && textEl.scrollHeight <= availHeight;
}

/**
 * Fits text inside containerEl via binary search over integer font sizes.
 * Handles multiline text, emojis, Devanagari/Hindi glyphs, and long unbroken words.
 *
 * @param {HTMLElement} textEl
 * @param {HTMLElement} containerEl
 * @param {{ minFont?: number, maxFont?: number }} [options]
 * @returns {{ fontSize: number, clipped: boolean }}
 */
export function fitText(textEl, containerEl, options = {}) {
  const minFont = typeof options.minFont === 'number' ? options.minFont : 12;

  if (!textEl || !containerEl) {
    return { fontSize: minFont, clipped: false };
  }

  const { width: availWidth, height: availHeight } = getContentBoxSize(containerEl);
  if (availWidth <= 0 || availHeight <= 0) {
    textEl.style.fontSize = '';
    return { fontSize: minFont, clipped: false };
  }

  const dynamicMax = Math.max(48, Math.floor(availHeight * 0.95));
  const maxFont = Math.max(
    minFont,
    typeof options.maxFont === 'number' ? options.maxFont : dynamicMax,
  );

  // Ensure long unbroken words wrap cleanly even if caller omitted CSS rules.
  if (!textEl.style.overflowWrap) {
    textEl.style.overflowWrap = 'anywhere';
  }

  let low = minFont;
  let high = maxFont;
  let best = minFont;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    textEl.style.fontSize = `${mid}px`;

    if (fitsWithin(textEl, availWidth, availHeight)) {
      best = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  textEl.style.fontSize = `${best}px`;
  const clipped = !fitsWithin(textEl, availWidth, availHeight);

  return { fontSize: best, clipped };
}
