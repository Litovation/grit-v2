/* GRIT homepage, Japan theme. Plain script, no build step.
   Edit the GRIT object to update live numbers and to add ticket holders or student voices.
   Sections for holders and voices stay hidden until they have at least one entry. */
const GRIT = {
  // Seats already taken out of 150. 28 is the figure on the current site: connect this to the finale tickets feed before launch.
  seatsClaimed: 28,
  // When the Season 1 leaderboard freezes (IST).
  freezeAt: '2027-02-28T23:59:00+05:30',
  // Students already holding a ticket to Japan, e.g.
  // { name: 'Priya Sharma', campus: 'NIAT - Chevella', ticket: 'DIRECT TICKET · ICPC REGIONALS', photo: 'assets/holders/priya.jpg' }
  holders: [],
  // Season 1 student stories, e.g.
  // { text: 'Five or six lines in the student\'s words.', name: 'Priya Sharma', campus: 'NIAT - Chevella', badge: 'AI Product Mastery badge' }
  voices: []
};

(() => {
  const $ = (q, el = document) => el.querySelector(q);
  const $$ = (q, el = document) => [...el.querySelectorAll(q)];
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

  /* nav on small screens */
  const hdr = $('#hdr'), tog = $('.navtoggle');
  tog.addEventListener('click', () => { const o = hdr.classList.toggle('open'); tog.setAttribute('aria-expanded', o); });
  $$('#navlinks a').forEach(a => a.addEventListener('click', () => { hdr.classList.remove('open'); tog.setAttribute('aria-expanded', 'false'); }));

  /* countdown to the freeze */
  const freeze = new Date(GRIT.freezeAt).getTime();
  const cd = Object.fromEntries($$('[data-cd]').map(n => [n.dataset.cd, n]));
  const pad = n => String(n).padStart(2, '0');
  const tick = () => {
    const d = Math.max(0, freeze - Date.now());
    cd.d.textContent = pad(Math.floor(d / 864e5));
    cd.h.textContent = pad(Math.floor(d / 36e5) % 24);
    cd.m.textContent = pad(Math.floor(d / 6e4) % 60);
    cd.s.textContent = pad(Math.floor(d / 1e3) % 60);
  };
  tick(); setInterval(tick, 1000);

  /* seats */
  const claimed = Math.max(0, Math.min(150, Math.round(Number(GRIT.seatsClaimed)) || 0));
  $('[data-claimed]').textContent = claimed;
  $('[data-open]').textContent = 150 - claimed;
  $('#plane').setAttribute('aria-label', `Cabin map: ${claimed} of 150 seats claimed, ${150 - claimed} open`);
  const NS = 'http://www.w3.org/2000/svg', win = $('#windows');
  for (const cy of [113, 247]) for (let cx = 250; cx <= 796; cx += 26) {
    const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', cx); c.setAttribute('cy', cy); c.setAttribute('r', 2.5); win.appendChild(c);
  }
  // 25 rows of 6 seats; seats fill from the front, row by row.
  $$('.blk').forEach(blk => {
    const r0 = Number(blk.dataset.block);
    for (let c = 0; c < 25; c++) for (let r = r0; r < r0 + 3; r++) {
      const s = el('span'); if (c * 6 + r < claimed) s.className = 'on'; blk.appendChild(s);
    }
  });

  /* fit the 1000×360 cabin map to its box: full size, scaled down, or upright (nose up) on phones */
  const fit = $('#planefit'), plane = $('#plane');
  const fitPlane = () => {
    const cw = fit.clientWidth;
    if (cw >= 1000) { plane.style.transform = `translateX(${(cw - 1000) / 2}px)`; fit.style.height = '360px'; }
    else if (cw >= 640) { const k = cw / 1000; plane.style.transform = `scale(${k})`; fit.style.height = 360 * k + 'px'; }
    else { const k = Math.min(1, cw / 360); plane.style.transform = `translate(${(cw - 360 * k) / 2}px, ${1000 * k}px) rotate(-90deg) scale(${k})`; fit.style.height = 1000 * k + 'px'; }
  };
  fitPlane(); addEventListener('resize', fitPlane);

  /* ticket holders */
  const tones = ['#FDE8EC', '#E6ECF5', '#F6EBCB', '#FDE8EC'];
  if (GRIT.holders.length) {
    const grid = $('#holders');
    GRIT.holders.forEach((h, i) => {
      const card = el('div', 'holder'), ph = el('div', 'ph');
      ph.style.background = tones[i % 4];
      if (h.photo) { const img = el('img'); img.src = h.photo; img.alt = h.name; img.loading = 'lazy'; ph.appendChild(img); }
      card.append(ph, el('span', 'nm', `${h.name}, ${h.campus}`), el('span', 'm', h.ticket));
      grid.appendChild(card);
    });
    $('#tickets').hidden = false;
  }

  /* voices */
  if (GRIT.voices.length) {
    const av = [['#BC002D', '#FFFFFF'], ['#1F3A5F', '#FFFFFF'], ['#D4A72C', '#1C1917'], ['#F7C6D0', '#1C1917']];
    const card = (v, i, alt) => {
      const c = el('figure', 'quote' + (alt ? ' alt' : ''));
      c.style.margin = '0';
      const who = el('figcaption', 'who'), a = el('span', 'av m', v.name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase());
      a.style.background = av[i % 4][0]; a.style.color = av[i % 4][1];
      const t = el('span'); t.append(el('b', null, v.name), el('span', 'm', `${v.campus} · ${v.badge}`));
      who.append(a, t);
      c.append(el('span', 'q jp', '“'), el('blockquote', 'txt', v.text), who);
      c.querySelector('blockquote').style.margin = '0';
      return c;
    };
    const half = Math.ceil(GRIT.voices.length / 2);
    const rows = [GRIT.voices.slice(0, half), GRIT.voices.slice(half)];
    rows.forEach((list, r) => {
      const track = $('#voices-' + (r + 1));
      if (!list.length) { track.remove(); return; }
      // Repeat the cards so the loop is wider than any screen, then double it for a seamless scroll.
      let loop = list; while (loop.length < 6) loop = loop.concat(list);
      loop.concat(loop).forEach((v, i) => { const c = card(v, i + r, r === 1); if (i >= loop.length) c.setAttribute('aria-hidden', 'true'); track.appendChild(c); });
    });
    $('#voices').hidden = false;
    $$('[data-voices-link]').forEach(a => { a.hidden = false; });
  }

  /* boarding pass */
  const form = $('#passform');
  const out = Object.fromEntries($$('[data-pass]').map(n => [n.dataset.pass, n]));
  const val = () => ({
    name: form.name.value.trim(),
    campus: form.campus.value.trim(),
    track: form.track.value
  });
  const paint = () => {
    const v = val();
    out.name.textContent = (v.name || 'Your name').toUpperCase();
    out.campus.textContent = v.campus || 'Your campus';
    out.track.textContent = v.track;
  };
  form.addEventListener('input', paint); form.addEventListener('change', paint); paint();

  $('#li').addEventListener('click', () => {
    const url = location.origin + location.pathname;
    window.open('https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(url), '_blank', 'noopener,width=600,height=640');
  });

  $('#dl').addEventListener('click', async () => {
    const btn = $('#dl'); btn.disabled = true;
    try {
      await Promise.all([
        '700 40px "Familjen Grotesk"', '700 20px "JetBrains Mono"', '500 20px "JetBrains Mono"',
        '700 20px "DM Sans"', '700 40px "Noto Serif JP"'
      ].map(f => document.fonts.load(f, f.includes('Noto') ? '夢を叶えよう搭乗券日本' : 'A')));
      const blob = await drawPass(val());
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'grit-japan-boarding-pass.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } finally { btn.disabled = false; }
  });

  /* 1080×1350 portrait image for an Instagram post */
  function drawPass(v) {
    const W = 1080, H = 1350, cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    const C = { red: '#BC002D', navy: '#1F3A5F', ink: '#1C1917', cream: '#FBF6EE', pink: '#FDE8EC', sakura: '#F7C6D0', pale: '#C9D4E3', muted: '#5A524B' };
    const font = (w, s, f) => { g.font = `${w} ${s}px ${f}`; };
    const fit = (text, w, size, min, fam, weight) => { let s = size; font(weight, s, fam); while (g.measureText(text).width > w && s > min) { s -= 2; font(weight, s, fam); } return s; };
    const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

    g.fillStyle = C.navy; g.fillRect(0, 0, W, H);
    // sun and Fuji at the foot of the image
    g.fillStyle = C.red; g.beginPath(); g.arc(780, 1120, 150, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2C4A73'; g.beginPath(); g.moveTo(430, 1350); g.lineTo(700, 1060); g.quadraticCurveTo(780, 1020, 860, 1060); g.lineTo(1130, 1350); g.closePath(); g.fill();
    g.fillStyle = C.cream; g.beginPath(); g.moveTo(700, 1060); g.quadraticCurveTo(780, 1020, 860, 1060); g.lineTo(915, 1118); g.lineTo(882, 1108); g.lineTo(856, 1132); g.lineTo(824, 1112); g.lineTo(792, 1140); g.lineTo(764, 1112); g.lineTo(734, 1134); g.lineTo(706, 1110); g.lineTo(655, 1118); g.closePath(); g.fill();

    g.textBaseline = 'alphabetic';
    font(700, 44, '"Noto Serif JP"'); g.fillStyle = C.sakura; g.fillText('夢を叶えよう', 90, 190);
    font(700, 120, '"Familjen Grotesk"'); g.fillStyle = '#FFFFFF'; g.fillText('Manifest it.', 84, 320);
    font(500, 26, '"JetBrains Mono"'); g.fillStyle = C.pale; g.fillText('GRIT SEASON 1 · FINALE: JAPAN, JUNE 2027', 90, 380);

    // the pass
    g.save(); g.translate(W / 2, 700); g.rotate(-2 * Math.PI / 180);
    const pw = 920, ph = 440, x0 = -pw / 2, y0 = -ph / 2, stub = 230;
    g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 40; g.shadowOffsetY = 16;
    rr(x0, y0, pw, ph, 30); g.fillStyle = C.cream; g.fill();
    g.shadowColor = 'transparent';
    g.save(); rr(x0, y0, pw, ph, 30); g.clip(); g.fillStyle = C.pink; g.fillRect(x0 + pw - stub, y0, stub, ph); g.restore();
    g.setLineDash([12, 10]); g.lineWidth = 3; g.strokeStyle = C.ink; g.beginPath(); g.moveTo(x0 + pw - stub, y0); g.lineTo(x0 + pw - stub, y0 + ph); g.stroke(); g.setLineDash([]);

    const L = x0 + 40, mainW = pw - stub - 80;
    font(700, 38, '"Familjen Grotesk"'); g.fillStyle = C.ink; g.fillText('GRIT', L, y0 + 72);
    const tag = 'BOARDING PASS · '; font(700, 18, '"JetBrains Mono"');
    const tw = g.measureText(tag).width; font(700, 18, '"Noto Serif JP"'); const kw = g.measureText('搭乗券').width;
    const tx = L + mainW - tw - kw - 28;
    rr(tx, y0 + 42, tw + kw + 28, 40, 8); g.fillStyle = C.red; g.fill();
    g.fillStyle = '#FFFFFF'; font(700, 18, '"JetBrains Mono"'); g.fillText(tag, tx + 14, y0 + 69);
    font(700, 18, '"Noto Serif JP"'); g.fillText('搭乗券', tx + 14 + tw, y0 + 69);

    const label = (t, x, y) => { font(500, 16, '"JetBrains Mono"'); g.fillStyle = C.muted; g.fillText(t, x, y); };
    label('PASSENGER', L, y0 + 132);
    const nm = (v.name || 'Your name').toUpperCase();
    fit(nm, mainW, 50, 26, '"Familjen Grotesk"', 700); g.fillStyle = C.ink; g.fillText(nm, L, y0 + 186);

    const col2 = L + mainW / 2 + 10, half = mainW / 2 - 20;
    label('FROM', L, y0 + 250); label('TO', col2, y0 + 250);
    const cp = v.campus || 'Your campus';
    fit(cp, half, 26, 16, '"DM Sans"', 700); g.fillStyle = C.ink; g.fillText(cp, L, y0 + 284);
    font(700, 26, '"DM Sans"'); g.fillStyle = C.red; g.fillText('JAPAN ', col2, y0 + 284);
    const jw = g.measureText('JAPAN ').width; font(700, 26, '"Noto Serif JP"'); g.fillText('日本', col2 + jw, y0 + 284);
    label('TRACK', L, y0 + 344); label('DEPARTS', col2, y0 + 344);
    fit(v.track, half, 26, 16, '"DM Sans"', 700); g.fillStyle = C.ink; g.fillText(v.track, L, y0 + 378);
    font(700, 26, '"DM Sans"'); g.fillText('JUN 2027', col2, y0 + 378);

    const S = x0 + pw - stub + 32;
    g.fillStyle = C.red; g.beginPath(); g.arc(S + 40, y0 + 86, 40, 0, Math.PI * 2); g.fill();
    font(500, 16, '"JetBrains Mono"'); g.fillStyle = C.ink; g.fillText('FLIGHT', S, y0 + 222);
    font(700, 36, '"Familjen Grotesk"'); g.fillText('GRIT S1', S, y0 + 262);
    font(500, 16, '"JetBrains Mono"'); g.fillText('SEAT', S, y0 + 334);
    font(700, 34, '"Familjen Grotesk"'); g.fillText('EARNED', S, y0 + 372);
    g.restore();

    font(700, 26, '"JetBrains Mono"'); g.fillStyle = '#FFFFFF'; g.fillText('grit.niatindia.com', 90, 1250);
    return new Promise(res => cv.toBlob(res, 'image/png'));
  }
})();
