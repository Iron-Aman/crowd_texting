export const STORAGE_KEY = 'crowdtext:v1';

export const COLOR_PRESETS = [
  { id: 'yellow-black', name: 'Signal Yellow', bg: '#000000', fg: '#FFE600' },
  { id: 'white-black', name: 'Crisp White', bg: '#000000', fg: '#FFFFFF' },
  { id: 'black-white', name: 'Daylight', bg: '#FFFFFF', fg: '#000000' },
  { id: 'cyan-navy', name: 'Electric Cyan', bg: '#040B1A', fg: '#00F0FF' },
  { id: 'green-black', name: 'Terminal Green', bg: '#000000', fg: '#39FF14' },
  { id: 'amber-black', name: 'Amber Alert', bg: '#000000', fg: '#FFB000' },
  { id: 'pink-black', name: 'Neon Magenta', bg: '#0D0015', fg: '#FF66FF' },
  { id: 'white-crimson', name: 'Alert Red', bg: '#990000', fg: '#FFFFFF' },
];

export const DEFAULT_STATE = {
  message: '',
  bgColor: '#000000',
  textColor: '#FFE600',
  presetId: 'yellow-black',
  pulseEnabled: false,
};

function isValidHex(value) {
  return typeof value === 'string' && /^#[0-9A-Fa-f]{6}$/.test(value);
}

function normalizeHex(hex) {
  if (typeof hex !== 'string') return null;
  const trimmed = hex.trim();
  const raw = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
  if (/^[0-9A-Fa-f]{3}$/.test(raw)) {
    const expanded = raw
      .split('')
      .map((ch) => ch + ch)
      .join('');
    return `#${expanded.toUpperCase()}`;
  }
  if (/^[0-9A-Fa-f]{6}$/.test(raw)) {
    return `#${raw.toUpperCase()}`;
  }
  return null;
}

function sanitizeState(candidate) {
  const src = candidate && typeof candidate === 'object' ? candidate : {};
  return {
    message: typeof src.message === 'string' ? src.message : DEFAULT_STATE.message,
    bgColor: isValidHex(src.bgColor) ? src.bgColor.toUpperCase() : DEFAULT_STATE.bgColor,
    textColor: isValidHex(src.textColor) ? src.textColor.toUpperCase() : DEFAULT_STATE.textColor,
    presetId: typeof src.presetId === 'string' || src.presetId === null
      ? src.presetId
      : DEFAULT_STATE.presetId,
    pulseEnabled: typeof src.pulseEnabled === 'boolean'
      ? src.pulseEnabled
      : DEFAULT_STATE.pulseEnabled,
  };
}

let memoryState = null;
let storageFailed = false;

export function loadState() {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        memoryState = sanitizeState(parsed);
        storageFailed = false;
        return { ...memoryState };
      }
      if (!storageFailed) {
        memoryState = { ...DEFAULT_STATE };
        return { ...memoryState };
      }
    }
  } catch {
    storageFailed = true;
  }
  if (!memoryState) {
    memoryState = { ...DEFAULT_STATE };
  }
  return { ...memoryState };
}

export function saveState(partial) {
  const current = memoryState ? { ...memoryState } : loadState();
  const next = sanitizeState({
    ...current,
    ...(partial && typeof partial === 'object' ? partial : {}),
  });
  memoryState = next;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      storageFailed = false;
    }
  } catch {
    // Ignore storage quota or private-mode errors so the UI keeps working.
    storageFailed = true;
  }
  return { ...next };
}

export function clearSavedMessage() {
  return saveState({ message: '' });
}

function relativeLuminance(hex) {
  const normalized = normalizeHex(hex);
  if (!normalized) return null;

  const r = parseInt(normalized.slice(1, 3), 16) / 255;
  const g = parseInt(normalized.slice(3, 5), 16) / 255;
  const b = parseInt(normalized.slice(5, 7), 16) / 255;

  const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getContrastRatio(hexA, hexB) {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  if (lumA === null || lumB === null) return 1;

  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}
