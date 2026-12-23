export function initNav() {
  const toggle = document.querySelector('.nav-toggle');
  const nav = document.getElementById('deck-nav');
  if (!toggle || !nav) return;

  const setOpen = (open) => {
    nav.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? '과목 메뉴 닫기' : '과목 메뉴 열기');
  };
  toggle.addEventListener('click', () => setOpen(!nav.classList.contains('open')));
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !nav.classList.contains('open')) return;
    setOpen(false);
    toggle.focus();
  });

  const current = nav.querySelector('[aria-current="page"]');
  if (current && window.matchMedia('(min-width: 769px)').matches) {
    nav.scrollLeft = current.offsetLeft - nav.clientWidth / 2 + current.clientWidth / 2;
  }
}
