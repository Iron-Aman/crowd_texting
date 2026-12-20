function initLanding() {
  const screen = document.getElementById('billboard-screen');
  const pulseBtn = document.getElementById('hero-pulse-btn');
  pulseBtn.addEventListener('click', () => {
    const enabled = screen.classList.toggle('is-pulsing');
    pulseBtn.setAttribute('aria-pressed', String(enabled));
  });

  const installBtn = document.getElementById('btn-pwa-install');
  let deferredInstallPrompt = null;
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
}

initLanding();
