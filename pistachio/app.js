// Pistachio, the album. One <audio> element does all the playing (iPads only allow sound that began with a tap, and one
// element keeps that permission from song to song and on the lock screen). The video is silent and simply follows it.
(() => {
  const $ = (id) => document.getElementById(id);
  const { tracks: T, fps: FPS } = window.ALBUM;
  const body = document.body, audio = $('audio'), video = $('video'), pip = $('pip'), bubble = $('bubble');
  const calmMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem('pistachio.' + k)); return v ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('pistachio.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
  };
  let cur = -1, talk = true, caught = store.get('caught', 0), want = false, seekTo = null, tries = 0, quip = 0;

  // ---------- song list
  T.forEach((t, i) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button';
    const m = Math.max(1, Math.round((t.end - t.song) / 60));
    b.innerHTML = `<img src="art/${t.id}.jpg?v=2" alt="" loading="lazy" width="84" height="84"><span><b></b><span></span></span>`;
    b.querySelector('b').textContent = t.title;
    b.querySelector('span span').textContent = `About ${m} minute${m > 1 ? 's' : ''}`;
    b.onclick = () => { load(i); scrollTo({ top: 0, behavior: calmMotion.matches ? 'auto' : 'smooth' }); };
    li.append(b); $('list').append(li);
  });

  // ---------- playing
  const songEnd = (t) => (talk ? t.dur : t.end + 0.8);
  let rt = 0;                                       // a waiting retry must never land on the next song
  function load(i, opt = {}) {
    clearTimeout(rt); drop(); showBar(0);
    const t = T[i];
    cur = i; tries = opt.retry ? tries : 0; want = true;
    seekTo = opt.at ?? (opt.welcome && talk ? 0 : talk ? t.start : t.song);
    if (body.classList.contains('home')) settle();
    body.classList.remove('home', 'rolling', 'done');
    $('count').textContent = `Song ${i + 1} of ${T.length}`;
    $('title').textContent = t.title; $('blurb').textContent = t.blurb;
    $('art').src = `art/${t.id}.jpg?v=2`;
    $('songsh').textContent = 'All the songs';
    [...$('list').querySelectorAll('button')].forEach((b, k) => {
      b.classList.toggle('on', k === i); if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
    const box = $('songs'), row = $('list').children[i];          // iPad on its side: keep the current song in view
    if (box.scrollHeight > box.clientHeight + 4) box.scrollTop += row.getBoundingClientRect().top - box.getBoundingClientRect().top - 90;
    video.pause(); video.removeAttribute('src'); video.load(); video.dataset.id = '';
    if (opt.adopt) seekTo = null;                   // already playing, from a tap made before this code arrived
    else audio.src = `audio/${t.id}.mp3?v=2${opt.fresh ? '&r=' + opt.fresh : ''}`;   // no #t= here: Safari's engine froze on it about one time in three. loadedmetadata moves to the spot
    go();
    media(t); hideBubble();
  }
  // People tap Play again when nothing happens at once. Ignore those until the sound runs (4 s at most) and the tapping has stopped.
  let calm = 0, lastTap = 0;
  for (const n of ['pointerdown', 'click']) document.addEventListener(n, () => { lastTap = Date.now(); }, true);
  function settle() {
    const t0 = Date.now(); body.classList.add('fresh'); clearInterval(calm);
    calm = setInterval(() => { const ms = Date.now() - t0; if (Date.now() - lastTap > 1000 && (ms > 4000 || (ms > 1200 && !audio.paused && audio.readyState > 2))) { clearInterval(calm); body.classList.remove('fresh'); } }, 100);
  }
  function go() {
    want = true;
    const p = audio.play();
    if (p) p.catch((e) => { if (e.name === 'NotAllowedError') { want = false; state(); } });
    state();
  }
  const resume = () => (audio.error ? load(cur, { at: audio.currentTime || seekTo || 0 }) : go());
  let aim = 0;                                      // if a browser ignored the move, do it once the music runs
  audio.addEventListener('loadedmetadata', () => {
    if (seekTo > 0 && Math.abs(audio.currentTime - seekTo) > 0.3) audio.currentTime = seekTo;
    aim = seekTo; seekTo = null;
  });
  audio.addEventListener('seeked', () => follow(true));
  audio.addEventListener('playing', () => { if (seekTo === null && aim) { if (audio.currentTime < aim - 0.5) audio.currentTime = aim; aim = 0; } tries = 0; waiting(false); state(); keepAwake(true); });
  audio.addEventListener('play', () => { if (cur >= 0) want = true; state(); });
  audio.addEventListener('pause', () => {
    if (audio.paused && !audio.ended && !audio.error) { want = false; waiting(false); }   // headphones out, a phone call: stay quiet until Play
    state(); video.pause(); if (!audio.ended) keepAwake(false); save();
  });
  audio.addEventListener('waiting', () => waiting(true));
  audio.addEventListener('stalled', () => { if (audio.readyState < 3 && want) waiting(true); });
  audio.addEventListener('ended', after);
  audio.addEventListener('error', () => {
    if (cur < 0 || !audio.getAttribute('src')) return;
    const at = audio.currentTime || seekTo || 0;
    if (want && tries < 20) { tries++; waiting(true); clearTimeout(rt); rt = setTimeout(() => want && load(cur, { at, retry: true }), Math.min(5000, 900 * tries)); return; }
    want = false; waiting(false); state(); say('The internet wandered off. Press Play to try again.', 9000);
  });
  // The music can freeze without any error (seen after a jump): not moving and not downloading. Reload it at the same spot.
  let last = -1, got = 0, still = 0, heals = 0, moved = 0;
  setInterval(() => {
    const now = audio.currentTime, b = audio.buffered, have = b.length ? b.end(b.length - 1) : 0;
    if (cur < 0 || !want || audio.paused || audio.ended || audio.error) { last = now; got = have; still = moved = 0; return; }
    if (now !== last) { if (still > 1) waiting(false); last = now; got = have; still = 0; if (++moved > 3) heals = 0; return; }
    moved = 0;
    if (have !== got) { got = have; still = 0; return; }       // slow internet, but coming: leave it alone
    if (++still === 2) waiting(true);
    if (still < 8 + heals) return;
    still = 0;
    if (++heals > 8) { heals = 0; want = false; audio.pause(); waiting(false); state(); say('The internet wandered off. Press Play to try again.', 9000); return; }
    load(cur, { at: seekTo ?? now, retry: true, fresh: heals });
  }, 1000);
  // Tap or drag the bar to move around in the song. It only jumps when the finger lifts, so scrolling past it is harmless.
  const bar = $('bar'); let drag = null;
  const showBar = (x) => { bar.style.setProperty('--x', x.toFixed(4)); bar.setAttribute('aria-valuenow', Math.round(x * 100)); };
  const spotAt = (x) => { const t = T[cur]; return Math.max(t.song, Math.min(t.end - 2, t.song + x * (t.end - t.song))); };
  function jump(at) {
    aim = 0; hideBubble(); heals = 0; still = 0;
    if (audio.error) return load(cur, { at });
    if (seekTo !== null) seekTo = at; else audio.currentTime = at;
    save();
  }
  const move = (e) => {
    const r = bar.getBoundingClientRect(); drag = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); showBar(drag);
    const s = Math.floor(spotAt(drag) - T[cur].song); $('left').textContent = `Go to ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  const drop = () => { drag = null; bar.classList.remove('drag'); };
  const land = () => { if (drag === null || cur < 0) return drop(); const at = spotAt(drag); drop(); jump(at); };
  // Fingers: touch events, because Safari sends pointercancel in the middle of a plain tap.
  let from = null;
  bar.addEventListener('touchstart', (e) => { const f = e.touches[0]; from = null; if (cur < 0 || e.touches.length > 1) return drop(); from = { x: f.clientX, y: f.clientY, go: false }; bar.classList.add('drag'); move(f); }, { passive: true });
  bar.addEventListener('touchmove', (e) => {
    if (!from) return; const f = e.touches[0], dx = Math.abs(f.clientX - from.x), dy = Math.abs(f.clientY - from.y);
    if (!from.go && dy > 10 && dy > dx) { from = null; return drop(); }      // they are scrolling the page
    if (dx > 6) from.go = true;
    if (from.go) { e.preventDefault(); move(f); }
  }, { passive: false });
  bar.addEventListener('touchend', (e) => { if (!from) return; from = null; e.preventDefault(); land(); });
  bar.addEventListener('touchcancel', () => { from = null; drop(); });
  // Mouse and pencil
  const finger = (e) => e.pointerType === 'touch';
  bar.addEventListener('pointerdown', (e) => { if (finger(e) || cur < 0 || e.button) return; try { bar.setPointerCapture(e.pointerId); } catch { /* fine without */ } bar.classList.add('drag'); move(e); });
  bar.addEventListener('pointermove', (e) => { if (!finger(e) && drag !== null) move(e); });
  bar.addEventListener('pointerup', (e) => { if (finger(e)) return; if (drag !== null) move(e); land(); });
  bar.addEventListener('pointercancel', (e) => { if (!finger(e)) drop(); });
  bar.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 10, ArrowUp: 10, ArrowLeft: -10, ArrowDown: -10 }[e.key]; if (!d || cur < 0) return;
    e.preventDefault(); jump(Math.max(T[cur].song, Math.min(T[cur].end - 2, audio.currentTime + d)));
  });
  audio.addEventListener('timeupdate', () => {
    if (cur < 0 || seekTo !== null) return;
    const t = T[cur], now = audio.currentTime;
    if (!talk && now >= t.end + 0.8) { audio.pause(); return after(); }
    const L = t.end - t.song, x = Math.min(1, Math.max(0, (now - t.song) / L));
    if (drag !== null) return follow(false);
    showBar(x);
    const s = t.end - now;
    $('left').textContent = now < t.song ? (cur ? 'Pistachio is talking' : "Pistachio is talking. Can't hear it? Press the volume button on the edge.") : s > 90 ? `About ${Math.round(s / 60)} minutes left` : s > 45 ? 'About a minute left' : s > 0 ? 'Almost done, then the next one starts' : '';
    if (cur === T.length - 1 && s <= 45) $('left').textContent = s > 0 ? 'Almost done' : '';
    follow(false);
  });
  function after() {
    if (cur < T.length - 1) return load(cur + 1);
    want = false; store.set('spot', null); keepAwake(false); smaller();
    body.classList.add('done', 'home'); body.classList.remove('rolling');
    $('sub').textContent = "That's the whole album. Want to hear it again?";
    label('Play it again'); $('over').hidden = true; cur = -1; party(); scrollTo(0, 0);
  }
  function state() {
    const p = !want || (audio.paused && !audio.ended && seekTo === null);
    body.classList.toggle('paused', p);
    $('play').lastElementChild.textContent = p ? 'Play' : 'Pause';
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = p ? 'paused' : 'playing';
  }
  let wt; function waiting(on) { clearTimeout(wt); if (!on) $('wait').hidden = true; else wt = setTimeout(() => { if (want) $('wait').hidden = false; }, 700); }

  // The picture follows the music: it starts with the song, not with the talking, and catches up after a pause or a nap.
  let hop = 0;
  function follow(force) {
    if (cur < 0 || document.hidden) return;
    const t = T[cur], at = audio.currentTime - t.song;
    if (at < -4 || seekTo !== null) return;
    if (video.dataset.id !== t.id) {
      video.dataset.id = t.id; hop = 0; video.muted = true; video.preload = 'auto'; video.src = `video/${t.id}.mp4?v=3`; video.load(); return;
    }
    const inSong = at >= 0 && audio.currentTime < t.end;
    if (inSong && video.readyState >= 1) {
      if (Math.abs(video.currentTime - at) > (force ? 0.3 : 0.8) && at < video.duration - 0.8 && !video.seeking && (force || Date.now() - hop > 5000)) { hop = Date.now(); video.currentTime = at + (audio.paused ? 0 : 0.3); }   // slow wifi: one hop every 5 s, not a stutter
      if (video.paused && !audio.paused && !video.ended) video.play().catch(() => {});   // Low Power Mode may refuse: the artwork stays up
    }
    body.classList.toggle('rolling', inSong && video.readyState >= 2 && video.currentTime > 0);
    if (!inSong && !video.paused) video.pause();
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { heals = 0; still = 7; follow(true); if (!audio.paused) keepAwake(true); } save(); });

  // ---------- buttons
  $('start').onclick = () => {
    const s = store.get('spot', null);
    if ($('start').dataset.keep && s && T[s.i]) load(s.i, { at: s.t }); else load(0, { welcome: true });
  };
  $('over').onclick = () => load(0, { welcome: true });
  $('play').onclick = () => { if (want && !audio.paused) { want = false; audio.pause(); state(); } else resume(); };
  const prev = () => { if (cur < 0) return; const t = T[cur], into = audio.currentTime - (talk ? t.start : t.song); load(into > 12 || cur === 0 ? cur : cur - 1); };
  const next = () => (cur < 0 ? null : cur < T.length - 1 ? load(cur + 1) : (audio.pause(), after()));
  $('back').onclick = prev; $('next').onclick = next;
  $('chat').onclick = () => {
    talk = !talk; chatLabel();      // for this visit only: one stray tap must not silence him forever
    const t = T[cur]; if (!talk && t && audio.currentTime < t.song) audio.currentTime = t.song;
    if (!talk) hideBubble();
  };
  const chatLabel = () => { $('chat').textContent = talk ? 'Stop the talking' : 'Let Pistachio talk'; };
  $('big').onclick = async () => {
    body.classList.add('big'); wake(); $('small').focus({ preventScroll: true });
    const root = document.documentElement, turn = screen.orientation;
    if (/Android/.test(navigator.userAgent) && root.requestFullscreen && turn && turn.lock) {      // Android can hide its bars and turn the picture by itself
      try { await root.requestFullscreen(); await turn.lock('landscape'); return; } catch { /* the big picture still works without */ }
    }
    if (innerHeight > innerWidth && body.classList.contains('big')) say('Turn it sideways for a bigger picture.', 6000);
  };
  function smaller() { body.classList.remove('big', 'calm'); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) smaller(); });      // Android's Back button
  $('small').onclick = () => { smaller(); $('big').focus({ preventScroll: true }); };
  let ct; function wake() { body.classList.remove('calm'); clearTimeout(ct); ct = setTimeout(() => body.classList.contains('big') && body.classList.add('calm'), 4500); }
  addEventListener('pointerdown', wake, { passive: true });
  addEventListener('keydown', (e) => { wake(); if (e.key === 'Escape') smaller(); });

  function media(t) {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: 'Pistachio', album: 'Pistachio', artwork: [{ src: new URL(`art/${t.id}.jpg?v=2`, location).href, sizes: '900x900', type: 'image/jpeg' }] });
    const on = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch { /* not supported */ } };
    on('play', () => (cur < 0 ? load(0, { welcome: true }) : resume())); on('pause', () => { want = false; audio.pause(); }); on('previoustrack', prev); on('nexttrack', next);
  }
  let lock = null;
  async function keepAwake(on) {
    try {
      if (on && !lock && 'wakeLock' in navigator) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
      else if (!on && lock) { const l = lock; lock = null; await l.release(); }
    } catch { lock = null; }
  }

  // ---------- pick up where you left off
  function save() { if (cur >= 0 && seekTo === null) store.set('spot', { i: cur, id: T[cur].id, t: Math.floor(audio.currentTime) }); }
  setInterval(() => { if (!audio.paused) save(); }, 5000);
  addEventListener('pagehide', save);
  function label(s) { $('start').lastElementChild.textContent = s; $('start').classList.toggle('long', s.length > 6); delete $('start').dataset.keep; }
  const spot = store.get('spot', null);
  if (spot) {                                       // three songs joined the middle of the album: find the saved song by name, not number
    const old = ['cynphony', 'ternary', 'etude2', 'heavy', 'etude1', 'sienna', 'mockingbird', 'study3', 'flight', 'xlynia'];
    spot.id = spot.id || old[spot.i]; spot.i = T.findIndex((t) => t.id === spot.id); store.set('spot', spot.i < 0 ? null : spot);
  }
  if (spot && T[spot.i] && (spot.i > 0 || spot.t > 60)) {
    label('Keep listening'); $('start').dataset.keep = '1'; $('over').hidden = false;
    $('sub').textContent = `Welcome back. You were on ${T[spot.i].title}.`;
  }
  chatLabel();

  // ---------- Pistachio himself
  let bt, saying = '';
  function say(s, ms = 2600) { bubble.textContent = s; bubble.hidden = false; saying = 'poke'; clearTimeout(bt); bt = setTimeout(hideBubble, ms); }
  function hideBubble() { bubble.hidden = true; saying = ''; }
  const QUIPS = ['Hee hee!', 'That tickles.', 'Boop.', "I'm a nut.", 'Wheee!', 'Careful, I crack.', 'Do it again.', 'You have excellent taste in music.', 'This is my good side.', 'Dance with me!', 'I could do this all day.', 'Ooh, right in the shell.'];
  const MOVES = ['jump', 'wob', 'spin', 'grow'];
  let open = 0, extra = 0, lift = 0;
  pip.onclick = () => {
    const m = MOVES[quip % MOVES.length]; pip.classList.remove(...MOVES); void pip.offsetWidth; pip.classList.add(m);
    if (saying !== 'cue') say(QUIPS[quip % QUIPS.length]);
    quip++; extra = 15; const r = pip.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 3, 7);
  };
  pip.addEventListener('animationend', () => pip.classList.remove(...MOVES));

  const bod = $('bod'), shL = $('shL'), shR = $('shR'), mouth = $('mouth'), aL = $('armL'), aR = $('armR');
  let nextBlink = 2000, sm = 0;
  function frame(ms) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const t = T[cur], now = audio.currentTime, on = t && !audio.paused;
    let lv = 0, cue = null;
    if (on) {
      const x = now * FPS, k = Math.floor(x), a = parseInt(t.env[k] || '0', 36), b = parseInt(t.env[k + 1] || '0', 36);
      lv = (a + (b - a) * (x - k)) / 35;
      cue = talk && t.cues.find((c) => now >= c[0] - 0.1 && now < c[1] + 0.25);
    }
    if (cue) { if (bubble.textContent !== cue[2] || bubble.hidden) { clearTimeout(bt); bubble.textContent = cue[2]; bubble.hidden = false; } saying = 'cue'; } else if (saying === 'cue') hideBubble();
    pip.classList.toggle('talk', !!cue);
    sm += (lv - sm) * 0.35; extra *= 0.93;
    const beat = cue ? sm * 0.4 : sm;
    open += ((on ? 3 + beat * 15 : 4 + Math.sin(ms / 900) * 2) + extra - open) * 0.3;
    lift += ((on ? beat * 13 : 0) - lift) * 0.3;
    const sway = calmMotion.matches ? 0 : on ? Math.sin(ms / 520) * (cue ? 1.5 : 2 + sm * 5) : Math.sin(ms / 1300) * 1.5;
    bod.style.transform = `translateY(${-lift}px) rotate(${sway}deg) scale(${1 + lift * 0.0016},${1 - Math.sin(ms / 700) * 0.008})`;
    shL.style.transform = `rotate(${-open}deg)`; shR.style.transform = `rotate(${open}deg)`;
    aL.style.transform = `translateY(${-beat * 16}px)`; aR.style.transform = `translateY(${-beat * 16}px)`;
    if (cue) mouth.style.transform = `scale(${0.75 + sm * 0.3},${0.18 + Math.min(1, sm * 1.5) * 0.95})`;
    if (ms > nextBlink) { pip.classList.add('blink'); setTimeout(() => pip.classList.remove('blink'), 140); nextBlink = ms + 1800 + Math.random() * 3600; }
  }
  requestAnimationFrame(frame);

  // ---------- catch the nuts (a toy: nothing here can stop or break the music)
  const nut = '<svg viewBox="0 0 80 100"><use href="#nut"/></svg>';
  function burst(x, y, n) {
    if (calmMotion.matches) return;
    for (let i = 0; i < n; i++) {
      const p = document.createElement('div'), a = (i / n) * 6.283 + Math.random(), d = 70 + Math.random() * 110;
      p.className = 'p'; p.innerHTML = nut; p.style.cssText = `position:fixed;z-index:40;left:${x}px;top:${y}px;--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d - 40}px;--r:${Math.random() * 540 - 270}deg`;
      p.setAttribute('aria-hidden', 'true'); body.append(p); setTimeout(() => p.remove(), 950);
    }
  }
  function count(quiet) {
    $('caught').hidden = !caught; $('caught').textContent = `Pistachios caught: ${caught}`;
    if (!quiet && saying !== 'cue') say(caught === 1 ? 'You got one! Keep going.' : caught === 10 ? 'Ten! Look at you go.' : caught === 25 ? "Twenty-five! You're a natural." : caught === 50 ? 'Fifty! That is a whole snack.' : caught % 100 === 0 ? `${caught}! Unbelievable.` : ['Got it!', 'Nice!', 'Crunch.', 'Another one!'][caught % 4], 1500);
  }
  count(true);
  setInterval(() => {
    const box = $('nuts');
    if (cur < 0 || audio.paused || document.hidden || calmMotion.matches || box.childElementCount >= 2 || audio.currentTime < T[cur].song || Math.random() < 0.4) return;
    const b = document.createElement('button');
    b.type = 'button'; b.tabIndex = -1; b.className = 'n'; b.innerHTML = nut;
    b.style.cssText = `left:${8 + Math.random() * 74}%;--h:${box.clientHeight}px;--d:${9 + Math.random() * 4}s`;
    b.onpointerdown = (e) => { e.preventDefault(); const r = b.getBoundingClientRect(); burst(r.left + 44, r.top + 50, 9); b.remove(); caught++; store.set('caught', caught); count(); extra = 12; };
    b.onanimationend = (e) => { if (e.target === b) b.remove(); };
    box.append(b);
  }, 2600);
  function party() { let n = 0; const t = setInterval(() => { burst(Math.random() * innerWidth, innerHeight * (0.2 + Math.random() * 0.4), 8); if (++n > 9) clearInterval(t); }, 380); }

  if (window.__early) {
    const s = store.get('spot', null), k = $('start').dataset.keep && s && T[s.i];
    if (k) load(s.i, { at: s.t }); else load(0, { welcome: true, adopt: window.__early === T[0].id && !audio.error && !audio.paused });
  }
  window.__pistachio = { load, audio, video, get cur() { return cur; } };
})();
