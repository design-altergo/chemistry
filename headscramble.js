/* Scramble-decode on the main headings, as in the reference: when the mouse enters a heading, a
   wave runs through it from the first letter to the last. Each letter in turn shuffles through
   random letters of the same case (and about the same width) for a moment, then settles back to itself, so the scramble
   sweeps ahead and the real heading decodes along behind it. Spaces and punctuation stay put;
   there are never digits. One pass per entry: leave and come back to play it again.
   - Which headings: TITLES below (main, section, feature, card and CTA titles; not small labels).
   - No layout shift: for the length of a pass each word is wrapped in a plain inline span (no
     change to spacing or line breaks) and made transparent, and the shuffling words are drawn on a
     layer above, each starting at its word's own left edge with its letters set naturally. Afterwards the heading is put back
     exactly as it was, so its text is always there for screen readers and search engines.
   - Only with a mouse (devices that can hover); on touch screens headings stay as they are.
   - Reduced motion: off. */
(() => {
  const TITLES = 'h1, h2, .row h3, .panel-copy h3, .dome-center h3';
  const STEP = 11;      // ms between one letter starting and the next (the wave's speed)
  const MAX_SPREAD = 520; // long headings sweep faster so a pass never drags
  const HOLD = 340;     // how long each letter shuffles before it settles
  const SWAP = 42;      // ms between random letters
  const LOWER = 'abcdefghijklmnopqrstuvwxyz', UPPER = LOWER.toUpperCase();

  const mouse = matchMedia('(hover: hover) and (pointer: fine)');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // how strongly a piece of the heading shows (0 = hidden), counting fades between it and the heading
  const strength = (el, h) => {
    let o = 1;
    for (let n = el; n && n !== h; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden') return 0;
      o *= +cs.opacity;
    }
    const cs = getComputedStyle(h);
    return cs.visibility === 'hidden' ? 0 : o;
  };
  // stand-ins for a letter: same case and close to the same width in the heading's font, so a
  // scrambled word stays about as long as the real one (measured once per font)
  const ctx = document.createElement('canvas').getContext('2d');
  const pools = new Map();
  if (document.fonts) document.fonts.ready.then(() => pools.clear()); // measure again in the real font
  const poolFor = (ch, font) => {
    const key = font + '|' + ch;
    if (pools.has(key)) return pools.get(key);
    ctx.font = font;
    const set = ch === ch.toUpperCase() ? UPPER : LOWER;
    const w = ctx.measureText(ch).width || 1;
    const ranked = [...set].filter(c => c !== ch)
      .map(c => [c, Math.abs(ctx.measureText(c).width - w) / w]).sort((a, b) => a[1] - b[1]);
    const close = ranked.filter(([, d]) => d <= 0.22).map(([c]) => c);
    const pool = close.length >= 5 ? close : ranked.slice(0, 6).map(([c]) => c);
    pools.set(key, pool);
    return pool;
  };
  const randomLike = (ch, font) => {
    const pool = poolFor(ch, font);
    return pool[Math.floor(Math.random() * pool.length)];
  };

  function play(h, done) {
    // 1. wrap each visible word in a plain span (spaces stay ordinary text)
    const walker = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
    const texts = [];
    for (let t; (t = walker.nextNode());) if (t.data.trim() && strength(t.parentElement, h) > 0.02) texts.push(t);
    if (!texts.length) return done();
    const wraps = [], words = [], chars = [];
    texts.forEach(t => {
      const o = strength(t.parentElement, h);
      const wrap = document.createElement('span');
      wrap.className = 'sc-text';
      t.data.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) { wrap.appendChild(document.createTextNode(part)); return; }
        const s = document.createElement('span');
        s.textContent = part;
        wrap.appendChild(s);
        const word = { s, o, shown: [...part], dirty: false, font: '' };
        word.shown.forEach((ch, k) => chars.push({ word, k, ch, letter: /\p{L}/u.test(ch) }));
        words.push(word);
      });
      t.replaceWith(wrap);
      wraps.push([wrap, t]);
    });

    // 2. the layer: one cell per word, on the word's own left edge, its letters set naturally, so
    //    the decoded start of a word never moves and only its still-scrambled end varies
    const restorePos = getComputedStyle(h).position === 'static';
    if (restorePos) h.style.position = 'relative';
    const box = h.getBoundingClientRect();
    const layer = document.createElement('span');
    layer.className = 'sc-layer';
    layer.setAttribute('aria-hidden', 'true');
    words.forEach(w => {
      const r = w.s.getBoundingClientRect();
      const cs = getComputedStyle(w.s);
      const cell = document.createElement('span');
      cell.className = 'sc-cell';
      cell.textContent = w.s.textContent;
      // font first: the shorthand carries the heading's own line-height, which must not win. The
      // cell is exactly the word's content box with line-height equal to it, so its letters sit on
      // the very same baseline as the real word underneath (no drop when a pass starts or ends)
      cell.style.cssText = `font:${cs.font};letter-spacing:${cs.letterSpacing};font-kerning:${cs.fontKerning};font-feature-settings:${cs.fontFeatureSettings};` +
        `text-transform:${cs.textTransform};color:${cs.color};opacity:${w.o};` +
        `left:${r.left - box.left - h.clientLeft}px;top:${r.top - box.top - h.clientTop}px;height:${r.height}px;line-height:${r.height}px`;
      layer.appendChild(cell);
      w.cell = cell;
      w.font = cs.font;
    });
    const step = Math.min(STEP, MAX_SPREAD / Math.max(1, chars.length - 1));
    chars.forEach((c, i) => { c.start = i * step; c.end = c.start + HOLD; c.next = c.start; });
    h.appendChild(layer);
    h.classList.add('is-scrambling');

    // 3. one loop drives every letter
    const t0 = performance.now();
    const last = chars[chars.length - 1].end;
    const tick = now => {
      const t = now - t0;
      for (const c of chars) {
        if (!c.letter || t < c.start || c.settled) continue;
        if (t >= c.end) { c.word.shown[c.k] = c.ch; c.settled = true; c.word.dirty = true; continue; }
        if (t >= c.next) { c.word.shown[c.k] = randomLike(c.ch, c.word.font); c.next = t + SWAP; c.word.dirty = true; }
      }
      for (const w of words) if (w.dirty) { w.cell.textContent = w.shown.join(''); w.dirty = false; }
      if (t < last) return requestAnimationFrame(tick);
      h.classList.remove('is-scrambling');
      layer.remove();
      wraps.forEach(([wrap, t]) => wrap.replaceWith(t));
      if (restorePos) h.style.position = '';
      done();
    };
    requestAnimationFrame(tick);
  }

  document.querySelectorAll(TITLES).forEach(h => {
    let playing = false, armed = true;
    h.addEventListener('pointerenter', e => {
      if (e.pointerType === 'touch' || !mouse.matches) return;
      if (armed && !playing) { playing = true; play(h, () => { playing = false; }); }
      armed = false;
    });
    h.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') armed = true; });
  });
})();
