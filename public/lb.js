/* Forehead Capital — Daily Deal Leaderboard Modal */
(function () {
  const $ = (id) => document.getElementById(id);
  const modal = $('lbModal');
  const kicker = $('lbKicker');
  const closeBtn = $('lbClose');
  const tabToday = $('lbTabToday');
  const tabStreaks = $('lbTabStreaks');
  const subhead = $('lbSubhead');
  const body = $('lbBody');

  let activeBoard = 'today';

  function getLocalFallback(board, dateStr) {
    const dealNum = window.DailyApp ? window.DailyApp.getDealNum(dateStr) : 8;
    const baseToday = [
      { name: 'Rohan M.', points: 92, elapsedSec: 118 },
      { name: 'Priya K.', points: 86, elapsedSec: 145 },
      { name: 'Alex T.', points: 80, elapsedSec: 132 },
      { name: 'Siddharth R.', points: 73, elapsedSec: 184 },
      { name: 'Maya L.', points: 68, elapsedSec: 162 },
      { name: 'Vikram S.', points: 55, elapsedSec: 205 }
    ];
    const baseStreaks = [
      { name: 'Rohan M.', streak: 14 },
      { name: 'Priya K.', streak: 11 },
      { name: 'Alex T.', streak: 9 },
      { name: 'Siddharth R.', streak: 7 },
      { name: 'Maya L.', streak: 6 },
      { name: 'Vikram S.', streak: 4 }
    ];

    const user = window.FC && window.FC.getUser();
    const myDaily = window.DailyApp && window.DailyApp.getSavedState(dateStr);
    const myStreak = Number(localStorage.getItem('fc_daily_streak')) || 0;

    if (board === 'streak') {
      const list = baseStreaks.slice();
      if (user && myStreak > 0) {
        list.push({ name: user.name, streak: myStreak });
      }
      list.sort((a, b) => b.streak - a.streak);
      return { dealNum, entries: list };
    }

    const list = baseToday.slice();
    if (myDaily && myDaily.completed) {
      list.push({
        name: user ? user.name : 'You',
        points: myDaily.totalPoints,
        elapsedSec: myDaily.elapsedSec || 60
      });
    }
    list.sort((a, b) => b.points - a.points || a.elapsedSec - b.elapsedSec);
    return { dealNum, entries: list };
  }

  async function loadBoard(board) {
    activeBoard = board;
    tabToday.classList.toggle('active', board === 'today');
    tabStreaks.classList.toggle('active', board === 'streak');
    tabToday.setAttribute('aria-selected', board === 'today' ? 'true' : 'false');
    tabStreaks.setAttribute('aria-selected', board === 'streak' ? 'true' : 'false');

    subhead.textContent =
      board === 'today' ? 'TOP SCORES FOR TODAY’S CARDS' : 'DAYS IN A ROW WITH A FINISHED DAILY';
    body.innerHTML = '<p class="mono" style="color:var(--muted);font-size:0.8rem">Loading board…</p>';

    const dateStr = window.DailyApp ? window.DailyApp.todayStr() : new Date().toISOString().slice(0, 10);
    let data;

    try {
      const res = await fetch(`/api/leaderboard?board=${encodeURIComponent(board)}&date=${encodeURIComponent(dateStr)}`);
      if (!res.ok) throw new Error('API unavailable');
      data = await res.json();
    } catch {
      data = getLocalFallback(board, dateStr);
    }

    kicker.textContent = `DAILY DEAL #${data.dealNum || 8}`;
    renderEntries(data.entries || [], board);
  }

  function renderEntries(entries, board) {
    body.innerHTML = '';
    if (!entries.length) {
      body.innerHTML = '<p class="mono" style="color:var(--muted);font-size:0.82rem">No scores yet today. Be the first!</p>';
      return;
    }

    const user = window.FC && window.FC.getUser();
    const myName = user ? user.name.toLowerCase() : 'you';

    entries.forEach((entry, idx) => {
      const row = document.createElement('div');
      const isMe = entry.name.toLowerCase() === myName;
      row.className = `lb-row${isMe ? ' me' : ''}`;

      const valText =
        board === 'today'
          ? `${entry.points} pts · ${entry.elapsedSec}s`
          : `${entry.streak} ${entry.streak === 1 ? 'day' : 'days'}`;

      row.innerHTML = `
        <span class="lb-rank">#${idx + 1}</span>
        <span class="lb-name"></span>
        <span class="lb-val"></span>
      `;
      row.querySelector('.lb-name').textContent = isMe && entry.name !== 'You' ? `${entry.name} (you)` : entry.name;
      row.querySelector('.lb-val').textContent = valText;
      body.appendChild(row);
    });
  }

  function open(board = 'today') {
    modal.classList.remove('hidden');
    loadBoard(board);
  }

  function close() {
    modal.classList.add('hidden');
  }

  closeBtn.addEventListener('click', close);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
  tabToday.addEventListener('click', () => loadBoard('today'));
  tabStreaks.addEventListener('click', () => loadBoard('streak'));

  window.Leaderboard = { open, close };
})();
