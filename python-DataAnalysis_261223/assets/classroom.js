/*
  classroom.js — 블록 잠금과 교사 편집
  ─────────────────────────────────────────────
  · 학생: 로그인 없이 봅니다. 선생님이 잠근 블록은 잠금 화면이 덮습니다.
  · 교사: 아래 막대의 [교사] → Google 로그인 → 블록별 잠금 스위치, 슬라이드 글자 편집.
  · 잠금 상태와 편집 내용은 Firebase Realtime Database에 저장되어 모든 학생 화면에 바로 반영됩니다.
  · config.js의 firebase 값이 비어 있으면 '미리보기 모드'(잠금 없음)로 열립니다.
  수업 페이지는 슬라이드를 넘길 때마다 'slidechange' 이벤트를 보내고,
  맨 아래에서 Classroom.start({...})를 부릅니다.
*/
window.Classroom = (function () {
  const CFG = window.CLASS_CONFIG || {};
  const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const EDITABLE = 'h1,h2,h3,p,li,th,td,.codebox pre,.outbox p,.ans';
  const LOCK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

  let opt = null, mode = 'preview', ref = null, user = null, teacher = false;
  let lessonOpen = false, homeLoaded = false, homeRef = null;
  let locks = {}, edits = {}, cur = { i: 0, c: '0' }, editing = false, panelOpen = false, wipeArmed = false;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hash = s => { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0; return (x >>> 0).toString(36); };
  const configured = () => { const f = CFG.firebase || {}; return !!(f.apiKey && f.databaseURL); };
  const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.dataset.cr = '1'; s.onload = ok; s.onerror = no; document.head.append(s); });

  /* ---------- 잠금 ---------- */
  function lockedFor(c, asStudent) {
    if (!(c in opt.blocks)) return false;
    if (mode === 'preview' || mode === 'offline') return false;
    if (!asStudent && teacher) return false;
    if (mode === 'connecting') return true;
    if (!homeLoaded || !lessonOpen) return true;   // 홈 목록에서 이 차시가 잠김
    return locks[c] !== false;              // 아직 정한 적 없으면 잠금              // 아직 정한 적 없으면 잠금
  }
  function firstOpenSlide() {
    const S = [...document.querySelectorAll('.sl')];
    const k = S.findIndex(s => !lockedFor(s.dataset.c, false));
    return k < 0 ? 0 : k;
  }
  function paintLock() {
    const box = $('cr-lock'); if (!box) return;
    const on = lockedFor(cur.c, false);
    box.classList.toggle('on', on);
    if (on) {
      const wait = mode === 'connecting' || !homeLoaded, whole = !wait && !lessonOpen;
      box.querySelector('h2').textContent = wait ? '잠금 상태를 확인하는 중입니다' : whole ? '이 차시는 아직 열리지 않았어요' : (opt.blocks[cur.c] + '은(는) 아직 잠겨 있어요');
      box.querySelector('p').textContent = wait ? '잠시만 기다려 주세요.' : whole ? '선생님이 차시를 열어 주면 이 화면이 저절로 바뀝니다.' : '선생님이 열어 주면 이 화면이 저절로 바뀝니다. 그동안 앞 블록의 도전 과제를 풀어 보세요.';
      $('cr-back').hidden = whole;
    }
    document.querySelectorAll('#nav .ch').forEach(b => {
      const c = String(b.dataset.c ?? '');
      b.classList.toggle('lk', mode === 'live' && lockedFor(c, true));
    });
  }
  function paintBadge() {
    const b = $('cr-badge'); if (!b) return;
    let t = '', on = true;
    if (mode === 'preview') t = '미리보기 · 잠금 없음';
    else if (mode === 'offline') t = '잠금 서버 연결 안 됨 · 모두 열림';
    else if (teacher) t = '교사 모드' + (editing ? ' · 편집 중' : '');
    else on = false;
    b.textContent = t; b.classList.toggle('on', on); b.classList.toggle('t', teacher);
  }

  /* ---------- 편집 ---------- */
  function tag() {
    document.querySelectorAll('.sl').forEach((sec, i) => {
      let j = 0;
      sec.querySelectorAll(EDITABLE).forEach(el => {
        if (el.closest('button') || el.querySelector(EDITABLE)) return;
        if (el.closest('[data-noedit],.ctlbox,.livecode,.chartbox,.listbox,.bars,.lc,.pane,.cq,table[id]')) return;  // 실습 도구의 바뀌는 글자는 편집 제외
        el.dataset.ek = 's' + i + '-' + (j++);
        el.dataset.eo = hash(el.innerHTML);
        el._orig = el.innerHTML;
        el.addEventListener('input', () => { el.classList.add('cr-dirty'); paintPanel(); });
      });
    });
  }
  function applyEdits() {
    document.querySelectorAll('[data-ek]').forEach(el => {
      if (el.classList.contains('cr-dirty')) return;      // 편집 중인 글자는 건드리지 않음
      const e = edits[el.dataset.ek];
      const want = e && e.o === el.dataset.eo ? e.h : el._orig;
      if (el.innerHTML !== want) el.innerHTML = want;
    });
  }
  function setEditing(on) {
    editing = on;
    document.body.classList.toggle('cr-edit', on);
    document.querySelectorAll('[data-ek]').forEach(el => {
      if (on) el.setAttribute('contenteditable', 'true'); else el.removeAttribute('contenteditable');
    });
    paintBadge(); paintPanel();
  }
  const dirtyEls = () => [...document.querySelectorAll('.cr-dirty')];
  async function saveEdits() {
    const d = dirtyEls(); if (!d.length || !ref) return;
    const up = {};
    d.forEach(el => { up['edits/' + el.dataset.ek] = { h: el.innerHTML, o: el.dataset.eo }; });
    try { await ref.update(up); d.forEach(el => el.classList.remove('cr-dirty')); note('저장했습니다. 학생 화면에도 바로 바뀝니다.'); }
    catch (e) { note('저장하지 못했습니다: ' + e.message); }
  }
  function undoEdits() { dirtyEls().forEach(el => el.classList.remove('cr-dirty')); applyEdits(); paintPanel(); }
  async function wipeEdits() {
    if (!wipeArmed) { wipeArmed = true; paintPanel(); setTimeout(() => { wipeArmed = false; paintPanel(); }, 4000); return; }
    wipeArmed = false;
    try { await ref.child('edits').remove(); dirtyEls().forEach(el => el.classList.remove('cr-dirty')); applyEdits(); note('모든 편집을 지웠습니다.'); }
    catch (e) { note('지우지 못했습니다: ' + e.message); }
  }
  function download() {
    const doc = document.documentElement.cloneNode(true);
    doc.querySelectorAll('#cr-lock,#cr-badge,#cr-panel,#cr-tbtn,script[data-cr]').forEach(n => n.remove());
    doc.querySelectorAll('[data-ek]').forEach(n => { n.removeAttribute('data-ek'); n.removeAttribute('data-eo'); n.removeAttribute('contenteditable'); n.classList.remove('cr-dirty'); if (!n.classList.length) n.removeAttribute('class'); });
    doc.querySelectorAll('.ans').forEach(n => n.setAttribute('hidden', ''));
    doc.querySelectorAll('.rv[data-t]').forEach(n => { n.textContent = n.dataset.t; n.removeAttribute('data-t'); });
    doc.querySelectorAll('.sl.on').forEach(n => n.classList.remove('on'));
    doc.querySelector('body').classList.remove('cr-edit');
    if (!doc.querySelector('body').classList.length) doc.querySelector('body').removeAttribute('class');
    const blob = new Blob(['<!DOCTYPE html>\n' + doc.outerHTML], { type: 'text/html' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (location.pathname.split('/').pop() || 'index.html');
    document.body.append(a); a.click(); a.remove();
    note('편집본을 내려받았습니다. GitHub의 같은 파일에 덮어쓴 뒤 [모든 편집 지우기]를 누르세요.');
  }

  /* ---------- 교사 패널 ---------- */
  let lastNote = '';
  function note(t) { lastNote = t; paintPanel(); }
  function paintPanel() {
    const p = $('cr-panel'); if (!p) return;
    p.classList.toggle('on', panelOpen);
    if (!panelOpen) return;
    let h = '<h3>교사 메뉴<button class="x" type="button" data-a="close" aria-label="닫기">×</button></h3>';
    if (mode === 'preview') {
      h += '<p class="msg">아직 config.js에 Firebase 값을 넣지 않아 <b>미리보기 모드</b>입니다. 잠금은 꺼져 있습니다. README의 순서대로 설정하면 잠금이 켜집니다.</p>';
    } else if (mode === 'connecting') {
      h += '<p class="msg">잠금 서버에 연결하는 중입니다.</p>';
    } else if (mode === 'offline') {
      h += '<p class="msg">잠금 서버(Firebase)에 연결하지 못했습니다. 학교 인터넷에서 www.gstatic.com과 firebaseio.com이 막혀 있지 않은지 확인해 주세요. 그동안 학생 화면은 모두 열려 있습니다.</p>';
    } else if (!user) {
      h += '<p class="who">블록 잠금과 편집은 선생님 Google 계정으로 로그인해야 쓸 수 있습니다.</p><div class="btns"><button class="pri" type="button" data-a="login">Google로 로그인</button></div>';
    } else if (!teacher) {
      h += '<p class="who">' + esc(user.email || '') + '</p><p class="msg">이 계정은 아직 교사로 등록되지 않았습니다. 아래 UID를 Firebase 보안 규칙의 <b>TEACHER_UID</b> 자리에 붙여 넣고 [게시]한 뒤, 이 페이지를 새로 고침하세요.<br><code>' + esc(user.uid) + '</code></p><div class="btns"><button type="button" data-a="logout">로그아웃</button></div>';
    } else {
      h += '<p class="who">' + esc(user.email || '') + ' · 수업 ' + esc(CFG.courseId) + ' / ' + esc(opt.session) + '</p>';
      h += '<h4>차시 열기 (홈 목록)</h4><div class="row"><span>' + esc(opt.session.replace('s', '')) + '차시 전체</span><span class="lab">' + (lessonOpen ? '열림' : '잠김') + '</span><button class="sw" type="button" role="switch" aria-checked="' + lessonOpen + '" aria-label="이 차시 열기" data-a="lesson"></button></div>';
      if (!lessonOpen) h += '<p class="note">차시가 잠겨 있으면 블록을 열어도 학생에게는 표지만 보입니다.</p>';
      h += '<h4>블록 잠금 (켜면 학생에게 열림)</h4>';
      Object.keys(opt.blocks).forEach(c => {
        const open = locks[c] === false;
        h += '<div class="row"><span>' + esc(opt.blocks[c]) + '</span><span class="lab">' + (open ? '열림' : '잠김') + '</span><button class="sw" type="button" role="switch" aria-checked="' + open + '" aria-label="' + esc(opt.blocks[c]) + ' 열기" data-a="tog" data-c="' + c + '"></button></div>';
      });
      h += '<div class="btns"><button type="button" data-a="all-open">모두 열기</button><button type="button" data-a="all-lock">모두 잠그기</button><button type="button" data-a="upto">지금 블록까지 열기</button></div>';
      const n = dirtyEls().length;
      h += '<h4>슬라이드 글자 편집</h4><div class="row"><span>편집 모드</span><button class="sw" type="button" role="switch" aria-checked="' + editing + '" aria-label="편집 모드" data-a="edit"></button></div>';
      h += '<p class="note">점선 상자를 눌러 글자를 고치고 [저장]을 누르면 학생 화면에 바로 반영됩니다.</p>';
      h += '<div class="btns"><button class="pri" type="button" data-a="save"' + (n ? '' : ' disabled') + '>저장 (' + n + ')</button><button type="button" data-a="undo"' + (n ? '' : ' disabled') + '>저장 안 한 변경 취소</button>';
      h += '<button type="button" data-a="download">편집본 HTML 내려받기</button><button type="button" data-a="wipe">' + (wipeArmed ? '한 번 더 누르면 지웁니다' : '모든 편집 지우기') + '</button></div>';
      h += '<div class="btns" style="margin-top:1rem"><button type="button" data-a="logout">로그아웃</button></div>';
    }
    if (mode === 'preview' || mode === 'offline') {
      h += '<h4>이 화면에서만 글자 고치기</h4><div class="row"><span>편집 모드</span><button class="sw" type="button" role="switch" aria-checked="' + editing + '" aria-label="편집 모드" data-a="edit"></button></div><div class="btns"><button type="button" data-a="download">편집본 HTML 내려받기</button></div><p class="note">서버 없이 고친 내용은 저장되지 않으니, 내려받아 GitHub 파일에 덮어씁니다.</p>';
    }
    if (lastNote) h += '<p class="msg" style="background:#e7f5ec;color:#173b2c">' + esc(lastNote) + '</p>';
    p.innerHTML = h;
  }
  async function act(a, el) {
    lastNote = '';
    try {
      if (a === 'close') { panelOpen = false; }
      else if (a === 'login') { await firebase.auth().signInWithPopup(new firebase.auth.GoogleAuthProvider()); }
      else if (a === 'logout') { if (editing) setEditing(false); await firebase.auth().signOut(); }
      else if (a === 'lesson') { await homeRef.child('open/' + opt.session).set(!lessonOpen); }
      else if (a === 'tog') { const c = el.dataset.c; await ref.child('locks/' + c).set(!(locks[c] === false) ? false : true); }
      else if (a === 'all-open' || a === 'all-lock') { const up = {}; Object.keys(opt.blocks).forEach(c => up[c] = a === 'all-lock'); await ref.child('locks').set(up); }
      else if (a === 'upto') { const keys = Object.keys(opt.blocks), k = keys.indexOf(cur.c), up = {}; keys.forEach((c, i) => up[c] = k < 0 ? true : i > k); await ref.child('locks').set(up); }
      else if (a === 'edit') { setEditing(!editing); return; }
      else if (a === 'save') { await saveEdits(); return; }
      else if (a === 'undo') { undoEdits(); return; }
      else if (a === 'wipe') { await wipeEdits(); return; }
      else if (a === 'download') { download(); return; }
    } catch (e) { lastNote = '실패: ' + e.message; }
    paintPanel();
  }

  /* ---------- 연결 ---------- */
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
    ref = firebase.database().ref('courses/' + CFG.courseId + '/' + opt.session);
    ref.child('locks').on('value', s => { clearTimeout(timer); locks = s.val() || {}; mode = 'live'; paint(); }, () => { mode = 'offline'; paint(); });
    homeRef = firebase.database().ref('courses/' + CFG.courseId + '/home');
    homeRef.child('open/' + opt.session).on('value', s => { lessonOpen = s.val() === true; homeLoaded = true; paint(); });
    ref.child('edits').on('value', s => { edits = s.val() || {}; applyEdits(); });
    firebase.auth().onAuthStateChanged(async u => {
      user = u; teacher = false;
      if (u) { try { await ref.child('teacherCheck').set({ uid: u.uid, at: Date.now() }); teacher = true; } catch (e) { teacher = false; } }
      if (!teacher && editing) setEditing(false);
      paint();
    });
  }
  function paint() { paintLock(); paintBadge(); paintPanel(); }

  function start(o) {
    opt = o;
    const stage = $('stage');
    stage.insertAdjacentHTML('beforeend', '<div id="cr-lock" role="status"><div class="ic">' + LOCK_SVG + '</div><h2></h2><p></p><button type="button" id="cr-back">열려 있는 곳으로 가기</button></div><span id="cr-badge"></span>');
    document.body.insertAdjacentHTML('beforeend', '<aside id="cr-panel" aria-label="교사 메뉴"></aside>');
    const full = $('full');
    full.insertAdjacentHTML('beforebegin', '<button id="cr-tbtn" type="button">교사</button>');
    document.querySelectorAll('#nav .ch').forEach(b => {
      const s = document.querySelectorAll('.sl')[+b.dataset.go];
      if (s) b.dataset.c = s.dataset.c;
    });
    $('cr-back').addEventListener('click', () => o.go(firstOpenSlide()));
    $('cr-tbtn').addEventListener('click', () => { panelOpen = !panelOpen; paintPanel(); });
    $('cr-panel').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) act(b.dataset.a, b); });
    document.addEventListener('slidechange', e => { cur = { i: e.detail.i, c: String(e.detail.c) }; paintLock(); });
    tag();
    cur = { i: o.current(), c: String(document.querySelectorAll('.sl')[o.current()].dataset.c) };
    connect();
  }
  return { start };
})();
