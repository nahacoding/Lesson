/*
  home.js — 차시 목록(index.html)의 차시별 열림 · 잠금
  ─────────────────────────────────────────────
  · 학생: 선생님이 연 차시만 눌러 들어갈 수 있습니다. 잠긴 차시는 🔒 카드로 보입니다.
  · 교사: 오른쪽 위 [교사] → Google 로그인 → 차시마다 열기 스위치.
  · 저장 위치: courses/{courseId}/home/open/{s1..s9} = true(열림) / 없거나 false(잠김)
  · 차시를 잠그면 그 차시 페이지도 표지만 보이고 나머지는 잠깁니다. (classroom.js가 같은 값을 읽음)
  · config.js의 firebase 값이 비었거나 서버에 연결하지 못하면 모두 열린 채로 보입니다.
*/
window.Home = (function () {
  const CFG = window.CLASS_CONFIG || {};
  const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
  let P = [], render = null, mode = 'preview', ref = null, user = null, teacher = false, open = {}, panelOpen = false, lastNote = '';
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const configured = () => { const f = CFG.firebase || {}; return !!(f.apiKey && f.databaseURL); };
  const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
  const lessons = () => P.flatMap(p => p.L).filter(l => l.u);
  const key = l => 's' + l.n;

  // 학생에게 이 차시가 열려 있나?
  function isOpen(l) {
    if (!l.u) return false;
    if (mode === 'preview' || mode === 'offline') return true;
    if (mode === 'connecting') return false;
    return open[key(l)] === true;
  }

  function paint() { render({ isOpen, teacher, mode }); paintBadge(); paintPanel(); }
  function paintBadge() {
    const b = $('hm-badge'); if (!b) return;
    let t = '';
    if (mode === 'preview') t = '미리보기 · 잠금 없음';
    else if (mode === 'offline') t = '잠금 서버 연결 안 됨 · 모두 열림';
    else if (mode === 'connecting') t = '열린 차시 확인 중…';
    else if (teacher) t = '교사 모드 · 잠긴 차시도 들어갈 수 있음';
    b.textContent = t; b.hidden = !t; b.classList.toggle('t', teacher);
  }
  function note(t) { lastNote = t; paintPanel(); }
  function paintPanel() {
    const p = $('cr-panel'); if (!p) return;
    p.classList.toggle('on', panelOpen);
    if (!panelOpen) return;
    let h = '<h3>교사 메뉴<button class="x" type="button" data-a="close" aria-label="닫기">×</button></h3>';
    if (mode === 'preview') h += '<p class="msg">config.js에 Firebase 값이 없어 <b>미리보기 모드</b>입니다. 모든 차시가 열려 보입니다.</p>';
    else if (mode === 'connecting') h += '<p class="msg">잠금 서버에 연결하는 중입니다.</p>';
    else if (mode === 'offline') h += '<p class="msg">잠금 서버(Firebase)에 연결하지 못했습니다. 그동안 학생 화면은 모두 열려 있습니다.</p>';
    else if (!user) h += '<p class="who">차시 열기 · 잠그기는 선생님 Google 계정으로 로그인해야 쓸 수 있습니다.</p><div class="btns"><button class="pri" type="button" data-a="login">Google로 로그인</button></div>';
    else if (!teacher) h += '<p class="who">' + esc(user.email || '') + '</p><p class="msg">이 계정은 교사로 등록되지 않았습니다. Firebase 보안 규칙의 TEACHER_UID를 확인해 주세요.<br><code>' + esc(user.uid) + '</code></p><div class="btns"><button type="button" data-a="logout">로그아웃</button></div>';
    else {
      h += '<p class="who">' + esc(user.email || '') + ' · 수업 ' + esc(CFG.courseId) + '</p><h4>차시 열기 (켜면 학생에게 열림)</h4>';
      lessons().forEach(l => {
        const on = open[key(l)] === true;
        h += '<div class="row"><span>' + l.n + '차시 · ' + esc(l.b) + '</span><span class="lab">' + (on ? '열림' : '잠김') + '</span><button class="sw" type="button" role="switch" aria-checked="' + on + '" aria-label="' + l.n + '차시 열기" data-a="tog" data-k="' + key(l) + '"></button></div>';
      });
      h += '<div class="btns"><button type="button" data-a="all-open">모두 열기</button><button type="button" data-a="all-lock">모두 잠그기</button></div>';
      h += '<p class="note">차시를 열어도 그 안의 블록 잠금은 따로입니다. 수업 페이지의 [교사] 메뉴에서 블록을 엽니다.</p>';
      h += '<div class="btns" style="margin-top:1rem"><button type="button" data-a="logout">로그아웃</button></div>';
    }
    if (lastNote) h += '<p class="msg" style="background:#e7f5ec;color:#173b2c">' + esc(lastNote) + '</p>';
    p.innerHTML = h;
  }
  async function act(a, el) {
    lastNote = '';
    try {
      if (a === 'close') panelOpen = false;
      else if (a === 'login') await firebase.auth().signInWithPopup(new firebase.auth.GoogleAuthProvider());
      else if (a === 'logout') await firebase.auth().signOut();
      else if (a === 'tog') { const k = el.dataset.k; await ref.child('open/' + k).set(open[k] !== true); }
      else if (a === 'all-open' || a === 'all-lock') { const up = {}; lessons().forEach(l => up[key(l)] = a === 'all-open'); await ref.child('open').set(up); }
    } catch (e) { lastNote = '실패: ' + e.message; }
    paintPanel();
  }

  async function connect() {
    if (!configured()) { mode = 'preview'; paint(); return; }
    mode = 'connecting'; paint();
    try {
      await load(FB + 'firebase-app-compat.js');
      await load(FB + 'firebase-auth-compat.js');
      await load(FB + 'firebase-database-compat.js');
    } catch (e) { mode = 'offline'; paint(); return; }
    const timer = setTimeout(() => { if (mode === 'connecting') { mode = 'offline'; paint(); } }, 12000);
    firebase.initializeApp(CFG.firebase);
    ref = firebase.database().ref('courses/' + CFG.courseId + '/home');
    ref.child('open').on('value', s => { clearTimeout(timer); open = s.val() || {}; mode = 'live'; paint(); }, () => { mode = 'offline'; paint(); });
    firebase.auth().onAuthStateChanged(async u => {
      user = u; teacher = false;
      if (u) { try { await ref.child('teacherCheck').set({ uid: u.uid, at: Date.now() }); teacher = true; } catch (e) { teacher = false; } }
      paint();
    });
  }

  function start(o) {
    P = o.lessons; render = o.render;
    document.body.insertAdjacentHTML('beforeend', '<aside id="cr-panel" aria-label="교사 메뉴"></aside>');
    $('hm-tbtn').addEventListener('click', () => { panelOpen = !panelOpen; paintPanel(); });
    $('cr-panel').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) act(b.dataset.a, b); });
    connect();
  }
  return { start };
})();
