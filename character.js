/* Hero character.
   One drawing (assets/scientist.png) is laid over a fine mesh and bent on the GPU, so every
   screen refresh shows the next moment of one continuous movement. No images are swapped.
   Every motion is a function of the loop phase 0..1, so the end always meets the start.
   Without WebGL, or with reduced motion requested, the plain <img> stays visible. */
(() => {
  const img = document.querySelector('.hero-figure img');
  if (!img) return;

  const W = 301, H = 506, CELL = 3, LOOP = 7000;
  // Head lift in degrees at ten even points of the loop: the rhythm of the ten source poses
  const LIFT = [0, -1.6, -0.6, 5, 10.5, 9.5, 3, -1, -1.8, -1];
  const LAG = 0.014; // how far the loose hair trails the head, in loop phase

  const VERTEX = `
    precision highp float;
    attribute vec2 p;
    uniform float head, hair, hand, pen, brow;
    varying vec2 src;
    vec2 turn(vec2 q, vec2 c, float a) {
      q -= c;
      return c + vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
    }
    void main() {
      src = p;
      vec2 q = p;

      // brow
      vec2 b = (p - vec2(147., 149.)) / vec2(17., 7.);
      q.y -= brow * max(0., 1. - dot(b, b));

      // head: turns about the base of the neck, easing to nothing at the collar
      float s = dot(p - vec2(193., 221.), vec2(-.427, -.904));
      float w = smoothstep(0., 26., s) * (1. - smoothstep(225., 250., p.y));
      float loose = smoothstep(165., 100., p.x) * smoothstep(150., 120., p.y);
      q = mix(q, turn(q, vec2(226., 192.), mix(head, hair, loose)), w);

      // writing hand: slides along the tablet edge and tilts on the pen tip; cuff and tablet stay put
      vec2 d = p - vec2(44.5, 355.8);
      float above = dot(d, vec2(.566, -.824));
      float wrist = dot(p - vec2(80., 345.), vec2(.81, .59));
      float h = smoothstep(46., 64., p.x) * (1. - smoothstep(118., 138., p.x))
              * (1. - smoothstep(16., 56., wrist)) * smoothstep(265., 300., p.y);
      q = mix(q, turn(q, vec2(71., 371.), pen), h * smoothstep(0., 16., above));
      q += vec2(.824, .566) * hand * h * smoothstep(-14., -3., above);

      gl_Position = vec4(2. * q.x / ${W}. - 1., 1. - 2. * q.y / ${H}., 0., 1.);
    }`;

  const FRAGMENT = `
    precision highp float;
    uniform sampler2D art;
    uniform float lid;
    varying vec2 src;
    void main() {
      vec4 c = texture2D(art, src / vec2(${W}., ${H}.));
      // blink: eyelid slides down over the eye, below the glasses arm
      vec2 e = src - vec2(150.8, 160.8);
      float under = smoothstep(1.6, 2.6, src.y - 156.7 + .44 * (src.x - 151.7));
      e = vec2(e.x * .93 - e.y * .37, e.x * .37 + e.y * .93);
      float eye = under * (1. - smoothstep(.7, 1.2, length(e / vec2(3.8, 2.3))));
      vec3 skin = texture2D(art, vec2(154., 166.) / vec2(301., 506.)).rgb * vec3(.96, .82, .70);
      c.rgb = mix(c.rgb, skin, eye * lid);
      float lash = under * (1. - smoothstep(.1, .75, abs(e.y - 1.1 + e.x * e.x * .05))) * (1. - smoothstep(1.8, 3.8, abs(e.x)));
      c.rgb = mix(c.rgb, vec3(.2, .11, .08), lash * lid * .75);
      gl_FragColor = c;
    }`;

  // Closed uniform cubic B-spline: position, speed and acceleration all match across the loop point
  const spline = (keys, t) => {
    const n = keys.length, x = (t - Math.floor(t)) * n, i = Math.floor(x), f = x - i;
    const k = j => keys[(i + j + n) % n];
    return ((1 - f) ** 3 * k(-1) + (3 * f ** 3 - 6 * f * f + 4) * k(0)
      + (-3 * f ** 3 + 3 * f * f + 3 * f + 1) * k(1) + f ** 3 * k(2)) / 6;
  };
  const wave = (t, cycles, offset = 0) => Math.sin(2 * Math.PI * (cycles * t + offset));
  const blink = (t, at) => Math.max(0, 1 - Math.abs(t - at) / 0.02) ** 0.6;

  let gl, canvas, at, ready = false, frame = 0, visible = true;

  function build() {
    canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) return false;

    const program = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    gl.useProgram(program);
    at = {};
    for (const n of ['head', 'hair', 'hand', 'pen', 'brow', 'lid']) at[n] = gl.getUniformLocation(program, n);

    const cols = Math.ceil(W / CELL), rows = Math.ceil(H / CELL), points = [], tris = [];
    for (let y = 0; y <= rows; y++) for (let x = 0; x <= cols; x++) points.push(Math.min(x * CELL, W), Math.min(y * CELL, H));
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const a = y * (cols + 1) + x, b = a + cols + 1;
      tris.push(a, a + 1, b, b, a + 1, b + 1);
    }
    build.count = tris.length;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(tris), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);

    // Draw the art onto a 2x canvas first: smoother sub-pixel movement than sampling the small original
    const art = document.createElement('canvas');
    art.width = W * 2; art.height = H * 2;
    const ctx = art.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, art.width, art.height);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);

    canvas.addEventListener('webglcontextlost', stop);
    return true;
  }

  function resize() {
    const k = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(img.clientWidth * k), h = Math.round(img.clientHeight * k);
    if (!w || (canvas.width === w && canvas.height === h)) return;
    canvas.width = w; canvas.height = h;
    gl.viewport(0, 0, w, h);
  }

  function draw(now) {
    frame = requestAnimationFrame(draw);
    if (!visible) return;
    resize();
    const t = (now % LOOP) / LOOP, rad = Math.PI / 180;
    const lift = spline(LIFT, t);
    const busy = 1 - 0.85 * Math.min(1, Math.max(0, lift / 8)); // the pen rests while he looks up
    gl.uniform1f(at.head, lift * rad);
    gl.uniform1f(at.hair, spline(LIFT, t - LAG) * rad);
    gl.uniform1f(at.hand, busy * (2.4 * wave(t, 3) + 0.8 * wave(t, 13, 0.2)));
    gl.uniform1f(at.pen, busy * 1.8 * wave(t, 13) * rad);
    gl.uniform1f(at.brow, Math.max(0, lift) * 0.14);
    gl.uniform1f(at.lid, Math.max(blink(t, 0.47), blink(t, 0.86)));
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, build.count, gl.UNSIGNED_SHORT, 0);
    if (!ready) { ready = true; img.after(canvas); img.parentNode.classList.add('is-live'); }
  }

  function stop(event) {
    if (event && event.type === 'webglcontextlost') gl = null;
    cancelAnimationFrame(frame);
    ready = false;
    if (canvas) canvas.remove();
    img.parentNode.classList.remove('is-live');
  }

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  async function start() {
    if (still.matches) return stop();
    try {
      await img.decode();
      if (gl || build()) frame = requestAnimationFrame(draw);
    } catch { stop(); } // e.g. opened straight from disk: keep the still image
  }
  new IntersectionObserver(seen => { visible = seen[seen.length - 1].isIntersecting; }).observe(img);
  still.addEventListener('change', start);
  start();
})();
