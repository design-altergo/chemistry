/* Platform dome: endless chip rows in the disc, and an entrance when the dome comes into view.
   - Chips: each row's chips are repeated once (the copies are hidden from screen readers, as the
     whole strip already is), so the CSS can slide a row by one set forever without a seam. The
     first row drifts left, the second right; the logo above them never moves. They pause while
     the dome is far off screen.
   - Entrance: arcs open from the bottom centre, the disc and centre text rise in, then the nine
     features one after another. It plays when the dome reaches the lower part of the window, and
     resets only once the dome is back below the window, so scrolling up and down again replays it
     but scrolling on past never hides anything.
   - Reduced motion: no marquee, no entrance; everything simply shown. */
(() => {
  const dome = document.querySelector('.dome');
  if (!dome) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const pills = dome.querySelector('.pills');
  if (pills) {
    pills.querySelectorAll(':scope > div').forEach(row => {
      [...row.children].forEach(tag => row.appendChild(tag.cloneNode(true)));
    });
    pills.classList.add('is-marquee');
  }

  // play the chips only while the dome is near the screen
  new IntersectionObserver(([e]) => dome.classList.toggle('is-near', e.isIntersecting),
    { rootMargin: '25% 0px' }).observe(dome);

  if (still || !('IntersectionObserver' in window)) return;
  dome.querySelectorAll('.feats li').forEach((li, i) => li.style.setProperty('--i', i));
  dome.classList.add('will-reveal');
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting) dome.classList.add('is-in');
    else if (e.boundingClientRect.top > 0) dome.classList.remove('is-in'); // back below the window
  }, { rootMargin: '0px 0px -18% 0px' }).observe(dome);
})();
