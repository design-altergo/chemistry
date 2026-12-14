/* Challenge ⇄ With our Platform: one section that reorganises itself as you scroll.
   - The scroll position is the only clock. On desktop the section holds the screen for a little
     under one screen of scrolling while it changes, then scrolls on; on tablet and phone it changes
     while it passes. Scrolling up plays it backwards. No timers.
   - The scattered cards travel into the aligned row. Every card has its own connector from the
     pill, always fully drawn: down, across, down into the card. Each frame it is rebuilt from where
     the pill and that card actually are (position, rotation, height), so it never leaves the card.
     In the Challenge state each connector lies on one of the original routed lines and enters its
     card there; while the cards travel it straightens into the branching tree. The rest of the
     original tangle winds back.
   - A soft orange light runs out from the centre along the lines, both ways. No squares or dots.
   - The tab thumb slides with the scroll; clicking a tab glides the page to that end of the
     change while the section holds still, so nothing jumps.
   - Reduced motion: no hold and no travelling light; the section switches half way up the screen. */
(() => {
  const section = document.querySelector('.challenge');
  if (!section) return;
  const holder = section.closest('.challenge-pin') || section;
  const tabs = [...section.querySelectorAll('.switch button')];
  const thumb = section.querySelector('.switch-thumb');
  const pill = section.querySelector('.web-pill');
  const linkSvg = section.querySelector('svg.web-links');
  const cards = [1, 2, 3, 4].map(n => section.querySelector(`.note-${n}`));
  const NS = 'http://www.w3.org/2000/svg';
  const el = (name, attrs, parent) => {
    const node = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return parent.appendChild(node);
  };

  // the design, in its own units (1 = 1px at the 1280px design)
  const FROM = { 1: [613, 354.3, -5.6], 2: [859.4, 563, 0], 3: [1102.2, 401.07, 5.8], 4: [300.55, 540.31, 6.4] };
  const ROW = { 4: 176.4, 1: 485.4, 3: 794.4, 2: 1103.4 }; // card centres in the final row
  const ROW_TOP = 550, PILL_FROM = 444, PILL_TO = 354, PILL_H = 36, CX = 640;
  const PHONE_R = { 1: -3, 2: 0, 3: 3, 4: -2 };

  const JY = 470; // the tree's branching line
  // where each connector starts, in the Challenge state, so it lies on the original drawing:
  // ax: its stem under the pill, jy: the line it runs along, at: a point inside the card it enters,
  // r: the corner radius of that original line
  const START = {
    1: { ax: 640, jy: 465, at: [492, 382], r: 20 },  // left out of the pill, up into the card
    2: { ax: 640, jy: 465, at: [819, 548], r: 20 },  // right out of the pill, down into the card
    3: { ax: 640, jy: 464, at: [1071, 420], r: 10 }, // right out of the pill, up into the card
    4: { ax: 616, jy: 514, at: [404, 514], r: 20 },  // down out of the pill, left into the card
  };
  const mix = (a, b, t) => a + (b - a) * t;
  // the two themes
  const LINE_CHALLENGE = [94, 62, 45], LINE_PLATFORM = [52, 70, 58];      // muted orange → green-tinted
  const LIGHT_CHALLENGE = [255, 154, 82], LIGHT_PLATFORM = [120, 214, 120];
  const ICON_CHALLENGE = '#2a1709', ICON_PLATFORM = '#1c3a1e';            // dark orange → dark green
  const blend = (a, b, t) => `rgb(${a.map((v, i) => Math.round(mix(v, b[i], t))).join(' ')})`;

  // a line through points, with soft corners (radius r, never more than its segments allow)
  function rounded(pts, R) {
    pts = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.01);
    const f = n => n.toFixed(2);
    let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const [px, py] = pts[i - 1], [x, y] = pts[i], [nx, ny] = pts[i + 1];
      const l1 = Math.hypot(x - px, y - py), l2 = Math.hypot(nx - x, ny - y);
      const r = Math.min(R, i === 1 ? l1 : l1 / 2, i === pts.length - 2 ? l2 : l2 / 2);
      d += `L${f(x - (x - px) / l1 * r)} ${f(y - (y - py) / l1 * r)}Q${f(x)} ${f(y)} ${f(x + (nx - x) / l2 * r)} ${f(y + (ny - y) / l2 * r)}`;
    }
    const e = pts[pts.length - 1];
    return d + `L${f(e[0])} ${f(e[1])}`;
  }
  // the end state alone (no GSAP): straight down from the pill into each card's top centre
  const treeLink = n => rounded([[CX, PILL_TO + PILL_H / 2], [CX, JY], [ROW[n], JY], [ROW[n], ROW_TOP]], 16);
  const filterId = 'link-glow';
  el('filter', { id: filterId, x: '-20%', y: '-20%', width: '140%', height: '140%' }, linkSvg).innerHTML =
    '<feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>';
  const links = cards.map(() => el('path', { class: 'link' }, linkSvg));
  const glowLayer = el('g', { filter: `url(#${filterId})`, opacity: 0 }, linkSvg);
  const glows = cards.map(() => el('path', { class: 'glow', 'stroke-dasharray': '0 99999' }, glowLayer));

  let solved = false;
  function showTab(next) {
    if (next === solved) return;
    solved = next;
    tabs.forEach((tab, i) => {
      const on = (i === 1) === solved;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-selected', String(on));
    });
    section.querySelectorAll('.is-problem, .is-solution').forEach(n =>
      n.setAttribute('aria-hidden', String(n.classList.contains('is-solution') !== solved)));
  }
  function placeThumb(t) { // t: 0 on Challenge, 1 on With our Platform
    const [a, b] = tabs;
    const x = a.offsetLeft + (b.offsetLeft - a.offsetLeft) * t;
    const w = a.offsetWidth + (b.offsetWidth - a.offsetWidth) * t;
    thumb.style.setProperty('--tx', `${x.toFixed(2)}px`);
    thumb.style.setProperty('--tw', `${w.toFixed(2)}px`);
  }

  if (!window.gsap || !window.ScrollTrigger) { // plain fallback: tabs switch the two designs
    tabs.forEach((tab, i) => tab.addEventListener('click', () => {
      showTab(i === 1);
      section.classList.toggle('is-solved', solved);
      links.forEach((p, k) => solved ? p.setAttribute('d', treeLink(k + 1)) : p.removeAttribute('d'));
    }));
    return;
  }
  gsap.registerPlugin(ScrollTrigger);
  section.classList.add('is-scrubbed', 'has-thumb');

  // the original curves wind back along their own length
  const prepareCurves = svg => {
    if ('retract' in svg.dataset) return;
    svg.dataset.retract = '';
    svg.querySelectorAll(':scope > :is(path, rect)').forEach(s => {
      s.style.setProperty('--len', s.getTotalLength().toFixed(1));
      s.classList.add('retract');
    });
  };

  // light along the original curves: from the point nearest the pill, out both ways
  function curveLight(svg) {
    const shapes = [...svg.querySelectorAll(':scope > :is(path, rect)')];
    const g = document.createElementNS(NS, 'g');
    const unit = svg.viewBox.baseVal.width / svg.getBoundingClientRect().width || 0.558;
    const id = 'curve-glow';
    g.innerHTML = `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${(2.2 * unit).toFixed(2)}" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
    g.setAttribute('filter', `url(#${id})`);
    svg.appendChild(g);
    const p = pill.getBoundingClientRect();
    const c = new DOMPoint(p.left + p.width / 2, p.top + p.height / 2).matrixTransform(svg.getScreenCTM().inverse());
    const SEG = 34 * unit, SPEED = 150 * unit, REST = 1400, runs = [];
    shapes.forEach(shape => {
      const L = shape.getTotalLength();
      let s0 = 0, best = Infinity;
      for (let i = 0, n = Math.ceil(L / 2); i <= n; i++) {
        const q = shape.getPointAtLength(L * i / n), d = Math.hypot(q.x - c.x, q.y - c.y);
        if (d < best) { best = d; s0 = L * i / n; }
      }
      [L - s0, -s0].forEach(dist => {
        if (Math.abs(dist) < SEG) return;
        const s = shape.cloneNode();
        for (const a of ['class', 'style', 'stroke', 'id']) s.removeAttribute(a);
        s.setAttribute('class', 'sweep');
        s.setAttribute('stroke-width', (1.4 * unit).toFixed(3));
        s.setAttribute('stroke-dasharray', `${SEG.toFixed(1)} ${(L + SEG * 2).toFixed(1)}`);
        g.appendChild(s);
        const start = dist > 0 ? s0 : s0 - SEG, travel = Math.abs(dist) / SPEED * 1000, k = travel / (travel + REST);
        runs.push(s.animate([
          { strokeDashoffset: -start, opacity: 0, offset: 0 }, { opacity: 1, offset: k * 0.15 },
          { opacity: 1, offset: k * 0.75 }, { strokeDashoffset: -(start + dist), opacity: 0, offset: k },
          { strokeDashoffset: -(start + dist), opacity: 0, offset: 1 },
        ], { duration: travel + REST, iterations: Infinity }));
      });
    });
    return { g, stop: () => { runs.forEach(r => r.cancel()); g.remove(); } };
  }

  function start() {
    const curves = section.querySelector('svg.web-lines');
    if (!curves || 'scrubbed' in section.dataset) return;
    section.dataset.scrubbed = '';
    prepareCurves(curves);
    const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
    const rowCopyHeight = () => Math.max(...cards.map(c => c.querySelector('.note-copy > .is-solution').offsetHeight));
    let trigger = null;

    const mm = gsap.matchMedia();
    mm.add({ any: 'all', desk: '(min-width: 1024px)', still: '(prefers-reduced-motion: reduce)' }, ctx => { // 'any': run on every screen
      const { desk, still } = ctx.conditions;
      // everything that moves, as plain numbers the timeline tweens; render() applies them
      const S = {
        cards: cards.map((_, k) => { const f = FROM[k + 1]; return { x: f[0], y: f[1], ay: -50, r: desk ? f[2] : PHONE_R[k + 1], m: 0, hp: 0 }; }),
        pill: PILL_FROM, glow: 0, tab: 0, theme: 0, // theme: 0 Challenge (orange), 1 platform (green)
      };
      // each card's connector entry point, in the card's own frame (centre = 0,0, unrotated),
      // taken from the Challenge drawing once; it slides to the top centre as the card travels
      const local = cards.map((card, k) => {
        const n = k + 1, f = FROM[n], [wx, wy] = START[n].at, a = -f[2] * Math.PI / 180;
        const dx = wx - f[0], dy = wy - f[1]; // the card is centred on its x, y in this state
        return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)];
      });
      function render() {
        S.cards.forEach((c, k) => {
          const card = cards[k];
          if (desk) {
            card.style.setProperty('--nx', `${c.x / 10}rem`);
            card.style.setProperty('--ny', `${c.y / 10}rem`);
            card.style.setProperty('--nay', `${c.ay}%`);
          }
          card.style.setProperty('--nr', `${c.r}deg`);
        });
        if (desk) {
          pill.style.top = `${S.pill / 10}rem`;
          const row = rowCopyHeight();
          S.cards.forEach((c, k) => {
            const copy = cards[k].querySelector('.note-copy');
            copy.style.height = `${mix(copy.querySelector('.is-problem').offsetHeight, row, c.hp).toFixed(2)}px`;
          });
        }
        placeThumb(S.tab);
        showTab(S.tab >= 0.5);
        pill.style.setProperty('--green', S.theme.toFixed(3));
        if (!desk) return;
        const line = blend(LINE_CHALLENGE, LINE_PLATFORM, S.theme), light = blend(LIGHT_CHALLENGE, LIGHT_PLATFORM, S.theme);
        links.forEach(p => { p.style.stroke = line; });
        glows.forEach(p => { p.style.stroke = light; });
        const unit = 10 / rem(); // design units per css px
        const stemY = S.pill + PILL_H / 2; // starts under the pill, so it always leaves the pill
        S.cards.forEach((c, k) => {
          const n = k + 1, st = START[n], m = c.m, h = cards[k].offsetHeight * unit;
          // where the card is now: centre and turn, exactly as CSS places it
          const cy = c.y + (c.ay / 100) * h + h / 2, a = c.r * Math.PI / 180;
          const lx = mix(local[k][0], 0, m), ly = mix(local[k][1], -h / 2, m);
          const ex = c.x + lx * Math.cos(a) - ly * Math.sin(a);
          const ey = cy + lx * Math.sin(a) + ly * Math.cos(a);
          const ax = mix(st.ax, CX, m), jy = mix(st.jy, JY, m);
          const d = rounded([[ax, stemY], [ax, jy], [ex, jy], [ex, ey]], mix(st.r, 16, m));
          links[k].setAttribute('d', d);
          glows[k].setAttribute('d', d);
        });
        glowLayer.setAttribute('opacity', S.glow.toFixed(3));
      }

      const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' }, onUpdate: render });
      tl.set({}, {}, 10); // the timeline runs 0–10
      // 0–3.5: the scattered curves wind back
      const curveLit = still ? null : curveLight(curves);
      if (curveLit) tl.fromTo(curveLit.g, { opacity: 1 }, { opacity: 0, duration: 1.5 }, 0);
      tl.fromTo(curves.querySelectorAll('.retract'), { strokeDashoffset: 0 },
        { strokeDashoffset: (i, s) => s.style.getPropertyValue('--len'), duration: 4, ease: 'power1.inOut', stagger: 0.1 }, 0.4);
      // Timing. The timeline runs 0–10; a tab click plays it in 5s (1 unit ≈ 500ms, a little
      // quicker mid-way) and scrolling through the hold paces it alike. Nothing starts at once:
      //   cards travel one after another, 0.5 apart (≈ 220–250ms), each ≈ 2.5s on its way;
      //   on the way each card's copy leaves (≈ 400ms), then the new copy rises in (≈ 750–850ms),
      //   then its icon (≈ 620–700ms) — the icon always after its card's text;
      //   heading out ≈ 570ms then in ≈ 700ms; description a beat behind (≈ 660ms in);
      //   badge, lines and icon backgrounds turn from orange to green together, half way.
      [2, 4, 1, 3].forEach((n, k) => {
        const c = S.cards[n - 1], card = cards[n - 1], at = 0.8 + k * 0.5;
        tl.to(c, { x: desk ? ROW[n] : c.x, y: desk ? ROW_TOP : c.y, ay: 0, r: 0, m: 1, duration: 5, ease: 'power2.inOut' }, at);
        const [pA, pB] = card.querySelectorAll('.note-copy > div');
        const [iA, iB] = card.querySelectorAll('.note-icon img');
        const mid = at + 1.8;
        // the old copy is fully gone before the new one starts: never both at once
        tl.fromTo(pA, { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: -6, duration: 0.8, ease: 'power1.in' }, mid)
          .fromTo(pB, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 1.7, ease: 'power2.out' }, mid + 0.8)
          .fromTo(iA, { autoAlpha: 1, scale: 1, rotation: 0 }, { autoAlpha: 0, scale: 0.6, rotation: -30, duration: 0.8, ease: 'power1.in' }, mid)
          .fromTo(iB, { autoAlpha: 0, scale: 0.6, rotation: 30 }, { autoAlpha: 1, scale: 1, rotation: 0, duration: 1.4, ease: 'power2.out' }, mid + 1.3)
          .fromTo(card.querySelector('.note-icon'), { backgroundColor: ICON_CHALLENGE }, { backgroundColor: ICON_PLATFORM, duration: 1.6, ease: 'power1.inOut' }, mid + 0.8);
        // in the row every card is as tall as the tallest, so the four line up (render() measures
        // the copy live, so late fonts or a resize can never leave a stale height behind)
        if (desk) tl.to(c, { hp: 1, duration: 1.8, ease: 'power1.inOut' }, mid + 0.4);
      });
      // the badge rises to the top of the tree
      tl.to(S, { pill: PILL_TO, duration: 4.4, ease: 'power2.inOut' }, 1.6);
      // half way the whole section changes theme together: tab, heading, description, badge
      // colour and label, line colour. Old text leaves completely (hidden) before new text comes.
      tl.to(S, { tab: 1, duration: 1.2, ease: 'power2.inOut' }, 3.9);
      tl.to(S, { theme: 1, duration: 1.6, ease: 'power1.inOut' }, 4);
      const [faceA, faceB] = pill.querySelectorAll('.pill-face');
      tl.fromTo(faceA, { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: -6, duration: 0.6, ease: 'power1.in' }, 4.1)
        .fromTo(faceB, { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: 1, ease: 'power2.out' }, 4.7);
      const [heading, copy] = section.querySelectorAll('.swap');
      const swapText = (swap, out, outFor, inAt, inFor) => {
        const [a, b] = swap.children;
        tl.fromTo(a, { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: -12, duration: outFor, ease: 'power1.in' }, out)
          .fromTo(b, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: inFor, ease: 'power2.out' }, inAt);
      };
      swapText(heading, 3.2, 1.3, 4.5, 1.6);
      swapText(copy, 3.4, 1.2, 4.8, 1.5);
      // once the tree is in place, light runs along it
      if (!still) tl.to(S, { glow: 1, duration: 1.2 }, 8.2);

      // light running out from the centre along the new lines, on the page clock
      const run = still ? null : time => {
        if (S.glow <= 0) return;
        const phase = Math.min(1, (time % 3.4) / 2.4), SEG = 40; // 2.4s out, 1s dark
        glows.forEach(g => {
          const L = g.getTotalLength();
          g.style.strokeDasharray = `${SEG} ${(L + SEG * 2).toFixed(1)}`;
          g.style.strokeDashoffset = (SEG - phase * (L + SEG)).toFixed(1);
        });
      };
      if (run) gsap.ticker.add(run);

      if (still) {
        trigger = ScrollTrigger.create({ trigger: section, start: 'center 50%', end: 'max',
          onToggle: self => tl.progress(self.isActive ? 1 : 0) });
      } else if (desk) {
        trigger = ScrollTrigger.create({ trigger: holder, pin: true, start: 'top top',
          end: () => `+=${Math.round(innerHeight * 1.5)}`, scrub: 0.8, animation: tl, invalidateOnRefresh: true });
      } else {
        trigger = ScrollTrigger.create({ trigger: section, start: 'top 65%', end: 'bottom 90%',
          scrub: 0.8, animation: tl, invalidateOnRefresh: true });
      }
      tl.progress(0);
      render();
      ScrollTrigger.addEventListener('refresh', render); // new sizes: re-measure the cards

      return () => { // a different screen size: clean slate for the next layout
        if (run) gsap.ticker.remove(run);
        ScrollTrigger.removeEventListener('refresh', render);
        curveLit?.stop();
        trigger = null;
        cards.forEach(card => ['--nx', '--ny', '--nay', '--nr'].forEach(v => card.style.removeProperty(v)));
        pill.style.removeProperty('top');
        pill.style.removeProperty('--green');
        cards.forEach(card => card.querySelector('.note-copy').style.removeProperty('height'));
        links.forEach(p => p.removeAttribute('d'));
        showTab(false);
        placeThumb(0);
      };
    });

    // tabs: glide to that end of the change, slowly enough that the whole sequence plays at its
    // intended pace (5s for the full change, less from part way). The ease is mostly even, so the
    // middle, where the heading and badge change, isn't rushed. The scroll position stays
    // the single source of truth, so a click and scrolling can never disagree; while the section
    // holds still, nothing else on the page moves.
    const glide = t => 0.75 * t + 0.25 * (0.5 - Math.cos(Math.PI * t) / 2);
    tabs.forEach((tab, i) => tab.addEventListener('click', () => {
      if (!trigger) return;
      const y = i === 1 ? trigger.end : trigger.start;
      const left = Math.abs(y - scrollY) / Math.max(1, trigger.end - trigger.start);
      if (window.lenis) lenis.scrollTo(y, { duration: Math.max(1.4, 5 * Math.min(1, left)), easing: glide });
      else scrollTo({ top: y, behavior: 'smooth' });
    }));
    ScrollTrigger.refresh();

    // ScrollTrigger measures where things are once. Anything above that changes height later
    // (an image or font arriving, a line drawing being inlined) would leave the hold starting in
    // the wrong place: the section would pin over the one above it. Re-measure whenever the page
    // height changes.
    let height = document.body.offsetHeight, wait = 0;
    new ResizeObserver(() => {
      const h = document.body.offsetHeight;
      if (h === height) return;
      height = h;
      clearTimeout(wait);
      wait = setTimeout(() => ScrollTrigger.refresh(), 120);
    }).observe(document.body);
  }

  // the curves become an inline drawing once lines.js has fetched them
  document.addEventListener('lines:ready', start);
  start();
})();
