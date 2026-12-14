/* One continuous canvas, one transition.
   Every section's colour lives on a single backdrop behind the page. Each boundary between two
   sections plays the same scene, driven only by scroll position, so it reverses exactly:
   - the whole view changes colour together (no gradient band, no dividing line), passing through
     a faint warm tone when light meets dark;
   - the section leaving lags behind the scroll a little and fades;
   - the section arriving rises into place and fades in;
   - a soft warm light blooms at the boundary while it crosses, and dies down again.
   A section may name a focal object that stays lit and sinks into the next section instead of
   fading with the rest (the hero's dashboard).
   Without JS, or with reduced motion requested, sections keep their own backgrounds. */
(() => {
  // ms; how softly the scene follows the scroll (Lenis already eases wheel scrolling, so less then)
  const SMOOTHING = document.documentElement.classList.contains('lenis') ? 40 : 110;
  const BEGIN = 0.95;    // a transition starts when the next section's top is this far down the window
  const END = 0.46;      // ...and is complete here; the same for every boundary
  const TAIL = 0.4;      // a focal object takes this much longer (of the window) to sink away
  const RISE = 48;       // px the arriving content settles by
  const LAG = 0.1;       // of the window height, how far the leaving content trails the scroll

  const CREAM = [251, 253, 245], BLACK = [5, 5, 5], NIGHT = [8, 9, 11], WHITE = [255, 255, 255];
  const WARM = [196, 104, 48];
  // top colour, colour at its end, what moves (leaving, arriving), and an optional focal object
  const PAGE = [
    { at: '.hero', colour: CREAM, fade: '.hero-in', focal: '.tablet' },
    { at: '.system', colour: BLACK },
    { at: '.business', colour: CREAM },
    { at: '.challenge', colour: NIGHT },
    // one section: the white platform diagram runs straight into its orange block, whose own
    // gradient ends in cream, so the backdrop only has to be cream behind that end
    { at: '.platform', colour: WHITE, end: CREAM, endFrom: '.built', fade: '.platform > h2, .dome, .built' },
    { at: '.footer', colour: NIGHT },
  ];

  const clamp = v => Math.min(1, Math.max(0, v));
  const smooth = v => v * v * v * (v * (6 * v - 15) + 10);
  const ease = (v, from = 0, to = 1) => smooth(clamp((v - from) / (to - from)));
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const rgb = c => `rgb(${c.map(Math.round).join(' ')})`;
  const lum = c => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  // the colour of the whole view part way through a boundary
  const room = (a, b, p) => {
    const s = ease(p, 0.08, 0.92);
    return mix(mix(a, b, s), WARM, 0.16 * Math.abs(lum(a) - lum(b)) * Math.sin(Math.PI * s) ** 2);
  };
  const div = (name, parent) => { const el = document.createElement('div'); el.className = name; return parent.appendChild(el); };

  function start() {
    const root = document.documentElement;
    const backdrop = div('flow', document.body);
    backdrop.setAttribute('aria-hidden', 'true');
    const sections = PAGE.map(c => {
      const el = document.querySelector(c.at);
      return {
        el, colour: c.colour, end: c.end || c.colour, top: 0, painted: '',
        movers: c.fade ? [...el.querySelectorAll(c.fade)] : [el],
        focal: c.focal ? el.querySelector(c.focal) : null,
        endFrom: c.endFrom ? el.querySelector(c.endFrom) : null, endAt: 0,
        block: div('flow-block', backdrop),
      };
    });
    const boundaries = sections.slice(1).map((next, i) => ({
      from: sections[i], to: next, p: 0, q: 0, glow: div('flow-glow', backdrop), key: '',
    }));
    const moved = new Map(); // element -> its last inline style
    root.classList.add('is-flowing');

    let limit = 0, frame = 0, last = 0, shown = null;
    const pageTop = el => { let y = 0; for (; el; el = el.offsetParent) y += el.offsetTop; return y; };

    function measure() { // layout positions only, so our own transforms never feed back in
      const height = document.body.offsetHeight;
      // a pinned section (GSAP) is measured where its spacer sits, which never moves
      sections.forEach((s, i) => { s.top = i ? pageTop(s.el.closest('.pin-spacer') || s.el) : 0; });
      sections.forEach((s, i) => {
        const bottom = i + 1 < sections.length ? sections[i + 1].top + 2 : height;
        s.block.style.cssText = `top:${s.top}px;height:${bottom - s.top}px`;
        s.painted = '';
        if (s.endFrom) s.endAt = pageTop(s.endFrom) - s.top;
        if (s.focal) { s.focalTop = pageTop(s.focal); s.focalHeight = s.focal.offsetHeight; }
      });
      boundaries.forEach(b => { b.key = ''; });
      limit = root.scrollHeight - innerHeight;
    }

    const style = (el, css) => { if (moved.get(el) !== css) { moved.set(el, css); el.style.cssText = css; } };

    function render(y) {
      const vh = innerHeight;
      // progress of every boundary: the same window everywhere, shifted only where the page
      // cannot scroll far enough (the very top, and the footer)
      boundaries.forEach(b => {
        const at = b.to.top - y;
        const end = Math.max(vh * END, b.to.top - limit + 1);
        const begin = Math.min(end + vh * (BEGIN - END), b.to.top);
        b.p = clamp((begin - at) / (begin - end));
        b.q = clamp((end - at) / (vh * TAIL));
      });

      // colours: a section's top and end colours each turn into the next section's as it leaves,
      // and grow out of the previous section's end colour as it arrives
      sections.forEach((s, i) => {
        let top = s.colour, end = s.end;
        const before = boundaries[i - 1], after = boundaries[i];
        if (before && before.p < 1) {
          const from = before.from.end;
          top = room(from, top, before.p);
          end = room(from, end, before.p);
        }
        if (after && after.p > 0) {
          top = room(top, after.to.colour, after.p);
          end = room(end, after.to.colour, after.p);
        }
        const paint = rgb(top) === rgb(end) ? rgb(top)
          : s.endFrom ? `linear-gradient(${rgb(top)} ${s.endAt}px, ${rgb(end)} ${s.endAt}px)`
          : `linear-gradient(${rgb(top)}, ${rgb(end)})`;
        if (paint !== s.painted) { s.painted = paint; s.block.style.background = paint; }
      });

      // content: leaving lags and fades, arriving rises and fades in
      sections.forEach((s, i) => {
        const before = boundaries[i - 1], after = boundaries[i];
        const pin = before ? before.p : 1, pout = after ? after.p : 0;
        // the two overlap, so the view is never empty: one dissolves into the other
        const arrive = ease(pin, 0.2, 0.8);
        const shown = arrive * (1 - ease(pout, 0.05, 0.75));
        let shift = RISE * (1 - arrive);
        if (!after) shift = 0; // the last section stays put: moving it would lengthen the page
        shift += vh * LAG * ease(pout);
        const css = shown >= 1 && !shift ? '' : `opacity:${shown.toFixed(3)};transform:translateY(${shift.toFixed(2)}px)`;
        s.movers.forEach(el => style(el, s.focal ? `--rest:${shown.toFixed(3)}` : css));
        if (s.focal) focal(s, after);
      });

      boundaries.forEach(light);
    }

    // a focal object stays lit while the room changes around it, then tilts back and sinks away
    function focal(s, b) {
      const { p, q } = b;
      if (p === 0) return style(s.focal, '');
      const e = ease(p), h = s.focalHeight;
      const edge = 100 - 78 * ease(p, 0.3, 0.9) - 30 * q; // where it starts dissolving into the dark
      const sink = h * (0.2 * e + 0.14 * q);
      style(s.focal,
        `transform:perspective(1400px) translateY(${sink.toFixed(2)}px) rotateX(${(7 * e + 6 * q).toFixed(3)}deg) scale(${(1 - 0.05 * e - 0.05 * q).toFixed(4)});`
        + `opacity:${(1 - ease(q, 0.15, 1)).toFixed(3)};`
        + `filter:brightness(${(1 - 0.3 * ease(p, 0.4, 1)).toFixed(3)});`
        + `box-shadow:0 ${(40 * e).toFixed(1)}px ${(24 + 90 * e).toFixed(1)}px rgb(30 12 0 / ${(0.06 + 0.3 * Math.sin(Math.PI * p) ** 2).toFixed(3)});`
        + `border-color:${rgb(mix([200, 200, 200], [255, 176, 120], ease(p, 0.2, 0.6)))};`
        + (p > 0.3 ? `mask-image:linear-gradient(#000 ${edge.toFixed(2)}%,rgb(0 0 0 / .55) ${(edge + 26).toFixed(2)}%,rgb(0 0 0 / .12) ${(edge + 52).toFixed(2)}%,transparent ${(edge + 78).toFixed(2)}%)` : ''));
    }

    // warm light at the boundary (or around the focal object) while it crosses
    function light(b) {
      const { p, q, from, to } = b;
      const shade = room(from.end, to.colour, p);
      const contrast = Math.abs(lum(from.end) - lum(to.colour));
      let strength, top;
      if (from.focal) {
        strength = ease(p, 0, 0.2) * (1 - ease(q, 0.1, 1));
        top = from.focalTop + from.focalHeight * (0.45 + 0.2 * ease(p) + 0.14 * q);
      } else {
        strength = Math.sin(Math.PI * p) ** 2 * (0.35 + 0.65 * contrast) * (0.3 + 0.7 * (1 - lum(shade)));
        top = to.top;
      }
      const tone = mix([255, 214, 176], [118, 54, 16], 1 - lum(shade)).map(Math.round).join(' ');
      const key = strength < 0.002 ? 'off' : `${strength.toFixed(3)} ${top.toFixed(1)} ${tone}`;
      if (key === b.key) return;
      b.key = key;
      const g = b.glow.style;
      if (key === 'off') { g.opacity = 0; return; }
      g.top = `${top.toFixed(1)}px`;
      g.opacity = strength.toFixed(3);
      g.backgroundImage = `radial-gradient(50% 50%,${[1, 0.92, 0.75, 0.54, 0.34, 0.18, 0.08, 0.02, 0]
        .map(v => `rgb(${tone} / ${v})`).join()})`;
    }

    function tick(now) {
      const step = last ? Math.min(now - last, 50) : 16;
      const goal = scrollY;
      // a long jump (nav link, reload) lands directly instead of replaying every scene on the way
      if (shown === null || Math.abs(goal - shown) > innerHeight * 1.5) shown = goal;
      shown += (goal - shown) * (1 - Math.exp(-step / SMOOTHING));
      if (Math.abs(goal - shown) < 0.3) shown = goal;
      render(shown);
      const moving = shown !== goal;
      frame = moving ? requestAnimationFrame(tick) : 0;
      last = moving ? now : 0;
    }
    const request = () => { frame ||= requestAnimationFrame(tick); };
    const relayout = () => { measure(); request(); };

    const resized = new ResizeObserver(relayout);
    resized.observe(document.body);
    addEventListener('scroll', request, { passive: true });
    addEventListener('resize', relayout);
    measure();
    render(shown = scrollY);

    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
      removeEventListener('scroll', request);
      removeEventListener('resize', relayout);
      moved.forEach((_, el) => { el.style.cssText = ''; });
      backdrop.remove();
      root.classList.remove('is-flowing');
    };
  }

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let stop = null;
  const setup = () => {
    if (stop) stop();
    stop = still.matches ? null : start();
  };
  still.addEventListener('change', setup);
  setup();
})();
