/* /login/: log in with Kakao, Naver or Google, sign up on the first visit, and the member's own page.
   The visitor goes to the provider and comes back here with a one-time code; backend/Code.gs turns it into a member.
   Public settings are in login-config.js. Nothing secret belongs in this file. */
(function () {
  'use strict';
  var C = window.LOGIN, HERE = location.origin + '/login/';
  var MEMBER = 'ls_member', TRY = 'ls_login_try', LAST = 'ls_login_last';        // localStorage keys
  var PROVIDERS = {
    kakao: { label: '카카오', url: 'https://kauth.kakao.com/oauth/authorize', pkce: true },
    naver: { label: '네이버', url: 'https://nid.naver.com/oauth2.0/authorize' },
    google: { label: '구글', url: 'https://accounts.google.com/o/oauth2/v2/auth', pkce: true, ask: { scope: 'openid email profile', prompt: 'select_account' } }
  };
  var SAY = {
    cancel: '로그인을 취소했어요. 다시 하시려면 아래 버튼을 눌러 주세요.',
    provider: '로그인이 끝까지 되지 않았어요. 버튼을 다시 눌러 주세요.',
    expired: '시간이 지나 로그인이 풀렸어요. 다시 로그인해 주세요.',
    setup: '이 로그인은 아직 준비하고 있어요. 다른 방법으로 로그인해 주세요.',
    storage: '이 브라우저에는 로그인을 저장할 수 없어요. 사생활 보호 모드를 끄거나 다른 브라우저에서 열어 주세요.',
    trouble: '지금은 연결이 잘 안 돼요. 잠시 뒤 다시 눌러 주세요. 계속 안 되면 카카오톡으로 알려 주세요.',   // anything else
    agree: '필수 항목 세 가지에 모두 동의해 주세요.',
    name: '이름을 적어 주세요.'
  };
  var $ = function (s) { return document.querySelector(s); }, $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var store = {
    get: function (k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* nothing was stored */ } }
  };
  var form = $('#join'), boxes = ['age', 'terms', 'privacy'].map(function (n) { return form.elements[n]; }), ticket = null;

  /* ---- screens ---- */

  function show(view, message) {
    var used = document.activeElement !== document.body;                        // a click brought us here: move the reader along
    $$('[data-view]').forEach(function (s) { s.hidden = s.dataset.view !== view; });
    say(message);
    askLeave(false);
    if (used && view !== 'wait') $('[data-view=' + view + '] h1').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function say(message) { $('#say').hidden = !message; $('#say').textContent = message || ''; }
  function wait(text) { $('#waiting').textContent = text; show('wait'); }
  function askLeave(open) { $('#bye').hidden = !open; $('[data-do=ask]').setAttribute('aria-expanded', open); }

  /** Puts the person's details into the marked places. Text only, so a name can never become markup. */
  function fill(me) {
    var text = { name: me.name, email: me.email, joined: (me.joined || '').replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1년 $2월 $3일'), provider: PROVIDERS[me.provider].label };
    $$('[data-t]').forEach(function (el) { el.textContent = text[el.dataset.t] || ''; });
    $$('[data-if]').forEach(function (el) { el.hidden = !text[el.dataset.if]; });
  }

  function login(code, message) {
    var test = new URLSearchParams(location.search).get('test'), shown = 0;
    // Google refuses to open inside other apps' built-in browsers
    var inApp = /KAKAOTALK|Instagram|NAVER\(inapp|FBAN|FBAV|FB_IAB|; wv\)|\bLine\/|DaumApps/i.test(navigator.userAgent);
    $$('.social button').forEach(function (b) {
      var p = b.dataset.p, on = !!(C.api && C[p] && (C.hold.indexOf(p) < 0 || test === p));
      if (p === 'google') { $('#inapp').hidden = !(on && inApp); on = on && !inApp; }
      b.hidden = !on;
      b.classList.toggle('last', store.get(LAST) === p);
      if (on) shown++;
    });
    $('#soon').hidden = shown > 0 || !$('#inapp').hidden;
    $('#first').hidden = !shown;
    show('login', message || (code && (SAY[code] || SAY.trouble)));
  }

  function member(message) { fill(store.get(MEMBER).me); show('member', message); }

  /* ---- to the provider and back ---- */

  function random() { return encode(crypto.getRandomValues(new Uint8Array(32))); }
  function encode(bytes) { return btoa(String.fromCharCode.apply(null, new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function lock(on) { $$('.social button, .bye button').forEach(function (b) { b.disabled = on; }); }

  function go(p, act) {
    var P = PROVIDERS[p], t = { p: p, act: act, state: random(), verifier: random(), at: Date.now() };
    if (!store.set(TRY, t)) return login('storage');
    lock(true);
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(t.verifier)).then(function (hash) {
      var q = new URLSearchParams(P.ask);
      q.set('response_type', 'code'); q.set('client_id', C[p]); q.set('redirect_uri', HERE); q.set('state', t.state);
      if (P.pkce) { q.set('code_challenge', encode(hash)); q.set('code_challenge_method', 'S256'); }
      location.href = P.url + '?' + q;
    });
  }

  function back(q) {
    var t = store.get(TRY), m = store.get(MEMBER), leaving = t && t.act === 'leave' && m;
    store.del(TRY);
    history.replaceState(null, '', '/login/');                                  // the code must not stay in the address
    if (!t || t.state !== q.get('state') || Date.now() - t.at > 600000) return m ? member() : login('provider');
    if (!q.get('code')) return leaving ? member('탈퇴하지 않았어요.') : login(q.get('error') === 'access_denied' ? 'cancel' : 'provider');
    wait(leaving ? '탈퇴를 처리하고 있어요' : '로그인을 확인하고 있어요');
    call({ a: t.act, p: t.p, code: q.get('code'), verifier: t.verifier, state: t.state, token: leaving ? m.token : undefined }).then(leaving ? left : arrived);
  }

  function arrived(r) {
    if (r.status === 'member') return enter(r);
    if (r.status !== 'new') return login(r.code);
    ticket = r.ticket;
    form.reset();
    form.elements.name.value = r.me.name;
    fill(r.me);
    show('join');
  }

  function enter(r) {
    if (!store.set(MEMBER, { token: r.token, me: r.me })) return login('storage');
    store.set(LAST, r.me.provider);
    member();
  }

  function left(r) {
    var label = PROVIDERS[store.get(MEMBER).me.provider].label;
    if (r.code === 'expired') return forget('expired');
    if (r.code === 'other_account') return member('가입하신 계정과 달라서 탈퇴하지 않았어요. 가입하신 ' + label + ' 계정으로 다시 해 주세요.');
    if (r.status !== 'left') { member('탈퇴가 끝까지 되지 않았어요. 잠시 뒤 다시 해 주세요.'); return refresh(); }
    store.del(LAST);
    forget('', '탈퇴했어요. 회원 정보를 지웠어요.' + (r.unlinked ? '' : ' ' + label + ' 계정의 연결된 서비스 목록에 리빙쇼가 남아 있으면 그곳에서도 지워 주세요.'));
  }

  function forget(code, message) { store.del(MEMBER); login(code, message); }

  /** Fresh details and 30 more days; or out, when the membership is gone. */
  function refresh() {
    call({ a: 'me', token: store.get(MEMBER).token }).then(function (r) {
      if (!store.get(MEMBER)) return;                                           // logged out meanwhile
      if (r.status === 'member') { store.set(MEMBER, { token: r.token, me: r.me }); fill(r.me); }
      else if (r.code === 'expired') forget('expired');
    });
  }

  /** A plain-text body keeps this a "simple" request: Apps Script cannot answer a CORS preflight. */
  function call(body) {
    var stop = new AbortController(), timer = setTimeout(function () { stop.abort(); }, 30000);
    return fetch(C.api, { method: 'POST', body: JSON.stringify(body), credentials: 'omit', signal: stop.signal })
      .then(function (r) { return r.json(); })
      .catch(function () { return { code: 'trouble' }; })
      .then(function (r) { clearTimeout(timer); return r; });
  }

  /* ---- buttons ---- */

  $$('.social button').forEach(function (b) { b.addEventListener('click', function () { go(b.dataset.p, 'login'); }); });

  $('#copy').addEventListener('click', function () {
    var b = this;
    Promise.resolve().then(function () { return navigator.clipboard.writeText(HERE); })
      .then(function () { b.textContent = '복사했어요'; }, function () { b.textContent = HERE.replace('https://', ''); });
  });

  $('#all').addEventListener('change', function () { var on = this.checked; boxes.forEach(function (b) { b.checked = on; }); });
  boxes.forEach(function (b) { b.addEventListener('change', function () { $('#all').checked = boxes.every(function (x) { return x.checked; }); }); });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = form.elements.name, missing = !name.value.trim() ? name : boxes.filter(function (b) { return !b.checked; })[0];
    if (missing) {
      say(SAY[missing === name ? 'name' : 'agree']);
      $('#say').scrollIntoView({ block: 'center' });
      return missing.focus({ preventScroll: true });
    }
    wait('가입하고 있어요');
    call({ a: 'join', ticket: ticket, name: name.value, agree: { age: true, terms: true, privacy: true } }).then(function (r) {
      if (r.status === 'member') enter(r);
      else if (r.code === 'expired') login('expired');
      else show('join', SAY[r.code] || SAY.trouble);                            // the form keeps what was typed
    });
  });

  var actions = {
    restart: function () { login(); },
    logout: function () { forget('', '로그아웃했어요.'); },
    ask: function () { askLeave(true); $('#bye').scrollIntoView({ block: 'nearest' }); },
    stay: function () { askLeave(false); },
    leave: function () { go(store.get(MEMBER).me.provider, 'leave'); }
  };
  $$('[data-do]').forEach(function (b) { b.addEventListener('click', actions[b.dataset.do]); });

  // pressing "back" on the provider's page can bring this page back exactly as it was, buttons off
  window.addEventListener('pageshow', function (e) { if (e.persisted) lock(false); });

  /* ---- start ---- */

  var q = new URLSearchParams(location.search), saved = store.get(MEMBER);
  if (q.has('code') || q.has('error')) back(q);
  else if (saved && saved.token) { member(); refresh(); }
  else login();
})();
