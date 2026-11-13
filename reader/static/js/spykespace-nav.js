(() => {
  const container = document.querySelector('.spykespace-navigation');
  const toggle = document.getElementById('spyke-nav-toggle');
  const panel = document.getElementById('spyke-nav-panel');

  if (!container || !toggle || !panel) return;

  const desktop = window.matchMedia('(min-width: 1024px)');

  function setOpen(open) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute(
      'aria-label',
      open ? 'Close navigation' : 'Open navigation'
    );
  }

  function synchronize() {
    setOpen(desktop.matches);
  }

  toggle.addEventListener('click', () => {
    if (!desktop.matches) setOpen(panel.hidden);
  });

  document.addEventListener('pointerdown', (event) => {
    if (!desktop.matches && !container.contains(event.target)) {
      setOpen(false);
    }
  });

  document.addEventListener('keydown', (event) => {
    if (!desktop.matches && event.key === 'Escape' && !panel.hidden) {
      setOpen(false);
      toggle.focus();
    }
  });

  synchronize();
  desktop.addEventListener('change', synchronize);
})();