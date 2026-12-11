/* Forehead Capital — Daily Deal Mode (10 cards, 100 points) */
(function () {
  const $ = (id) => document.getElementById(id);

  const el = {
    dailyCta: $('dailyCta'),
    dailyCtaKicker: $('dailyCtaKicker'),
    dailyCtaBadge: $('dailyCtaBadge'),
    dailyCtaTitle: $('dailyCtaTitle'),
    dailyCtaSub: $('dailyCtaSub'),
    dailyCtaGo: $('dailyCtaGo'),
    dlyIntro: $('dlyIntro'),
    dlyPlay: $('dlyPlay'),
    dlyDone: $('dlyDone'),
    dlyBack: $('dlyBack'),
    dlyChip: $('dlyChip'),
    dlyLbBtn: $('dlyLbBtn'),
    dlyLbSub: $('dlyLbSub'),
    dlyStartBtn: $('dlyStartBtn'),
    dlyExitPlay: $('dlyExitPlay'),
    dlyCardNum: $('dlyCardNum'),
    dlyPoints: $('dlyPoints'),
    dlyProgress: $('dlyProgress'),
    dlyCatBadge: $('dlyCatBadge'),
    dlyWorth: $('dlyWorth'),
    dlyHardClue: $('dlyHardClue'),
    dlyHint1Box: $('dlyHint1Box'),
    dlyHint1Text: $('dlyHint1Text'),
    dlyHint2Box: $('dlyHint2Box'),
    dlyHint2Text: $('dlyHint2Text'),
    dlyTools: $('dlyTools'),
    dlyHintBtn: $('dlyHintBtn'),
    dlySkipBtn: $('dlySkipBtn'),
    dlyForm: $('dlyForm'),
    dlyInput: $('dlyInput'),
    dlySugg: $('dlySugg'),
    dlyGuessBtn: $('dlyGuessBtn'),
    dlyMsg: $('dlyMsg'),
    dlyNextRow: $('dlyNextRow'),
    dlyNextBtn: $('dlyNextBtn'),
    dlyDoneBack: $('dlyDoneBack'),
    dlyDoneChip: $('dlyDoneChip'),
    dlyDoneKicker: $('dlyDoneKicker'),
    dlyDoneScore: $('dlyDoneScore'),
    dlyDoneMeta: $('dlyDoneMeta'),
    dlyDoneGrid: $('dlyDoneGrid'),
    dlyShareBtn: $('dlyShareBtn'),
    dlyDoneLbBtn: $('dlyDoneLbBtn'),
    dlyDoneHomeBtn: $('dlyDoneHomeBtn'),
    dlyDoneList: $('dlyDoneList')
  };

  let dailyMeta = null; // { dealNum, date, cards }
  let progress = null;  // persisted per-day state
  let acIndex = -1;
  let acMatches = [];
  let usingApi = true;

  function todayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getDealNum(dateStr) {
    const epoch = Date.UTC(2026, 11, 4);
    const [y, m, d] = dateStr.split('-').map(Number);
    const target = Date.UTC(y, m - 1, d);
    return Math.max(1, Math.floor((target - epoch) / 86400000) + 1);
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function localBuildDaily(dateStr) {
    const decks = window.DECKS || [];
    return {
      dealNum: getDealNum(dateStr),
      date: dateStr,
      cards: decks.map((deck, idx) => {
        const seed = hashString(`${dateStr}:${deck.id}:${idx}`);
        const card = deck.cards[seed % deck.cards.length];
        return {
          index: idx,
          deckId: deck.id,
          deckName: deck.name,
          deckColor: deck.c,
          deckInk: deck.k,
          hardClue: card[2] || card[1],
          _answer: card[0],
          _hint1: card[1]
        };
      })
    };
  }

  function normalizeGuess(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  }

  function revealFirstAndMask(answer) {
    let firstShown = false;
    return answer
      .split('')
      .map((ch) => {
        if (ch === ' ') return '  ';
        if (/[a-zA-Z0-9]/.test(ch)) {
          if (!firstShown) {
            firstShown = true;
            return ch.toUpperCase();
          }
          return '_';
        }
        return ch;
      })
      .join(' ');
  }

  function getSavedState(dateStr) {
    try {
      const raw = localStorage.getItem(`fc_daily_${dateStr}`);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveState() {
    if (!progress) return;
    localStorage.setItem(`fc_daily_${progress.date}`, JSON.stringify(progress));
  }

  function initEmptyProgress(dateStr, dealNum) {
    return {
      date: dateStr,
      dealNum,
      started: false,
      completed: false,
      startedAtMs: 0,
      elapsedSec: 0,
      currentIndex: 0,
      totalPoints: 0,
      results: Array.from({ length: 10 }, () => null),
      currentCard: {
        hintsUsed: 0,
        hint1: '',
        hint2: '',
        done: false,
        lastMsg: '',
        lastMsgKind: ''
      }
    };
  }

  async function ensureDailyLoaded() {
    const dateStr = todayStr();
    if (dailyMeta && dailyMeta.date === dateStr) {
      if (!progress) progress = getSavedState(dateStr) || initEmptyProgress(dateStr, dailyMeta.dealNum);
      return;
    }

    try {
      const res = await fetch(`/api/daily?date=${encodeURIComponent(dateStr)}`);
      if (!res.ok) throw new Error('API unavailable');
      dailyMeta = await res.json();
      usingApi = true;
    } catch {
      dailyMeta = localBuildDaily(dateStr);
      usingApi = false;
    }

    progress = getSavedState(dateStr) || initEmptyProgress(dateStr, dailyMeta.dealNum);
  }

  function refreshCta() {
    const dateStr = todayStr();
    const dealNum = getDealNum(dateStr);
    const saved = getSavedState(dateStr);

    if (saved && saved.completed) {
      el.dailyCtaKicker.textContent = `DAILY DEAL #${dealNum} · COMPLETED`;
      el.dailyCtaBadge.textContent = `${saved.totalPoints}/100 pts`;
      el.dailyCtaTitle.textContent = `You scored ${saved.totalPoints} out of 100.`;
      el.dailyCtaSub.textContent = `Finished in ${saved.elapsedSec}s. Check where you rank on today’s board.`;
      el.dailyCtaGo.textContent = 'View results →';
    } else if (saved && saved.started) {
      const cardPos = Math.min(10, saved.currentIndex + 1);
      el.dailyCtaKicker.textContent = `DAILY DEAL #${dealNum} · IN PROGRESS`;
      el.dailyCtaBadge.textContent = `${cardPos}/10`;
      el.dailyCtaTitle.textContent = `Card ${cardPos} of 10. ${saved.totalPoints} points so far.`;
      el.dailyCtaSub.textContent = 'Your progress is saved. Finish before midnight.';
      el.dailyCtaGo.textContent = 'Continue →';
    } else {
      el.dailyCtaKicker.textContent = `DAILY DEAL #${dealNum} · SOLO`;
      el.dailyCtaBadge.textContent = 'New: leaderboard';
      el.dailyCtaTitle.textContent = 'Ten cards. 100 points.';
      el.dailyCtaSub.textContent = 'Every deck, one hard clue each. Guess before you take a hint for the full 10.';
      el.dailyCtaGo.textContent = 'Play today’s cards →';
    }
  }

  function showDailySubView(view) {
    el.dlyIntro.classList.toggle('hidden', view !== 'intro');
    el.dlyPlay.classList.toggle('hidden', view !== 'play');
    el.dlyDone.classList.toggle('hidden', view !== 'done');
  }

  async function openDaily() {
    await ensureDailyLoaded();
    el.dlyChip.textContent = `DAILY #${dailyMeta.dealNum}`;

    if (progress.completed) {
      renderDone();
      showDailySubView('done');
    } else {
      if (progress.started) {
        const cardPos = Math.min(10, progress.currentIndex + 1);
        el.dlyStartBtn.textContent = `Continue · card ${cardPos} of 10`;
        el.dlyLbSub.textContent = 'Finish today’s cards to post your score';
      } else {
        el.dlyStartBtn.textContent = 'Start today’s cards';
        el.dlyLbSub.textContent = 'Finish to see where you rank';
      }
      showDailySubView('intro');
    }

    window.FC.setScreen('daily');
  }

  function startOrResumePlay() {
    if (!progress.started) {
      progress.started = true;
      progress.startedAtMs = Date.now();
      saveState();
    }
    showDailySubView('play');
    renderPlayCard();
  }

  function renderProgressBar() {
    el.dlyProgress.innerHTML = '';
    for (let i = 0; i < 10; i++) {
      const seg = document.createElement('div');
      const r = progress.results[i];
      let cls = 'dly-seg';
      if (r) {
        cls += r.points === 10 ? ' s10' : r.points === 8 ? ' s8' : r.points === 5 ? ' s5' : ' s0';
      } else if (i === progress.currentIndex) {
        cls += ' active';
      }
      seg.className = cls;
      el.dlyProgress.appendChild(seg);
    }
  }

  function renderPlayCard() {
    const idx = progress.currentIndex;
    const card = dailyMeta.cards[idx];
    const cc = progress.currentCard;

    el.dlyCardNum.textContent = `Card ${idx + 1} of 10`;
    el.dlyPoints.textContent = `${progress.totalPoints} points`;
    renderProgressBar();

    el.dlyCatBadge.textContent = card.deckName;
    el.dlyCatBadge.style.setProperty('--cat-c', card.deckColor);
    el.dlyCatBadge.style.setProperty('--cat-k', card.deckInk);

    const worth = cc.hintsUsed === 0 ? 10 : cc.hintsUsed === 1 ? 8 : 5;
    el.dlyWorth.textContent = cc.done ? 'Card finished' : `Worth ${worth} points`;
    el.dlyHardClue.textContent = card.hardClue;

    el.dlyHint1Box.classList.toggle('hidden', !cc.hint1);
    el.dlyHint1Text.textContent = cc.hint1 || '';

    el.dlyHint2Box.classList.toggle('hidden', !cc.hint2);
    el.dlyHint2Text.textContent = cc.hint2 || '';

    el.dlyTools.classList.toggle('hidden', cc.done);
    el.dlyForm.classList.toggle('hidden', cc.done);
    el.dlyNextRow.classList.toggle('hidden', !cc.done);

    if (!cc.done) {
      el.dlyHintBtn.disabled = cc.hintsUsed >= 2;
      el.dlyHintBtn.textContent =
        cc.hintsUsed === 0
          ? 'Get a hint −2 points'
          : cc.hintsUsed === 1
          ? 'Reveal letters −3 points'
          : 'No more hints';
      el.dlyInput.value = '';
      closeSuggestions();
      setTimeout(() => el.dlyInput.focus(), 40);
    } else {
      el.dlyNextBtn.textContent = idx === 9 ? 'See final score →' : 'Next card →';
    }

    if (cc.lastMsg) {
      el.dlyMsg.textContent = cc.lastMsg;
      el.dlyMsg.className = `dly-msg ${cc.lastMsgKind}`;
    } else {
      el.dlyMsg.className = 'dly-msg hidden';
    }
  }

  async function callDailyApi(payload) {
    if (usingApi) {
      try {
        const res = await fetch('/api/daily', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (res.ok) return await res.json();
      } catch {
        usingApi = false;
      }
    }

    // Local fallback when running without Node backend
    const card = dailyMeta.cards[payload.index];
    const hintsUsed = payload.hintsUsed || 0;
    if (payload.action === 'hint') {
      if (hintsUsed === 0) return { hintsUsed: 1, worth: 8, hint1: card._hint1 };
      return { hintsUsed: 2, worth: 5, hint1: card._hint1, hint2: revealFirstAndMask(card._answer) };
    }
    if (payload.action === 'skip') {
      return { done: true, skipped: true, points: 0, answer: card._answer };
    }
    if (payload.action === 'guess') {
      if (normalizeGuess(payload.guess) === normalizeGuess(card._answer)) {
        const pts = hintsUsed === 0 ? 10 : hintsUsed === 1 ? 8 : 5;
        return { done: true, correct: true, points: pts, answer: card._answer };
      }
      if (hintsUsed === 0) return { done: false, correct: false, hintsUsed: 1, worth: 8, hint1: card._hint1 };
      if (hintsUsed === 1) {
        return { done: false, correct: false, hintsUsed: 2, worth: 5, hint1: card._hint1, hint2: revealFirstAndMask(card._answer) };
      }
      return { done: true, correct: false, points: 0, answer: card._answer };
    }
    return {};
  }

  async function takeHint() {
    const cc = progress.currentCard;
    if (cc.done || cc.hintsUsed >= 2) return;
    const data = await callDailyApi({
      date: progress.date,
      index: progress.currentIndex,
      action: 'hint',
      hintsUsed: cc.hintsUsed
    });
    cc.hintsUsed = data.hintsUsed;
    if (data.hint1) cc.hint1 = data.hint1;
    if (data.hint2) cc.hint2 = data.hint2;
    cc.lastMsg = '';
    saveState();
    renderPlayCard();
  }

  async function skipCard() {
    const cc = progress.currentCard;
    if (cc.done) return;
    const data = await callDailyApi({
      date: progress.date,
      index: progress.currentIndex,
      action: 'skip'
    });
    finishCurrentCard(0, data.answer, `Skipped. The answer was ${data.answer}.`, 'err');
  }

  async function submitGuess(e) {
    e.preventDefault();
    const cc = progress.currentCard;
    if (cc.done) return;
    const raw = el.dlyInput.value.trim();
    if (!raw) return;

    const data = await callDailyApi({
      date: progress.date,
      index: progress.currentIndex,
      action: 'guess',
      guess: raw,
      hintsUsed: cc.hintsUsed
    });

    if (data.correct) {
      window.FC.playSfx('funded');
      finishCurrentCard(data.points, data.answer, `Nailed it! ${data.answer} (+${data.points} pts)`, 'ok');
    } else if (!data.done) {
      window.FC.playSfx('pass');
      cc.hintsUsed = data.hintsUsed;
      if (data.hint1) cc.hint1 = data.hint1;
      if (data.hint2) cc.hint2 = data.hint2;
      cc.lastMsg = `Not “${raw}” — here’s the next hint.`;
      cc.lastMsgKind = 'info';
      saveState();
      renderPlayCard();
    } else {
      window.FC.playSfx('pass');
      finishCurrentCard(0, data.answer, `Out of guesses! The answer was ${data.answer}.`, 'err');
    }
  }

  function finishCurrentCard(points, answer, msg, msgKind) {
    const idx = progress.currentIndex;
    const card = dailyMeta.cards[idx];
    progress.results[idx] = {
      deckName: card.deckName,
      hardClue: card.hardClue,
      answer,
      points
    };
    progress.totalPoints += points;
    progress.currentCard.done = true;
    progress.currentCard.lastMsg = msg;
    progress.currentCard.lastMsgKind = msgKind;
    saveState();
    renderPlayCard();
  }

  async function advanceCard() {
    if (progress.currentIndex < 9) {
      progress.currentIndex += 1;
      progress.currentCard = {
        hintsUsed: 0,
        hint1: '',
        hint2: '',
        done: false,
        lastMsg: '',
        lastMsgKind: ''
      };
      saveState();
      renderPlayCard();
      return;
    }

    // Completed all 10 cards!
    progress.completed = true;
    progress.elapsedSec = Math.max(5, Math.round((Date.now() - (progress.startedAtMs || Date.now())) / 1000));

    // Update streak
    const lastCompletedDate = localStorage.getItem('fc_daily_last_date');
    let streak = Number(localStorage.getItem('fc_daily_streak')) || 0;
    if (lastCompletedDate !== progress.date) {
      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      streak = lastCompletedDate === yesterday ? streak + 1 : 1;
      localStorage.setItem('fc_daily_last_date', progress.date);
      localStorage.setItem('fc_daily_streak', String(streak));
    }

    saveState();

    // Submit to leaderboard API if available
    const user = window.FC.getUser();
    try {
      await fetch('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: user ? user.name : 'You',
          date: progress.date,
          dealNum: progress.dealNum,
          points: progress.totalPoints,
          elapsedSec: progress.elapsedSec,
          streak
        })
      });
    } catch {
      // Offline/static fallback handled in lb.js
    }

    window.FC.playSfx('end');
    renderDone();
    showDailySubView('done');
  }

  function renderDone() {
    const streak = Number(localStorage.getItem('fc_daily_streak')) || 1;
    el.dlyDoneChip.textContent = `DAILY #${progress.dealNum} · COMPLETE`;
    el.dlyDoneKicker.textContent = `DAILY DEAL #${progress.dealNum} · CLOSED`;
    el.dlyDoneScore.textContent = `${progress.totalPoints} / 100 points`;
    el.dlyDoneMeta.textContent = `${progress.elapsedSec}s elapsed · Streak: ${streak} ${streak === 1 ? 'day' : 'days'}`;

    el.dlyDoneGrid.innerHTML = '';
    el.dlyDoneList.innerHTML = '';

    progress.results.forEach((r, idx) => {
      const pts = r ? r.points : 0;
      const cls = pts === 10 ? 's10' : pts === 8 ? 's8' : pts === 5 ? 's5' : 's0';

      const tile = document.createElement('div');
      tile.className = `dly-done-tile ${cls}`;
      tile.textContent = String(pts);
      el.dlyDoneGrid.appendChild(tile);

      const li = document.createElement('li');
      li.className = 'cap-item';
      const badgeCls = pts > 0 ? 'funded' : 'passed';
      li.innerHTML = `
        <div class="cap-left">
          <div>
            <div class="cap-name"></div>
            <div class="cap-clue"></div>
          </div>
        </div>
        <span class="cap-badge ${badgeCls}">${pts} pts</span>
      `;
      li.querySelector('.cap-name').textContent = r ? `${r.answer} (${r.deckName})` : `Card ${idx + 1}`;
      li.querySelector('.cap-clue').textContent = r ? r.hardClue : '';
      el.dlyDoneList.appendChild(li);
    });
  }

  async function shareDailyResult() {
    const tiles = progress.results
      .map((r) => {
        const p = r ? r.points : 0;
        return p === 10 ? '🟩' : p === 8 ? '🟨' : p === 5 ? '🟧' : '⬛';
      })
      .join('');
    const text = `Forehead Capital · Daily Deal #${progress.dealNum}\n${progress.totalPoints}/100 points in ${progress.elapsedSec}s\n${tiles}\n${window.location.href}`;

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        window.FC.showToast('Daily result copied to clipboard!');
      }
    } catch {
      window.FC.showToast('Ready to share!');
    }
  }

  // Autocomplete
  function closeSuggestions() {
    el.dlySugg.classList.add('hidden');
    el.dlySugg.innerHTML = '';
    acMatches = [];
    acIndex = -1;
  }

  function updateSuggestions() {
    const q = el.dlyInput.value.trim().toLowerCase();
    if (q.length < 2) {
      closeSuggestions();
      return;
    }
    const all = window.ALL_NAMES || [];
    const starts = [];
    const contains = [];
    for (const name of all) {
      const low = name.toLowerCase();
      if (low.startsWith(q)) starts.push(name);
      else if (low.includes(q)) contains.push(name);
    }
    acMatches = starts.concat(contains).slice(0, 8);
    if (!acMatches.length) {
      closeSuggestions();
      return;
    }

    el.dlySugg.innerHTML = '';
    acIndex = -1;
    acMatches.forEach((name, idx) => {
      const li = document.createElement('li');
      li.role = 'option';
      li.textContent = name;
      li.addEventListener('mousedown', (e) => {
        e.preventDefault();
        el.dlyInput.value = name;
        closeSuggestions();
      });
      el.dlySugg.appendChild(li);
    });
    el.dlySugg.classList.remove('hidden');
  }

  el.dlyInput.addEventListener('input', updateSuggestions);
  el.dlyInput.addEventListener('blur', () => setTimeout(closeSuggestions, 120));
  el.dlyInput.addEventListener('keydown', (e) => {
    if (el.dlySugg.classList.contains('hidden') || !acMatches.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      acIndex = (acIndex + 1) % acMatches.length;
      highlightAc();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      acIndex = (acIndex - 1 + acMatches.length) % acMatches.length;
      highlightAc();
    } else if (e.key === 'Enter' && acIndex >= 0) {
      e.preventDefault();
      el.dlyInput.value = acMatches[acIndex];
      closeSuggestions();
    } else if (e.key === 'Escape') {
      closeSuggestions();
    }
  });

  function highlightAc() {
    Array.from(el.dlySugg.children).forEach((li, i) => {
      li.classList.toggle('active', i === acIndex);
    });
  }

  // Event wiring
  el.dailyCta.addEventListener('click', openDaily);
  el.dlyBack.addEventListener('click', () => window.FC.setScreen('home'));
  el.dlyExitPlay.addEventListener('click', () => window.FC.setScreen('home'));
  el.dlyDoneBack.addEventListener('click', () => window.FC.setScreen('home'));
  el.dlyDoneHomeBtn.addEventListener('click', () => window.FC.setScreen('home'));
  el.dlyStartBtn.addEventListener('click', startOrResumePlay);
  el.dlyHintBtn.addEventListener('click', takeHint);
  el.dlySkipBtn.addEventListener('click', skipCard);
  el.dlyForm.addEventListener('submit', submitGuess);
  el.dlyNextBtn.addEventListener('click', advanceCard);
  el.dlyShareBtn.addEventListener('click', shareDailyResult);
  el.dlyLbBtn.addEventListener('click', () => window.Leaderboard.open('today'));
  el.dlyDoneLbBtn.addEventListener('click', () => window.Leaderboard.open('today'));

  window.DailyApp = {
    todayStr,
    getDealNum,
    getSavedState,
    refreshCta
  };

  refreshCta();
})();
