/* Forehead Capital — Main Party Game Controller & Shared UI */
(function () {
  const LS_RUNWAY = 'fc_runway';
  const LS_BEST = 'fc_best';
  const LS_SOUND = 'fc_sound';
  const LS_USER = 'fc_user';

  const state = {
    runway: Number(localStorage.getItem(LS_RUNWAY)) || 60,
    sound: localStorage.getItem(LS_SOUND) !== '0',
    best: safeJson(localStorage.getItem(LS_BEST), {}),
    user: safeJson(localStorage.getItem(LS_USER), null),
    googleConfigured: false,
    deck: null,
    cards: [],
    cardIndex: 0,
    funded: 0,
    passed: 0,
    history: [],
    phase: 'idle', // idle | count | play | paused | done
    roundStartMs: 0,
    pauseStartMs: 0,
    pausedTotalMs: 0,
    rafId: 0,
    countTimer: 0,
    tiltEnabled: false,
    tiltReady: true,
    tiltBaseline: null,
    wakeLock: null,
    lastTermSheet: null
  };

  function safeJson(raw, fallback) {
    try {
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  // Audio synth (no external audio assets required)
  let audioCtx = null;
  function tone(freq, dur, type = 'sine', gain = 0.08) {
    if (!state.sound) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(gain, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      osc.connect(g);
      g.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + dur);
    } catch {
      // Ignore audio errors
    }
  }

  function playSfx(kind) {
    if (kind === 'tick') tone(520, 0.09, 'triangle', 0.07);
    else if (kind === 'go') tone(784, 0.16, 'triangle', 0.09);
    else if (kind === 'funded') {
      tone(587, 0.09, 'sine', 0.09);
      setTimeout(() => tone(880, 0.14, 'sine', 0.09), 55);
    } else if (kind === 'pass') {
      tone(280, 0.11, 'sawtooth', 0.05);
    } else if (kind === 'end') {
      tone(660, 0.12, 'triangle', 0.08);
      setTimeout(() => tone(523, 0.18, 'triangle', 0.08), 110);
      setTimeout(() => tone(784, 0.28, 'triangle', 0.08), 230);
    }
  }

  // DOM helpers
  const $ = (id) => document.getElementById(id);
  const el = {
    body: document.body,
    soundToggle: $('soundToggle'),
    soundLabel: $('soundLabel'),
    authBtn: $('authBtn'),
    authBtnLabel: $('authBtnLabel'),
    dlyAuthBtn: $('dlyAuthBtn'),
    dlyAuthLabel: $('dlyAuthLabel'),
    deckGrid: $('deckGrid'),
    decksTotalLabel: $('decksTotalLabel'),
    readyScreen: $('screen-ready'),
    stageScreen: $('screen-stage'),
    readyBack: $('readyBack'),
    readyChip: $('readyChip'),
    readyNum: $('readyNum'),
    readyTitle: $('readyTitle'),
    readySub: $('readySub'),
    readySecs: $('readySecs'),
    startBtn: $('startBtn'),
    tiltBtn: $('tiltBtn'),
    viewCount: $('viewCount'),
    viewPlay: $('viewPlay'),
    countNum: $('countNum'),
    runwayBar: $('runwayBar'),
    pauseBtn: $('pauseBtn'),
    timeLeft: $('timeLeft'),
    scoreNum: $('scoreNum'),
    fx: $('fx'),
    card: $('card'),
    cardName: $('cardName'),
    cardClue: $('cardClue'),
    passBtn: $('passBtn'),
    fundedBtn: $('fundedBtn'),
    pauseModal: $('pauseModal'),
    resumeBtn: $('resumeBtn'),
    endRoundBtn: $('endRoundBtn'),
    quitDeckBtn: $('quitDeckBtn'),
    resBrand: $('resBrand'),
    resDeckChip: $('resDeckChip'),
    resFundTag: $('resFundTag'),
    resHeadline: $('resHeadline'),
    resVerdict: $('resVerdict'),
    resMeta: $('resMeta'),
    againBtn: $('againBtn'),
    changeDeckBtn: $('changeDeckBtn'),
    shareBtn: $('shareBtn'),
    shareCardBtn: $('shareCardBtn'),
    shareCard: $('shareCard'),
    cap: $('cap'),
    rain: $('rain'),
    authModal: $('authModal'),
    authClose: $('authClose'),
    authModalKicker: $('authModalKicker'),
    authModalTitle: $('authModalTitle'),
    authSignedOut: $('authSignedOut'),
    authSignedIn: $('authSignedIn'),
    googleAuthBtn: $('googleAuthBtn'),
    googleSetupNote: $('googleSetupNote'),
    authForm: $('authForm'),
    authNameInput: $('authNameInput'),
    authEmailInput: $('authEmailInput'),
    authErrorMsg: $('authErrorMsg'),
    authSubmitBtn: $('authSubmitBtn'),
    profileAvatarWrap: $('profileAvatarWrap'),
    profileName: $('profileName'),
    profileProviderBadge: $('profileProviderBadge'),
    profileEmail: $('profileEmail'),
    profileStreak: $('profileStreak'),
    profileDecks: $('profileDecks'),
    signOutBtn: $('signOutBtn'),
    toast: $('toast')
  };

  let toastTimer = 0;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.add('hidden'), 3200);
  }

  function setScreen(name) {
    el.body.dataset.screen = name;
    window.scrollTo(0, 0);
    if (name === 'home') {
      renderDecks();
      if (window.DailyApp) window.DailyApp.refreshCta();
    }
  }

  // Auth UI & Session Sync
  function syncAuthUI() {
    const user = state.user;
    const renderBtn = (btn, labelEl) => {
      const oldAv = btn.querySelector('.auth-avatar, .auth-avatar-img');
      if (oldAv) oldAv.remove();
      const gIcon = btn.querySelector('.g-icon');
      if (user) {
        if (gIcon) gIcon.classList.add('hidden');
        if (user.picture) {
          const img = document.createElement('img');
          img.className = 'auth-avatar-img';
          img.src = user.picture;
          img.alt = user.name;
          img.referrerPolicy = 'no-referrer';
          btn.insertBefore(img, labelEl);
        } else {
          const av = document.createElement('span');
          av.className = 'auth-avatar';
          av.textContent = (user.name || 'F').charAt(0).toUpperCase();
          btn.insertBefore(av, labelEl);
        }
        labelEl.textContent = user.name;
      } else {
        if (gIcon) gIcon.classList.remove('hidden');
        labelEl.textContent = 'Sign in';
      }
    };
    renderBtn(el.authBtn, el.authBtnLabel);
    renderBtn(el.dlyAuthBtn, el.dlyAuthLabel);
  }

  function renderAuthModalContent() {
    const user = state.user;
    el.authErrorMsg.classList.add('hidden');
    el.googleSetupNote.classList.add('hidden');

    if (user) {
      el.authModalKicker.textContent = 'FOUNDER ACCOUNT';
      el.authModalTitle.textContent = 'Your profile';
      el.authSignedOut.classList.add('hidden');
      el.authSignedIn.classList.remove('hidden');

      el.profileAvatarWrap.innerHTML = '';
      if (user.picture) {
        const img = document.createElement('img');
        img.src = user.picture;
        img.alt = user.name;
        img.referrerPolicy = 'no-referrer';
        el.profileAvatarWrap.appendChild(img);
      } else {
        el.profileAvatarWrap.textContent = (user.name || 'F').charAt(0).toUpperCase();
      }
      el.profileName.textContent = user.name;
      el.profileProviderBadge.textContent = user.provider === 'google' ? 'GOOGLE' : 'FOUNDER';
      el.profileEmail.textContent = user.email || 'Signed in on this device';

      const streak = Number(localStorage.getItem('fc_daily_streak')) || 0;
      const playedCount = Object.keys(state.best || {}).length;
      el.profileStreak.textContent = `${streak} ${streak === 1 ? 'day' : 'days'}`;
      el.profileDecks.textContent = `${playedCount} / ${(window.DECKS || []).length}`;
    } else {
      el.authModalKicker.textContent = 'FOUNDER ACCOUNT';
      el.authModalTitle.textContent = 'Sign in to play';
      el.authSignedOut.classList.remove('hidden');
      el.authSignedIn.classList.add('hidden');
      el.authNameInput.value = '';
      el.authEmailInput.value = '';
    }
  }

  function openAuthModal() {
    renderAuthModalContent();
    el.authModal.classList.remove('hidden');
  }

  async function hydrateAuthSession() {
    const params = new URLSearchParams(window.location.search);
    const authOk = params.get('auth');
    const authErr = params.get('auth_error');
    if (authOk || authErr) {
      window.history.replaceState({}, '', window.location.pathname);
    }

    try {
      const res = await fetch('/api/auth', { credentials: 'same-origin' });
      if (res.ok) {
        const data = await res.json();
        state.googleConfigured = Boolean(data.googleConfigured);
        if (data.user) {
          state.user = data.user;
          localStorage.setItem(LS_USER, JSON.stringify(data.user));
        } else if (state.user && (state.user.provider === 'google' || state.user.provider === 'email')) {
          state.user = null;
          localStorage.removeItem(LS_USER);
        }
      }
    } catch {
      // Static mode: keep localStorage user if present
    }

    syncAuthUI();

    if (authOk === 'google' && state.user) {
      showToast(`Signed in with Google as ${state.user.name}`);
    } else if (authErr) {
      showToast(authErr === 'google_not_configured' ? 'Google sign-in is temporarily unavailable. Please try again later.' : `Google sign-in failed (${authErr})`);
    }
  }

  el.authBtn.addEventListener('click', openAuthModal);
  el.dlyAuthBtn.addEventListener('click', openAuthModal);
  el.authClose.addEventListener('click', () => el.authModal.classList.add('hidden'));
  el.authModal.addEventListener('click', (e) => {
    if (e.target === el.authModal) el.authModal.classList.add('hidden');
  });

  el.googleAuthBtn.addEventListener('click', () => {
    if (state.googleConfigured) {
      window.location.href = '/api/auth/google';
      return;
    }
    el.googleSetupNote.classList.remove('hidden');
    el.authNameInput.focus();
  });

  el.authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = el.authNameInput.value.trim();
    const email = el.authEmailInput.value.trim();
    el.authErrorMsg.classList.add('hidden');
    if (!name || !email) return;

    el.authSubmitBtn.disabled = true;
    el.authSubmitBtn.textContent = 'Signing in…';

    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ name, email })
      });
      const data = await res.json();
      if (!res.ok) {
        el.authErrorMsg.textContent = data.error || 'Could not sign in.';
        el.authErrorMsg.classList.remove('hidden');
        return;
      }
      state.user = data.user;
      localStorage.setItem(LS_USER, JSON.stringify(state.user));
      syncAuthUI();
      el.authModal.classList.add('hidden');
      showToast(`Signed in as ${state.user.name}`);
    } catch {
      // Static fallback
      state.user = { name, email, provider: 'local' };
      localStorage.setItem(LS_USER, JSON.stringify(state.user));
      syncAuthUI();
      el.authModal.classList.add('hidden');
      showToast(`Signed in as ${name}`);
    } finally {
      el.authSubmitBtn.disabled = false;
      el.authSubmitBtn.textContent = 'Create / Sign in account';
    }
  });

  el.signOutBtn.addEventListener('click', async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } catch {
      // Ignore offline error
    }
    state.user = null;
    localStorage.removeItem(LS_USER);
    syncAuthUI();
    el.authModal.classList.add('hidden');
    showToast('Signed out');
  });

  // Sound toggle
  function syncSoundUI() {
    el.soundLabel.textContent = state.sound ? 'SFX ON' : 'SFX OFF';
  }
  el.soundToggle.addEventListener('click', () => {
    state.sound = !state.sound;
    localStorage.setItem(LS_SOUND, state.sound ? '1' : '0');
    syncSoundUI();
    if (state.sound) playSfx('tick');
  });

  // Runway settings
  function syncRunwayUI() {
    document.querySelectorAll('.seg-pill[data-secs]').forEach((btn) => {
      const secs = Number(btn.dataset.secs);
      btn.setAttribute('aria-checked', secs === state.runway ? 'true' : 'false');
    });
    el.readySecs.textContent = String(state.runway);
  }

  document.querySelectorAll('.seg-pill[data-secs]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.runway = Number(btn.dataset.secs);
      localStorage.setItem(LS_RUNWAY, String(state.runway));
      syncRunwayUI();
    });
  });

  // Render decks
  function renderDecks() {
    const decks = window.DECKS || [];
    const totalCards = decks.reduce((acc, d) => acc + d.cards.length, 0);
    el.decksTotalLabel.textContent = `${decks.length} decks · ${totalCards} cards`;

    el.deckGrid.innerHTML = '';
    decks.forEach((d, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'deck';
      btn.style.setProperty('--i', idx);
      btn.style.setProperty('--c', d.c);
      btn.style.setProperty('--k', d.k);

      const bestVal = state.best[d.id];
      const tagText = typeof bestVal === 'number' ? `Best ${bestVal}` : d.tag;

      btn.innerHTML = `
        <div>
          <div class="deck-top">
            <span class="deck-num mono">${d.num}</span>
            <svg class="deck-ico" aria-hidden="true"><use href="${d.icon}"/></svg>
          </div>
          <h3 class="deck-name">${d.name}</h3>
          <p class="deck-sub">${d.sub}</p>
        </div>
        <div class="deck-foot mono">
          <span>${d.cards.length} ${d.unit[1]}</span>
          <span class="deck-tag">${tagText}</span>
        </div>
      `;

      btn.addEventListener('click', () => openReady(d));
      el.deckGrid.appendChild(btn);
    });
  }

  // Open Ready screen
  function openReady(deck) {
    state.deck = deck;
    el.readyScreen.style.setProperty('--c', deck.c);
    el.readyScreen.style.setProperty('--k', deck.k);
    el.stageScreen.style.setProperty('--c', deck.c);
    el.stageScreen.style.setProperty('--k', deck.k);

    el.readyChip.textContent = `${deck.cards.length} ${deck.unit[1].toUpperCase()}`;
    el.readyNum.textContent = `DECK ${deck.num}`;
    el.readyTitle.textContent = deck.name;
    el.readySub.textContent = deck.sub;
    el.readySecs.textContent = String(state.runway);

    // Show tilt toggle on touch-capable devices with orientation support
    const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    if (hasTouch && 'DeviceOrientationEvent' in window) {
      el.tiltBtn.classList.remove('hidden');
    } else {
      el.tiltBtn.classList.add('hidden');
    }

    setScreen('ready');
  }

  el.readyBack.addEventListener('click', () => setScreen('home'));

  el.tiltBtn.addEventListener('click', async () => {
    if (!state.tiltEnabled && typeof DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const res = await DeviceOrientationEvent.requestPermission();
        if (res !== 'granted') {
          showToast('Motion permission denied');
          return;
        }
      } catch {
        showToast('Could not enable tilt sensors');
        return;
      }
    }
    state.tiltEnabled = !state.tiltEnabled;
    el.tiltBtn.textContent = `Tilt mode: ${state.tiltEnabled ? 'ON' : 'OFF'}`;
  });

  // Fisher-Yates shuffle
  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  async function requestWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      if (!state.wakeLock) {
        state.wakeLock = await navigator.wakeLock.request('screen');
        state.wakeLock.addEventListener('release', () => { state.wakeLock = null; });
      }
    } catch {
      // Wake lock unsupported or denied
    }
  }

  function releaseWakeLock() {
    if (state.wakeLock) {
      try { state.wakeLock.release(); } catch {}
      state.wakeLock = null;
    }
  }

  function haptic(pattern) {
    if (navigator.vibrate) {
      try { navigator.vibrate(pattern); } catch {}
    }
  }

  function startRound() {
    if (!state.deck) return;
    state.cards = shuffle(state.deck.cards);
    state.cardIndex = 0;
    state.funded = 0;
    state.passed = 0;
    state.history = [];
    state.phase = 'count';
    state.pausedTotalMs = 0;
    state.tiltBaseline = null;
    state.tiltReady = true;

    el.pauseModal.classList.add('hidden');
    el.viewPlay.classList.add('hidden');
    el.viewCount.classList.remove('hidden');
    el.scoreNum.textContent = '0';
    el.timeLeft.textContent = `${state.runway}s`;
    el.timeLeft.classList.remove('urgent');
    el.runwayBar.style.transform = 'scaleX(1)';

    requestWakeLock();
    setScreen('stage');

    let count = 3;
    const renderCount = () => {
      el.countNum.textContent = String(count);
      el.countNum.style.animation = 'none';
      void el.countNum.offsetWidth;
      el.countNum.style.animation = '';
      playSfx('tick');
      haptic(15);
    };
    renderCount();

    clearInterval(state.countTimer);
    state.countTimer = setInterval(() => {
      count -= 1;
      if (count > 0) {
        renderCount();
      } else {
        clearInterval(state.countTimer);
        beginPlay();
      }
    }, 850);
  }

  function beginPlay() {
    state.phase = 'play';
    state.roundStartMs = performance.now();
    el.viewCount.classList.add('hidden');
    el.viewPlay.classList.remove('hidden');
    playSfx('go');
    showCurrentCard();
    loopTimer();
  }

  function fitCardName(name) {
    const len = name.length;
    let size = 'clamp(2.8rem, 8.5vw, 6.2rem)';
    if (len > 22) size = 'clamp(2rem, 5.5vw, 4rem)';
    else if (len > 15) size = 'clamp(2.35rem, 6.8vw, 4.9rem)';
    el.cardName.style.fontSize = size;
  }

  function showCurrentCard() {
    if (state.cardIndex >= state.cards.length) {
      // Reshuffle if player burns through entire deck!
      state.cards = shuffle(state.deck.cards);
      state.cardIndex = 0;
    }
    const [name, clue] = state.cards[state.cardIndex];
    el.cardName.textContent = name;
    el.cardClue.textContent = clue;
    fitCardName(name);

    el.card.style.animation = 'none';
    void el.card.offsetWidth;
    el.card.style.animation = '';
  }

  function loopTimer() {
    cancelAnimationFrame(state.rafId);
    const totalMs = state.runway * 1000;

    const tick = (now) => {
      if (state.phase !== 'play') return;
      const elapsed = now - state.roundStartMs - state.pausedTotalMs;
      const remMs = Math.max(0, totalMs - elapsed);
      const frac = remMs / totalMs;
      const secs = Math.ceil(remMs / 1000);

      el.runwayBar.style.transform = `scaleX(${frac})`;
      el.timeLeft.textContent = `${secs}s`;
      el.timeLeft.classList.toggle('urgent', secs <= 10);

      if (remMs <= 0) {
        finishRound(true);
        return;
      }
      state.rafId = requestAnimationFrame(tick);
    };

    state.rafId = requestAnimationFrame(tick);
  }

  function act(kind) {
    if (state.phase !== 'play') return;
    if (fxTimer) return;

    const [name, clue] = state.cards[state.cardIndex];
    if (kind === 'funded') {
      state.funded += 1;
      state.history.push({ name, clue, status: 'funded' });
      el.scoreNum.textContent = String(state.funded);
      el.scoreNum.classList.remove('bump');
      void el.scoreNum.offsetWidth;
      el.scoreNum.classList.add('bump');

      playSfx('funded');
      haptic(28);
    } else {
      state.passed += 1;
      state.history.push({ name, clue, status: 'passed' });

      playSfx('pass');
      haptic([15, 25, 15]);
    }

    state.cardIndex += 1;
    const funded = kind === 'funded';
    const stamp = document.createElement('strong');
    stamp.textContent = funded ? 'FUNDED' : 'PASS';
    const title = document.createElement('span');
    title.textContent = name;
    const detail = document.createElement('small');
    detail.className = 'mono';
    detail.textContent = funded ? '+1  /  PORTFOLIO' : 'NEXT PITCH  ↑';
    el.fx.replaceChildren(stamp, title, detail);
    el.fx.className = funded ? 'stage-fx show-funded' : 'stage-fx show-pass';
    fxTimer = setTimeout(() => {
      clearDecision();
      if (state.phase === 'play') showCurrentCard();
    }, 820);
  }

  let fxTimer = 0;
  function clearDecision() {
    clearTimeout(fxTimer);
    fxTimer = 0;
    el.fx.className = 'stage-fx';
    el.fx.replaceChildren();
  }

  function pauseRound() {
    if (state.phase !== 'play') return;
    if (fxTimer) { clearDecision(); showCurrentCard(); }
    state.phase = 'paused';
    state.pauseStartMs = performance.now();
    cancelAnimationFrame(state.rafId);
    el.pauseModal.classList.remove('hidden');
  }

  function resumeRound() {
    if (state.phase !== 'paused') return;
    state.pausedTotalMs += performance.now() - state.pauseStartMs;
    state.phase = 'play';
    el.pauseModal.classList.add('hidden');
    loopTimer();
  }

  function finishRound(timedOut) {
    cancelAnimationFrame(state.rafId);
    clearInterval(state.countTimer);
    if (state.phase === 'done' || state.phase === 'idle') return;
    const betweenCards = Boolean(fxTimer);
    clearDecision();
    state.phase = 'done';
    el.pauseModal.classList.add('hidden');

    if (timedOut && !betweenCards && state.cards[state.cardIndex]) {
      const [name, clue] = state.cards[state.cardIndex];
      state.history.push({ name, clue, status: 'timeout' });
    }

    releaseWakeLock();
    playSfx('end');
    haptic([40, 40, 80]);

    // Update best score
    const prevBest = state.best[state.deck.id];
    if (typeof prevBest !== 'number' || state.funded > prevBest) {
      state.best[state.deck.id] = state.funded;
      localStorage.setItem(LS_BEST, JSON.stringify(state.best));
    }

    renderResults();
  }

  function getVerdict(funded) {
    if (funded === 0) return { tier: 'FUND I', line: 'Pre-seed. Pre-everything.' };
    if (funded <= 2) return { tier: 'FUND II', line: 'Angel check energy.' };
    if (funded <= 5) return { tier: 'FUND III', line: 'Seed round oversubscribed.' };
    if (funded <= 9) return { tier: 'FUND IV', line: 'Series A term sheet.' };
    return { tier: 'FUND V', line: 'Unicorn status.' };
  }

  async function renderResults() {
    const { tier, line } = getVerdict(state.funded);
    const unitWord = state.funded === 1 ? state.deck.unit[0] : state.deck.unit[1];

    el.resDeckChip.textContent = state.deck.name.toUpperCase();
    el.resFundTag.textContent = `${tier} · CLOSED`;
    el.resHeadline.textContent = `${state.funded} ${unitWord} funded`;
    el.resVerdict.textContent = line;
    el.resMeta.textContent = `${state.passed} PASSED · ${state.runway}S RUNWAY`;

    // Cap table
    el.cap.innerHTML = '';
    if (state.history.length === 0) {
      el.cap.innerHTML = '<li class="cap-item"><div class="cap-left"><div><div class="cap-name">No cards played</div><div class="cap-clue">Start another round to build your cap table.</div></div></div></li>';
    } else {
      state.history.forEach((item) => {
        const li = document.createElement('li');
        li.className = 'cap-item';
        const badgeLabel =
          item.status === 'funded' ? 'Funded' : item.status === 'passed' ? 'Passed' : 'Time’s up';
        li.innerHTML = `
          <div class="cap-left">
            <div>
              <div class="cap-name"></div>
              <div class="cap-clue"></div>
            </div>
          </div>
          <span class="cap-badge ${item.status}">${badgeLabel}</span>
        `;
        li.querySelector('.cap-name').textContent = item.name;
        li.querySelector('.cap-clue').textContent = item.clue;
        el.cap.appendChild(li);
      });
    }

    setScreen('results');

    if (state.funded >= 3) spawnRain();

    // Generate term sheet JPEG
    if (state.lastTermSheet && state.lastTermSheet.url) {
      URL.revokeObjectURL(state.lastTermSheet.url);
    }
    const seenCount = Math.max(1, state.funded + state.passed);
    state.lastTermSheet = await window.generateTermSheet({
      deck: state.deck,
      funded: state.funded,
      passed: state.passed,
      seenCount,
      runway: state.runway,
      fundTier: tier,
      verdict: line,
      history: state.history
    });
    el.shareCard.src = state.lastTermSheet.url;
  }

  function spawnRain() {
    el.rain.innerHTML = '';
    const colors = ['#19C37D', '#FF6FAE', '#FFD23F', '#7357FF', '#4FB3FF'];
    for (let i = 0; i < 36; i++) {
      const piece = document.createElement('span');
      piece.className = 'rain-piece';
      piece.style.left = `${Math.random() * 100}%`;
      piece.style.background = colors[i % colors.length];
      piece.style.animationDuration = `${1.8 + Math.random() * 1.6}s`;
      piece.style.animationDelay = `${Math.random() * 0.6}s`;
      el.rain.appendChild(piece);
    }
    setTimeout(() => { el.rain.innerHTML = ''; }, 4200);
  }

  async function shareTermSheet() {
    if (!state.lastTermSheet) return;
    const { blob, url, filename } = state.lastTermSheet;
    const unitWord = state.funded === 1 ? state.deck.unit[0] : state.deck.unit[1];
    const caption = `I guessed ${state.funded} ${unitWord} in ${state.runway}s on Forehead Capital (${state.deck.name} deck)! ${window.location.href}`;

    // Download image directly so user gets the JPEG
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(caption);
      }
      showToast('Card saved. Caption and link copied too.');
    } catch {
      showToast('Card saved.');
    }

    if (navigator.canShare && navigator.share) {
      try {
        const file = new File([blob], filename, { type: 'image/jpeg' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: 'Forehead Capital', text: caption });
        }
      } catch {
        // User cancelled share sheet; download + copy already succeeded
      }
    }
  }

  // Event bindings
  el.startBtn.addEventListener('click', startRound);
  el.passBtn.addEventListener('click', () => act('pass'));
  el.fundedBtn.addEventListener('click', () => act('funded'));
  el.pauseBtn.addEventListener('click', pauseRound);
  el.resumeBtn.addEventListener('click', resumeRound);
  el.endRoundBtn.addEventListener('click', () => finishRound(false));
  el.quitDeckBtn.addEventListener('click', () => {
    cancelAnimationFrame(state.rafId);
    clearInterval(state.countTimer);
    releaseWakeLock();
    state.phase = 'idle';
    el.pauseModal.classList.add('hidden');
    setScreen('home');
  });

  el.againBtn.addEventListener('click', startRound);
  el.changeDeckBtn.addEventListener('click', () => setScreen('home'));
  el.shareBtn.addEventListener('click', shareTermSheet);
  el.shareCardBtn.addEventListener('click', shareTermSheet);

  el.resBrand.addEventListener('click', (e) => {
    e.preventDefault();
    setScreen('home');
  });
  $('brandHome').addEventListener('click', (e) => {
    e.preventDefault();
    setScreen('home');
  });

  // Keyboard controls on Stage
  window.addEventListener('keydown', (e) => {
    if (el.body.dataset.screen !== 'stage') return;
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      e.preventDefault();
      if (state.phase === 'play') pauseRound();
      else if (state.phase === 'paused') resumeRound();
      return;
    }
    if (state.phase !== 'play') return;
    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      act('funded');
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      act('pass');
    }
  });

  // Touch swipe up (Pass) / down (Funded) on Stage center
  let touchStartY = null;
  const stageCenter = document.querySelector('#screen-stage .stage-center');
  if (stageCenter) {
    stageCenter.addEventListener('touchstart', (e) => {
      if (state.phase !== 'play' || e.touches.length !== 1) return;
      touchStartY = e.touches[0].clientY;
    }, { passive: true });

    stageCenter.addEventListener('touchmove', (e) => {
      if (state.phase !== 'play' || touchStartY === null || e.touches.length !== 1) return;
      const dy = e.touches[0].clientY - touchStartY;
      const clamped = Math.max(-55, Math.min(55, dy * 0.45));
      el.card.style.transform = `translateY(${clamped}px)`;
    }, { passive: true });

    stageCenter.addEventListener('touchend', (e) => {
      el.card.style.transform = '';
      if (state.phase !== 'play' || touchStartY === null || !e.changedTouches.length) {
        touchStartY = null;
        return;
      }
      const dy = e.changedTouches[0].clientY - touchStartY;
      touchStartY = null;
      if (dy > 52) act('funded');
      else if (dy < -52) act('pass');
    }, { passive: true });
  }

  // Calibrated mobile tilt support (beta / gamma)
  window.addEventListener('deviceorientation', (e) => {
    if (!state.tiltEnabled || state.phase !== 'play') return;
    const isLandscape = window.innerWidth > window.innerHeight;
    const angle = isLandscape ? e.gamma : e.beta;
    if (angle === null || typeof angle !== 'number') return;

    if (state.tiltBaseline === null) {
      state.tiltBaseline = angle;
      return;
    }

    const delta = angle - state.tiltBaseline;
    if (state.tiltReady) {
      if (delta > 30 && delta < 85) {
        state.tiltReady = false;
        act('funded');
      } else if (delta < -30 && delta > -85) {
        state.tiltReady = false;
        act('pass');
      }
    } else if (Math.abs(delta) < 14) {
      state.tiltReady = true;
    }
  });

  // Expose shared helpers for Daily & Leaderboard modules
  window.FC = {
    setScreen,
    showToast,
    playSfx,
    getUser: () => state.user,
    openAuthModal
  };

  // Init
  syncAuthUI();
  syncSoundUI();
  syncRunwayUI();
  renderDecks();
  hydrateAuthSession();
})();
