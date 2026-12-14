// Mobile menu
const menu = document.querySelector('.menu');
const nav = document.getElementById('nav');
const setMenu = (open) => {
  menu.setAttribute('aria-expanded', open);
  nav.classList.toggle('is-open', open);
};
menu.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));
nav.addEventListener('click', () => setMenu(false));

// Feature rows: see system.js

// Smooth wheel scrolling (Lenis): the page eases toward where the wheel sends it, never snapping.
// Touch keeps its native momentum; reduced motion keeps plain scrolling. GSAP's clock drives it,
// so scroll-linked effects read the same position every frame.
if (window.Lenis && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const lenis = window.lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 1, smoothWheel: true, anchors: true });
  lenis.on('scroll', () => window.ScrollTrigger && ScrollTrigger.update());
  if (window.gsap) {
    gsap.ticker.add(time => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  } else {
    const loop = time => { lenis.raf(time); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
}
