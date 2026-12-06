const setHeaderH = () => {
  const header = document.querySelector('.site-header');
  if (header) {
    document.documentElement.style.setProperty('--header-h', `${header.offsetHeight}px`);
  }
};
setHeaderH();
window.addEventListener('resize', setHeaderH);

const jump = document.getElementById('chart-jump');
const btn  = document.getElementById('chart-jump-btn');
const menu = document.getElementById('chart-jump-menu');

const openMenu  = () => { menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); };
const closeMenu = () => { menu.hidden = true;  btn.setAttribute('aria-expanded', 'false'); };

btn.addEventListener('click', () => (menu.hidden ? openMenu() : closeMenu()));

// Hover only opens it on devices with a mouse; click or touch remains the primary way
const canHover = window.matchMedia('(hover: hover)');
jump.addEventListener('mouseenter', () => { if (canHover.matches) openMenu(); });
jump.addEventListener('mouseleave', () => {
  if (canHover.matches && !jump.contains(document.activeElement)) closeMenu();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !menu.hidden) { closeMenu(); btn.focus(); }
});
document.addEventListener('click', (e) => { if (!jump.contains(e.target)) closeMenu(); });
menu.addEventListener('click', (e) => { if (e.target.closest('a')) closeMenu(); });
jump.addEventListener('focusout', (e) => {
  if (!jump.contains(e.relatedTarget)) closeMenu();
});

// Mark the chart currently being viewed
const links = [...menu.querySelectorAll('a')];
const linkById = Object.fromEntries(links.map(a => [a.getAttribute('href').slice(1), a]));
const observer = new IntersectionObserver((entries) => {
  entries.forEach((en) => {
    if (en.isIntersecting) {
      links.forEach(a => a.removeAttribute('aria-current'));
      linkById[en.target.id]?.setAttribute('aria-current', 'true');
    }
  });
}, { rootMargin: '-40% 0px -50% 0px' });
Object.keys(linkById).forEach((id) => {
  const el = document.getElementById(id);
  if (el) observer.observe(el);
});