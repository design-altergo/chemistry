/* Orange squares travelling along the site's thin connecting lines.
   Mark a line graphic with data-lines: an inline <svg>, or an <img> of an .svg file, which is
   swapped for the same drawing inline so its paths can be followed. Every stroked shape in it
   (path, circle, rect, line) gets squares, all the same size, colour, speed and spacing:
   - squares follow the actual geometry (SVG animateMotion), turning with each curve;
   - neighbouring lines run in opposite directions;
   - a line that runs off the edge of its drawing carries on past it, so squares enter and leave
     out of sight; a line that stops inside the drawing fades its squares in and out at the ends;
     closed shapes just loop;
   - motion runs on the document clock, so scrolling never restarts it.
   data-lines="bare" only puts the drawing inline (for scripts that animate it themselves).
   Orange squares already drawn in a graphic are its still pose: shown instead of the moving ones
   when reduced motion is requested (see .nodes-still / .nodes-moving in the CSS). */
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const SPEED = 30.8;   // drawing units a second (1 unit = 1.79px at the 1280px design)
  const SPACING = 211;  // drawing units between squares on the same line
  const SIZE = 3.348;   // square size in drawing units, as in Figma
  const RUN_ON = 300;   // how far an edge-to-edge line continues past the drawing
  const FADE = 0.12;    // share of the trip spent fading in or out, on lines that end inside
  const ORANGE = /^#ff6c0[02]$/i;

  const el = (name, attrs, parent) => {
    const node = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return parent ? parent.appendChild(node) : node;
  };

  // an <img> of an SVG becomes the same drawing, inline, in the same place and size
  async function inline(img) {
    if (img instanceof SVGSVGElement) return img;
    const text = await (await fetch(img.src)).text();
    const svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
    if (svg.localName !== 'svg') return null;
    const [, , w, h] = svg.getAttribute('viewBox').split(/[\s,]+/).map(Number);
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    svg.setAttribute('class', img.className);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.style.cssText = `${img.style.cssText};aspect-ratio:${w}/${h}`; // height:auto in the CSS, which page rules may override
    const node = document.importNode(svg, true);
    img.replaceWith(node);
    return node;
  }

  // the line a square rides: the drawn shape, run on past the drawing's edges where it meets them
  function route(shape, box, defs, id) {
    const length = shape.getTotalLength();
    const a = shape.getPointAtLength(0), b = shape.getPointAtLength(length);
    const closed = Math.hypot(a.x - b.x, a.y - b.y) < 0.5;
    const left = box.x + 0.5, right = box.x + box.width - 0.5;
    const outA = !closed && (a.x <= left || a.x >= right), outB = !closed && (b.x <= left || b.x >= right);
    let d = shape.localName === 'path' ? shape.getAttribute('d') : null;
    if (!d) { // circles, rects and lines: trace them as a path
      d = '';
      for (let i = 0, n = Math.max(24, Math.ceil(length / 4)); i <= n; i++) {
        const p = shape.getPointAtLength(length * i / n);
        d += `${i ? 'L' : 'M'}${p.x.toFixed(3)} ${p.y.toFixed(3)}`;
      }
      if (closed) d += 'Z';
    }
    if (outA) d = `M${a.x + (a.x <= left ? -RUN_ON : RUN_ON)} ${a.y}L${a.x} ${a.y}` + d.replace(/^\s*M/i, 'L');
    if (outB) d += `L${b.x + (b.x <= left ? -RUN_ON : RUN_ON)} ${b.y}`;
    const path = el('path', { id, d }, defs);
    return { id, length: path.getTotalLength(), fades: !closed && !(outA && outB) };
  }

  let count = 0;
  async function animate(target) {
    const bare = target.getAttribute('data-lines') === 'bare'; // inline only: no squares on this one
    const svg = await inline(target).catch(() => null);
    if (!svg || 'linesReady' in svg.dataset) return;
    svg.dataset.linesReady = '';
    if (bare) return;
    svg.querySelectorAll('rect').forEach(r => { if (ORANGE.test(r.getAttribute('fill') || '')) r.classList.add('nodes-still'); });
    const shapes = [...svg.querySelectorAll('path, circle, rect, line, ellipse')].filter(s =>
      getComputedStyle(s).stroke !== 'none' && !s.hasAttribute('mask')
      && !s.closest('defs, mask, clipPath') && !s.classList.contains('nodes-still'));
    if (!shapes.length) return;

    const box = svg.viewBox.baseVal;
    const defs = el('defs', {}, svg);
    const moving = el('g', { class: 'nodes-moving', fill: '#ff6c00' }, svg);
    shapes.forEach((shape, i) => {
      const r = route(shape, box, defs, `line-route-${++count}`);
      const n = Math.max(1, Math.round(r.length / SPACING));
      const dur = r.length / SPEED;
      const backwards = i % 2 === 1;
      for (let k = 0; k < n; k++) {
        const begin = `${(-dur * (k + 0.5) / n).toFixed(2)}s`;
        const square = el('rect', { x: -SIZE / 2, y: -SIZE / 2, width: SIZE, height: SIZE }, moving);
        const motion = el('animateMotion', {
          dur: `${dur.toFixed(2)}s`, begin, repeatCount: 'indefinite', rotate: 'auto', calcMode: 'linear',
          keyPoints: backwards ? '1;0' : '0;1', keyTimes: '0;1',
        }, square);
        el('mpath', { href: `#${r.id}` }, motion);
        if (r.fades) el('animate', {
          attributeName: 'opacity', dur: `${dur.toFixed(2)}s`, begin, repeatCount: 'indefinite',
          values: '0;1;1;0', keyTimes: `0;${FADE};${1 - FADE};1`,
        }, square);
      }
    });
  }

  // tell anyone waiting on a drawing (system.js) once it is inline
  document.querySelectorAll('[data-lines]').forEach(async target => {
    await animate(target);
    document.dispatchEvent(new CustomEvent('lines:ready'));
  });
})();
