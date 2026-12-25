const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Game clips play only while they are on screen. */
{
  const watch = new IntersectionObserver(entries => {
    for (const e of entries) e.isIntersecting ? e.target.play().catch(() => {}) : e.target.pause();
  }, { threshold: 0.4 });
  for (const v of document.querySelectorAll('video')) {
    if (still) v.controls = true; else watch.observe(v);
  }
}

/* Taste matching: centre each person's ratings, SVD, keep 2 directions, compare angles. */
{
  const films = ['Parasite', 'Moonlight', 'In the Mood for Love', 'Interstellar', 'Mad Max: Fury Road', 'John Wick'];
  const people = {
    Deniz: [5, 5, 4, 3, 2, 1],
    Ece: [4, 4, 5, 5, 2, 2],
    Baran: [2, 1, 2, 3, 5, 5],
    Cem: [3, 1, 1, 5, 5, 4],
    Selin: [5, 2, 3, 1, 4, 3],
  };
  // The demo walks through these until the visitor takes over.
  const tour = [[4, 4, 4, 5, 2, 3], [2, 1, 2, 4, 5, 5], [5, 2, 4, 1, 4, 2], [5, 5, 4, 3, 1, 2]];

  const centre = r => { const m = r.reduce((a, b) => a + b) / r.length; return r.map(x => x - m); };
  const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  const names = Object.keys(people);
  const A = names.map(n => centre(people[n]));

  // Top right-singular vectors of A: power iteration on AᵀA, each kept orthogonal to those before.
  const dirs = [];
  for (let k = 0; k < 2; k++) {
    let v = films.map((_, i) => Math.sin(i + 1 + k));
    for (let n = 0; n < 300; n++) {
      const Av = A.map(r => dot(r, v));
      v = films.map((_, j) => A.reduce((s, r, i) => s + r[j] * Av[i], 0));
      for (const d of dirs) { const p = dot(v, d); v = v.map((x, i) => x - p * d[i]); }
      const len = Math.hypot(...v);
      v = v.map(x => x / len);
    }
    dirs.push(v);
  }
  const taste = centred => dirs.map(d => dot(centred, d));
  const vectors = names.map((_, i) => taste(A[i]));

  const $ = id => document.getElementById(id);
  const svg = $('plane'), box = $('films'), play = $('play');
  let mine = [...tour[0]], at = taste(centre(mine)), timer = 0, frame = 0, step = 0;

  box.innerHTML = films.map((f, i) => `<div class="film"><span>${f}</span><span class="stars">` +
    [1, 2, 3, 4, 5].map(s => `<button type="button" data-f="${i}" data-s="${s}" aria-label="${f}: ${s} of 5">★</button>`).join('') +
    '</span></div>').join('');

  const R = 112, polar = (a, r) => [Math.cos(a) * r, -Math.sin(a) * r];
  const arrow = (a, r, colour, width) => {
    const [x, y] = polar(a, r), [p, q] = polar(a + 2.75, 11), [u, w] = polar(a - 2.75, 11);
    return `<path d="M0 0L${x} ${y}M${x + p} ${y + q}L${x} ${y}L${x + u} ${y + w}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  };
  const label = (a, text, cls = '') => {
    const [x, y] = polar(a, R + 16), c = Math.cos(a);
    return `<text class="${cls}" x="${x}" y="${y + 4}" text-anchor="${c > .35 ? 'start' : c < -.35 ? 'end' : 'middle'}">${text}</text>`;
  };

  function draw() {
    const flat = Math.hypot(...at) < 0.05;
    const angle = Math.atan2(at[1], at[0]);
    const all = vectors.map((v, i) => {
      const a = Math.atan2(v[1], v[0]);
      let gap = a - angle;
      gap = Math.atan2(Math.sin(gap), Math.cos(gap));
      return { name: names[i], a, gap };
    });
    const twin = all.reduce((x, y) => Math.abs(y.gap) < Math.abs(x.gap) ? y : x);
    let s = `<circle r="${R}" fill="#fff" stroke="#d9cbc2"/>`;
    if (!flat) {
      const [x1, y1] = polar(angle, 58), [x2, y2] = polar(twin.a, 58);
      s += `<path d="M0 0L${x1} ${y1}A58 58 0 0 ${twin.gap > 0 ? 0 : 1} ${x2} ${y2}Z" fill="#c8202f" fill-opacity=".2"/>`;
    }
    for (const p of all) {
      const hit = !flat && p === twin;
      s += arrow(p.a, R - 8, hit ? '#1c1412' : '#bba79c', hit ? 4 : 2.5) + label(p.a, p.name);
    }
    if (!flat) {
      s += arrow(angle, R - 24, '#c8202f', 6);
      const [x, y] = polar(angle, R - 42), side = twin.gap > 0 ? 1 : -1;
      s += `<text class="t" x="${x + Math.sin(angle) * 14 * side}" y="${y + Math.cos(angle) * 14 * side + 4}" text-anchor="middle">You</text>`;
    }
    svg.innerHTML = s;
    const match = Math.round(Math.cos(twin.gap) * 100);
    $('result').innerHTML = flat ? '<b>No taste yet</b>Give the films different ratings.'
      : match < 10 ? '<b>No twin</b>Nobody here points your way.'
      : `<b>${match}% match</b>${Math.round(Math.abs(twin.gap) * 180 / Math.PI)}° between you and ${twin.name}`;
  }

  function set(next) {
    mine = [...next];
    for (const b of box.querySelectorAll('button')) {
      b.classList.toggle('on', +b.dataset.s <= mine[b.dataset.f]);
      b.setAttribute('aria-pressed', +b.dataset.s === mine[b.dataset.f]);
    }
    const from = at, to = taste(centre(mine)), t0 = performance.now();
    cancelAnimationFrame(frame);
    const tick = now => {
      const t = still ? 1 : Math.min(1, Math.max(0, (now - t0) / 700)), e = 1 - (1 - t) ** 3;
      at = from.map((x, i) => x + (to[i] - x) * e);
      draw();
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    tick(t0);
  }

  // One film at a time, so each star visibly turns the arrow.
  function advance() {
    const goal = tour[step % tour.length], i = mine.findIndex((x, j) => x !== goal[j]);
    if (i < 0) { step++; return; }
    const next = [...mine];
    next[i] = goal[i];
    set(next);
  }
  let wanted = !still, seen = false;
  const sync = () => {
    clearInterval(timer);
    if (wanted && seen) timer = setInterval(advance, 1100);
    play.textContent = wanted ? 'Pause' : 'Play';
  };
  const takeOver = next => { wanted = false; sync(); set(next); };

  box.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) takeOver(mine.map((x, i) => i === +b.dataset.f ? +b.dataset.s : x));
  });
  $('flip').addEventListener('click', () => takeOver(mine.map(x => 6 - x)));
  play.addEventListener('click', () => { wanted = !wanted; sync(); });
  const near = new IntersectionObserver(es => { seen = es[0].isIntersecting; sync(); });
  near.observe($('taste'));
  set(mine);
}
