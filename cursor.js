/* Dot cursor, as in the reference: a small round white dot that glides after the mouse. It is
   drawn with mix-blend-mode: difference, so it inverts whatever is under it: dark on the light
   sections, light on the dark ones, cyan over orange. It never takes clicks (pointer-events:
   none), grows a little over things that can be clicked and dips when pressed. Only for a mouse;
   touch screens keep their normal behaviour. Reduced motion: the dot follows without gliding. */
(() => {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const instant = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FOLLOW = 0.32; // share of the remaining distance covered each 60 Hz frame
  const CLICKABLE = 'a, button, [role="tab"], label, summary, select, input, textarea';

  const dot = document.createElement('div');
  dot.className = 'cursor-dot';
  dot.setAttribute('aria-hidden', 'true');
  document.body.appendChild(dot);
  document.documentElement.classList.add('has-dot-cursor');

  let x = 0, y = 0, tx = 0, ty = 0, raf = 0, last = 0, on = false;
  const draw = () => { dot.style.transform = `translate3d(${x}px, ${y}px, 0)`; };
  const loop = now => {
    const dt = Math.min(64, now - (last || now));
    last = now;
    const k = instant ? 1 : 1 - Math.pow(1 - FOLLOW, dt / 16.67);
    x += (tx - x) * k; y += (ty - y) * k;
    if (Math.abs(tx - x) < 0.1 && Math.abs(ty - y) < 0.1) { x = tx; y = ty; draw(); raf = 0; last = 0; return; }
    draw();
    raf = requestAnimationFrame(loop);
  };

  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    tx = e.clientX; ty = e.clientY;
    if (!on) { x = tx; y = ty; draw(); on = true; dot.classList.add('is-on'); }
    if (!raf) raf = requestAnimationFrame(loop);
    dot.classList.toggle('is-link', !!(e.target.closest && e.target.closest(CLICKABLE)));
  }, { passive: true });
  addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') dot.classList.add('is-down'); }, { passive: true });
  addEventListener('pointerup', () => dot.classList.remove('is-down'), { passive: true });
  document.documentElement.addEventListener('mouseleave', () => { on = false; dot.classList.remove('is-on'); });
  addEventListener('blur', () => { on = false; dot.classList.remove('is-on'); });
})();
