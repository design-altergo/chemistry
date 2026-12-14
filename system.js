/* One System: the diagram and the five rows tell the same story.
   - While a row is in the middle of the screen it is the active feature: the row is highlighted
     and the diagram lights that feature's points. Before the first row reaches the middle, and
     after the last has passed it, nothing is lit. One GSAP ScrollTrigger over the rows decides this.
   - Pointing at a row shows its feature; pointing at a point on the diagram lights just that point.
     Leaving restores the scroll state.
   - Lighting a point brightens its border and glow (never its size or position) and runs a brighter
     copy of its own dotted spoke out from the logo to it. No new lines are drawn.
   The spokes live in the orbit drawing, which lines.js puts inline; the spokes are wired up once
   it is ready. */
(() => {
  const section = document.querySelector('.system');
  if (!section) return;
  const list = section.querySelector('.rows');
  const rows = [...section.querySelectorAll('.row')];
  const tags = [...section.querySelectorAll('.orbit li')];
  const NS = 'http://www.w3.org/2000/svg';
  const HUB = { x: 357.14, y: 1112.2 }; // the logo's centre in the orbit drawing's own units

  // the points each row lights, matched by name
  const points = rows.map(row => (row.dataset.points || '').split('|')
    .map(name => tags.findIndex(li => li.textContent.trim() === name.trim())).filter(i => i >= 0));

  // state: the feature from scroll, and anything the pointer is holding
  let fromScroll = -1, heldRow = null, heldPoint = null;

  // each point's dotted spoke gets a brighter twin, revealed from the logo outwards
  const spokes = new Array(tags.length).fill(null);
  function wireSpokes() {
    const svg = section.querySelector('svg.orbit-lines');
    if (!svg || 'spokes' in svg.dataset) return;
    svg.dataset.spokes = '';
    const toDrawing = svg.getScreenCTM().inverse();
    const centre = li => {
      const r = li.querySelector('.tag').getBoundingClientRect();
      return new DOMPoint(r.left + r.width / 2, r.top + r.height / 2).matrixTransform(toDrawing);
    };
    const tagAt = tags.map(centre);
    const defs = svg.querySelector('defs') || svg.insertBefore(document.createElementNS(NS, 'defs'), svg.firstChild);
    const dist = ([x, y]) => Math.hypot(x - HUB.x, y - HUB.y);
    const angle = (x, y) => Math.atan2(y - HUB.y, x - HUB.x);
    const found = [...svg.querySelectorAll(':scope > path')].filter(p => (p.getAttribute('fill') || '').startsWith('url(')).map(path => {
      const b = path.getBBox();
      const corners = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]];
      const far = corners.reduce((m, c) => dist(c) > dist(m) ? c : m);
      const near = corners.reduce((m, c) => dist(c) < dist(m) ? c : m);
      return { path, far, near, a: angle(...far) };
    });
    // pair spokes and points by direction from the logo, closest pairs first, each used once
    const turn = (p, q) => Math.abs(Math.atan2(Math.sin(p - q), Math.cos(p - q)));
    const pairs = [];
    found.forEach((s, k) => tagAt.forEach((t, i) => pairs.push([turn(s.a, angle(t.x, t.y)), k, i])));
    pairs.sort((p, q) => p[0] - q[0]);
    const usedSpoke = new Set(), usedTag = new Set();
    for (const [, k, i] of pairs) {
      if (usedSpoke.has(k) || usedTag.has(i)) continue;
      usedSpoke.add(k); usedTag.add(i);
      const { path, far, near } = found[k];
      const mask = document.createElementNS(NS, 'mask');
      mask.id = `spoke-reveal-${k}`;
      mask.setAttribute('maskUnits', 'userSpaceOnUse');
      const reveal = document.createElementNS(NS, 'line');
      for (const [a, v] of [['x1', near[0]], ['y1', near[1]], ['x2', far[0]], ['y2', far[1]]]) reveal.setAttribute(a, v);
      reveal.setAttribute('pathLength', '1');
      reveal.setAttribute('class', 'spoke-reveal');
      mask.appendChild(reveal);
      defs.appendChild(mask);
      const twin = path.cloneNode();
      twin.setAttribute('fill', '#ff8a3d');
      twin.setAttribute('mask', `url(#${mask.id})`);
      twin.setAttribute('class', 'spoke-lit');
      path.after(twin);
      spokes[i] = [twin, reveal];
    }
    paint();
  }
  document.addEventListener('lines:ready', wireSpokes);
  wireSpokes();

  function paint() {
    const feature = heldRow ?? fromScroll;
    const lit = heldPoint !== null ? new Set([heldPoint]) : new Set(points[feature] || []);
    rows.forEach((row, i) => row.classList.toggle('is-active', i === feature));
    tags.forEach((li, i) => li.classList.toggle('is-lit', lit.has(i)));
    spokes.forEach((pair, i) => pair && pair.forEach(el => el.classList.toggle('is-lit', lit.has(i))));
  }

  rows.forEach((row, i) => {
    row.addEventListener('mouseenter', () => { heldRow = i; paint(); });
    row.addEventListener('mouseleave', () => { heldRow = null; paint(); });
    row.addEventListener('focusin', () => { heldRow = i; paint(); });
    row.addEventListener('focusout', () => { heldRow = null; paint(); });
  });
  tags.forEach((li, i) => {
    li.addEventListener('mouseenter', () => { heldPoint = i; paint(); });
    li.addEventListener('mouseleave', () => { heldPoint = null; paint(); });
  });

  const n = rows.length;
  const fromProgress = (p, active) => {
    fromScroll = active ? Math.min(n - 1, Math.floor(p * n)) : -1;
    paint();
  };
  const pageTop = el => { let y = 0; for (; el; el = el.offsetParent) y += el.offsetTop; return y; };

  if (window.gsap && window.ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
    // from the first row's top reaching the middle of the screen to the last row's bottom doing so;
    // layout positions, so the section's own entrance movement can't shift them
    ScrollTrigger.create({
      trigger: list,
      start: () => pageTop(list) - innerHeight / 2,
      end: () => pageTop(list) + list.offsetHeight - innerHeight / 2,
      invalidateOnRefresh: true,
      onUpdate: self => fromProgress(self.progress, self.isActive),
      onToggle: self => fromProgress(self.progress, self.isActive),
    });
    new ResizeObserver(() => ScrollTrigger.refresh()).observe(document.body);
  } else {
    const sense = () => {
      const top = list.getBoundingClientRect().top - innerHeight / 2;
      const p = -top / list.offsetHeight;
      fromProgress(p, p >= 0 && p < 1);
    };
    addEventListener('scroll', sense, { passive: true });
    sense();
  }
  paint();
})();
