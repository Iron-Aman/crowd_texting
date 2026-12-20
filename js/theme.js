(() => {
  const key = 'crowdtext.theme';
  const root = document.documentElement;
  const meta = document.querySelector('meta[name="theme-color"]');
  function apply(theme) {
    const light = theme === 'light';
    root.dataset.theme = light ? 'light' : 'dark';
    if (!document.body?.classList.contains('is-displaying')) {
      meta.content = light ? '#eae9e4' : '#080809';
    }
    const button = document.querySelector('.theme-toggle');
    if (button) {
      button.title = light ? 'Switch to dark mode' : 'Switch to light mode';
      button.setAttribute('aria-label', button.title);
    }
  }

  function restore() {
    try { apply(localStorage.getItem(key)); }
    catch { apply(root.dataset.theme); }
  }

  restore();
  window.addEventListener('pageshow', restore);
  window.addEventListener('storage', event => {
    if (event.key === key) apply(event.newValue);
  });
  document.addEventListener('DOMContentLoaded', () => {
    apply(root.dataset.theme);
    document.querySelector('.theme-toggle').addEventListener('click', () => {
      apply(root.dataset.theme === 'light' ? 'dark' : 'light');
      try { localStorage.setItem(key, root.dataset.theme); }
      catch { /* The toggle still works when storage is unavailable. */ }
    });
  });
})();
