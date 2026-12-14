/* "Your entire business" tabs: each tab plays for six seconds while its orange underline fills
   left to right, then the next tab takes over; after the third it starts again at the first.
   - One state: `current` and `run`, the single Web Animation that grows the active tab's bar
     (scaleX on the compositor, linear). Its finish is the timer, so the bar and the switch can't
     drift apart, and a finish from an animation that is no longer `run` is ignored, so rapid
     clicks never leave stale callbacks behind.
   - Changing tab: the old bar fades out at whatever length it had reached (no snap to zero) and the
     new one starts from empty.
   - Clicking (or arrow keys on) a tab switches at once and starts its bar from empty.
   - Hovering never affects it. The bar only waits while the card is off screen or the page is in
     a background tab, and continues from where it stopped.
   - With reduced motion there is no timer: the active tab shows a full bar and tabs change when
     chosen. */
(() => {
  const section = document.querySelector('.business');
  const row = section && section.querySelector('.tabs');
  const panel = section && section.querySelector('.panel');
  if (!row || !panel) return;
  const tabs = [...row.querySelectorAll('button')];
  const copies = [...panel.querySelectorAll('.panel-copy')];
  const dashes = [...panel.querySelectorAll('.dash')];
  const DURATION = 6000; // per tab
  const FADE = 350;      // the old bar fading out
  const timed = !matchMedia('(prefers-reduced-motion: reduce)').matches && 'animate' in Element.prototype;

  const bars = tabs.map(tab => {
    const b = document.createElement('span');
    b.className = 'tab-progress';
    b.setAttribute('aria-hidden', 'true');
    tab.appendChild(b);
    return b;
  });
  row.classList.toggle('is-timed', timed);

  let current = -1, run = null, onScreen = false;

  const held = () => !onScreen || document.hidden;
  function sync() {
    if (!run || run.playState === 'finished') return;
    if (held()) run.pause(); else run.play();
  }

  function show(i) {
    const next = (i + tabs.length) % tabs.length;
    const prev = current;
    current = next;

    tabs.forEach((tab, k) => {
      const on = k === next;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-selected', on);
      tab.tabIndex = on ? 0 : -1;
    });
    copies.forEach((c, k) => {
      c.classList.toggle('is-active', k === next);
      c.toggleAttribute('aria-hidden', k !== next);
    });
    dashes.forEach((d, k) => d.classList.toggle('is-active', k === next));
    panel.setAttribute('aria-labelledby', tabs[next].id);

    // keep the active tab in view where the row scrolls sideways (narrow screens)
    if (row.scrollWidth > row.clientWidth) {
      const t = tabs[next];
      setTimeout(() => row.scrollTo({ left: t.offsetLeft - (row.clientWidth - t.offsetWidth) / 2, behavior: 'smooth' }), 30);
    }

    if (!timed) return;
    const old = run;
    run = null;
    // the bar being left: freeze it at its length and fade it out
    if (prev >= 0 && prev !== next && old) {
      const pb = bars[prev];
      const scale = getComputedStyle(pb).transform; // its length at this moment
      pb.getAnimations().forEach(a => a.cancel());
      pb.animate([{ transform: scale, opacity: 1 }, { transform: scale, opacity: 0 }],
        { duration: FADE, easing: 'ease-out', fill: 'forwards' });
    }
    // the new bar: any leftover animation off, then one run from empty
    const nb = bars[next];
    nb.getAnimations().forEach(a => a.cancel());
    const mine = nb.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
      { duration: DURATION, easing: 'linear', fill: 'forwards' });
    run = mine;
    mine.onfinish = () => { if (run === mine) show(current + 1); };
    sync();
  }

  tabs.forEach((tab, i) => tab.addEventListener('click', () => show(i)));
  row.addEventListener('keydown', e => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    show(current + step);
    tabs[current].focus();
  });

  document.addEventListener('visibilitychange', sync);
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync(); }, { threshold: 0.3 }).observe(panel);

  show(0);
})();
