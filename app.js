/* Urban Giveaway — мини-апп, этап 2 (без сборки, чистый JS).
 * Экран 1: hero, название, приз, счётчик, подписка, «Я не бот», «Участвовать» (таймера нет — время итогов секрет).
 * Экран 2: «Твоя удача» + задания.
 * Все данные — с нашего API, каждый запрос подписан initData (проверяется на сервере).
 * Текст из API выводится только через textContent. */
(function () {
  'use strict';

  // ═════════════ НАСТРОЙКИ ОФОРМЛЕНИЯ ═════════════
  // Свои стикеры: WebP с прозрачностью в assets/icons/ (исходники PNG — assets/custom/).
  // Заменить стикер — положить новый WebP с тем же именем.
  var STICKER_DIR = 'assets/icons/';
  var STICKERS = {
    join: 'join.webp',          // кнопка «Участвовать», праздник после входа
    hero: 'join.webp',          // запасной hero, если не загрузился hero.webp
    confetti: 'join.webp',      // всплывает после «Участвовать»
    sub: 'sub.webp',            // строка обязательной подписки
    invite: 'invite.webp',      // пригласить друга
    boost: 'boost.webp',        // буст канала
    share: 'share.webp',        // переслать пост
    reaction: 'reaction.webp',  // реакция
    notify: 'bell.webp',        // уведомления
    premium: 'premium.webp',    // Telegram Premium
    tiktok: 'tiktok.webp',      // TikTok
    sponsor: 'sponsor.webp',    // спонсорские каналы
    notsub: 'notsub.webp',      // экран «не подписан»
    ended: 'ended.webp',        // экран «розыгрыш завершён»
    error: 'error.webp'         // экран ошибки
  };
  var STICKER_SIZE = { join: 512, hero: 512, confetti: 512 };   // остальные 256×256
  // Hero-арт экрана 1. Заменить — положить новый файл с тем же именем (лучше 4:3, ≤200 КБ).
  // Если файла нет или он не загрузился, показывается запасной hero, собранный кодом.
  var HERO_FILE = 'assets/hero.webp';
  var HERO_RATIO = '1448 / 1086';
  var C = { bg: '#0b0614', violet: '#7c3aed', neon: '#a855f7', magenta: '#e879f9', cyan: '#22d3ee' };

  var ICON = {
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    gift: '<svg viewBox="0 0 48 48" fill="none"><defs><linearGradient id="gg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e879f9"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs><rect x="7" y="19" width="34" height="23" rx="5" fill="url(#gg)" opacity=".9"/><rect x="4" y="12" width="40" height="10" rx="4" fill="#a855f7"/><rect x="21" y="12" width="6" height="30" fill="#22d3ee" opacity=".85"/><path d="M24 12c-3-7-11-7-11-2s8 2 11 2zm0 0c3-7 11-7 11-2s-8 2-11 2z" stroke="#22d3ee" stroke-width="2.5" fill="none"/></svg>',
    spark: '<svg viewBox="0 0 24 24"><path d="M12 0c.8 6.5 5.5 11.2 12 12-6.5.8-11.2 5.5-12 12-.8-6.5-5.5-11.2-12-12C6.5 11.2 11.2 6.5 12 0z" fill="#f5d0fe"/></svg>',
    sparkCyan: '<svg viewBox="0 0 24 24"><path d="M12 0c.8 6.5 5.5 11.2 12 12-6.5.8-11.2 5.5-12 12-.8-6.5-5.5-11.2-12-12C6.5 11.2 11.2 6.5 12 0z" fill="#22d3ee"/></svg>'
  };

  var tg = window.Telegram && window.Telegram.WebApp;
  var root = document.getElementById('app');
  var toastEl = document.getElementById('toast');
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var state = {
    gw: '', g: null, me: null, subscribed: null, boosts: [],
    offset: 0, screen: 'loading', human: false, busy: false,
    shownLuck: 0, heroBroken: false, checking: false, lastCheck: 0
  };

  // ═════════════ помощники ═════════════
  function el(tag, props) {
    var node = document.createElement(tag);
    props = props || {};
    Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === 'text') node.textContent = v;
      else if (k === 'class') node.className = v;
      else if (k === 'html') node.innerHTML = v;          // только для констант ICON
      else if (k === 'on') Object.keys(v).forEach(function (e) { node.addEventListener(e, v[e]); });
      else if (k === 'style') node.setAttribute('style', v);
      else if (k === 'disabled') node.disabled = !!v;
      else node.setAttribute(k, v);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false) continue;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return node;
  }
  function plural(n, f) {
    n = Math.abs(n) % 100; var n1 = n % 10;
    if (n > 10 && n < 20) return f[2]; if (n1 > 1 && n1 < 5) return f[1]; if (n1 === 1) return f[0]; return f[2];
  }
  function now() { return Date.now() / 1000 + state.offset; }
  function haptic(kind) {
    try {
      var h = tg.HapticFeedback;
      if (kind === 'success' || kind === 'error' || kind === 'warning') h.notificationOccurred(kind);
      else h.impactOccurred(kind || 'light');
    } catch (e) { /* не везде есть */ }
  }
  var toastTimer;
  function toast(msg, good) {
    if (!msg) return;
    toastEl.textContent = msg;
    toastEl.className = 'toast' + (good ? ' good' : '');
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 2800);
  }
  function openUrl(url) {
    if (!url) return;
    try {
      if (/^https:\/\/t\.me\//.test(url)) tg.openTelegramLink(url);
      else tg.openLink(url);
    } catch (e) { window.open(url, '_blank'); }
  }
  // API_BASE из config.js: '' — тот же сайт; на GitHub Pages — адрес бота (ngrok)
  var API_BASE = String(window.API_BASE || '').replace(/\/+$/, '');
  function api(path, body) {
    // ngrok-skip-browser-warning — чтобы ngrok не подсовывал страницу «Visit Site» вместо ответа API
    var headers = { 'X-Telegram-Init-Data': tg.initData, 'ngrok-skip-browser-warning': '1' };
    if (body) headers['Content-Type'] = 'application/json';
    return fetch(API_BASE + path, { method: body ? 'POST' : 'GET', headers: headers, mode: 'cors', credentials: 'omit',
                                    body: body ? JSON.stringify(body) : undefined })
      .then(function (r) {
        return r.json().catch(function () { return { ok: false, message: 'Ошибка сервера' }; })
          .then(function (d) { d.httpStatus = r.status; if (d.server_time) state.offset = d.server_time - Date.now() / 1000; return d; });
      })
      .catch(function () { return { ok: false, message: 'Нет связи с сервером' }; });
  }
  function q() { return '?gw=' + encodeURIComponent(state.gw || ''); }

  // ═════════════ стикеры ═════════════
  // Квадратная картинка с заданным размером — место под неё занято сразу, ничего не «прыгает»
  function sticker(key, opts) {
    opts = opts || {};
    var file = STICKERS[key];
    if (!file) return null;
    var n = STICKER_SIZE[key] || 256;
    var img = el('img', { class: 'stk', src: STICKER_DIR + file, alt: '', width: n, height: n, decoding: 'async',
                          loading: opts.eager === false ? 'lazy' : 'eager' });
    img.addEventListener('error', function () { img.style.visibility = 'hidden'; });   // нет файла — пустое место, без «битой» иконки
    return img;
  }
  // Карточка-сообщение со своим стикером: notsub / ended / error / победа
  function notice(key, title, text, extra) {
    return el('div', { class: 'notice glass' + (extra ? ' ' + extra : '') },
      el('div', { class: 'notice-art' }, sticker(key)),
      el('div', { class: 'big', text: title }), text ? el('div', { class: 'muted', text: text }) : null);
  }

  // ═════════════ hero ═════════════
  // Арт целиком по ширине (без обрезки), низ растворяется маской в фон страницы
  function hero() {
    if (state.heroBroken) return codeHero();
    var img = el('img', { class: 'hero-art', src: HERO_FILE, alt: '', decoding: 'async', fetchpriority: 'high',
                          style: 'aspect-ratio:' + HERO_RATIO });
    var box = el('div', { class: 'hero hero-image', 'aria-hidden': 'true' }, img);
    var shown = function () { img.classList.add('loaded'); };     // плавно проявляем, когда загрузился
    if (img.complete && img.naturalWidth) shown(); else img.addEventListener('load', shown);
    img.addEventListener('error', function () {
      state.heroBroken = true;
      var caption = box.nextElementSibling;
      if (caption) caption.classList.remove('on-art');
      if (box.parentNode) box.replaceWith(codeHero());
    });
    return box;
  }
  // Запасной hero: стикер на неоновом фоне, парящие подарки и звёзды
  function codeHero() {
    return el('div', { class: 'hero', 'aria-hidden': 'true' },
      el('div', { class: 'hero-ring r2' }), el('div', { class: 'hero-ring r1' }), el('div', { class: 'hero-glow' }),
      el('div', { class: 'deco d1', html: ICON.gift }),
      el('div', { class: 'deco d2', html: ICON.gift, style: 'transform:rotate(14deg)' }),
      el('div', { class: 'deco d3', html: ICON.gift }),
      el('div', { class: 'deco s1', html: ICON.spark }),
      el('div', { class: 'deco s2', html: ICON.sparkCyan }),
      el('div', { class: 'deco s3', html: ICON.spark }),
      el('div', { class: 'hero-sticker' }, sticker('hero', { eager: true })));
  }
  // ═════════════ экраны ═════════════
  function swap(build) {
    var old = root.firstElementChild;
    var next = build();
    if (old && !REDUCED && old.classList.contains('screen') && !old.classList.contains('skeleton')) {
      old.classList.add('leaving');
      setTimeout(function () { root.textContent = ''; root.appendChild(next); window.scrollTo(0, 0); }, 280);
    } else {
      root.textContent = '';
      root.appendChild(next);
    }
  }

  // Экран ошибки (не открылось, нет связи, открыли не из Telegram)
  function screenMessage(title, text) {
    state.screen = 'error';
    swap(function () {
      return el('div', { class: 'screen screen-msg' }, notice('error', title, text, 'notice-xl'));
    });
  }

  // «Не подписан»: после неудачной попытки участвовать и на экране удачи, если подписка пропала
  function notsubNotice(withButton) {
    var n = notice('notsub', 'Ты не подписан', 'Подпишись на «' + (state.g.channel.title || 'канал') +
                   '» — без подписки участие не засчитывается.', 'notsub');
    if (withButton) n.appendChild(el('button', { class: 'btn btn-primary notice-btn', text: 'Подписаться',
      on: { click: function () { haptic('light'); openUrl(state.g.channel.url); } } }));
    return n;
  }

  // Маленький счётчик участников. Время итогов — секрет: таймера нет нигде.
  function peopleChip() {
    var n = state.g.participants;
    return el('span', { class: 'chip people' }, el('b', { text: String(n) }),
      ' ' + plural(n, ['участник', 'участника', 'участников']));
  }

  function subscribeRow() {
    var ch = state.g.channel;
    var right;
    if (state.subscribed) {
      right = el('span', { class: 'ok-pill' }, el('span', { html: ICON.check, style: 'display:inline-flex;width:18px;height:18px' }), 'Подписан');
    } else {
      right = el('button', { class: 'btn btn-primary', text: 'Подписаться',
                             on: { click: function () { haptic('light'); openUrl(ch.url); } } });
    }
    return el('div', { class: 'row-card glass', id: 'sub-row' },
      el('div', { class: 'ch-ava' }, sticker('sub')),
      el('div', { class: 'grow' }, el('div', { class: 't', text: ch.title }),
        el('div', { class: 's', text: 'Обязательная подписка' })),
      right);
  }

  function renderJoin() {
    var g = state.g;
    state.screen = 'join';
    swap(function () {
      var prize = !g.prize_name ? null                  // приза нет — строку не показываем
        : g.prize_url
        ? el('a', { class: 'prize', href: g.prize_url, on: { click: function (e) { e.preventDefault(); openUrl(g.prize_url); } } },
            '🎁', el('span', { text: g.prize_name }), el('b', { class: 'arrow', text: '↗' }))
        : el('div', { class: 'prize' }, '🎁', el('span', { text: g.prize_name }));

      var input = el('input', { type: 'checkbox', id: 'human' });
      input.checked = state.human;
      input.addEventListener('change', function () {
        state.human = input.checked; haptic('light');
        document.getElementById('cta').disabled = state.busy;
      });
      var human = el('label', { class: 'human glass', for: 'human', id: 'human-row' },
        input, el('span', { class: 'box', html: ICON.check }), el('span', { class: 'label', text: 'Я не бот' }));

      var cta = el('button', { class: 'btn btn-primary btn-cta', id: 'cta', disabled: state.busy, on: { click: join } },
        el('span', { class: 'cta-art' }, sticker('join')),
        el('span', { class: 'cta-label', text: state.busy ? 'Проверяем…' : 'Участвовать' }));

      var body = [hero(),
        el('div', { class: 'intro' + (state.heroBroken ? '' : ' on-art') },      // подпись — на затемнении арта
          el('span', { class: 'eyebrow', text: 'Розыгрыш' }), el('h1', { text: g.title }), prize,
          el('div', { class: 'people-row' }, peopleChip()))];
      if (g.status === 'running') {
        body.push(state.notsub ? notsubNotice() : null, subscribeRow(), human, cta,
          el('div', { class: 'footnote', text: 'Победителей: ' + g.winners_count + ' · выбор случайный, шанс зависит от удачи' }));
      } else {
        body.push(finishedNotice());
      }
      return el.apply(null, ['div', { class: 'screen' }].concat(body));
    });
  }

  function finishedNotice() {
    var g = state.g, me = state.me;
    var title = me.is_winner ? '🏆 Ты победил!' : (g.status === 'finished' ? 'Розыгрыш завершён'
      : g.status === 'cancelled' ? 'Розыгрыш отменён' : 'Подводим итоги…');
    var text = me.is_winner ? 'Администратор свяжется с тобой.'
      : (g.winners && g.winners.length ? 'Победители: ' + g.winners.join(', ') : 'Скоро здесь появятся победители.');
    if (g.status === 'cancelled' && !me.is_winner) text = 'Итогов не будет.';
    return notice(me.is_winner ? 'join' : 'ended', title, text, 'ended');
  }

  function renderLuck(fromLuck) {
    var g = state.g, me = state.me;
    state.screen = 'luck';
    swap(function () {
      var subChip = state.subscribed === false
        ? el('button', { class: 'chip', on: { click: function () { openUrl(g.channel.url); } } }, 'Подписка: ', el('b', { text: 'нет — подписаться' }))
        : el('span', { class: 'chip ok' }, el('span', { html: ICON.check, style: 'display:inline-flex;width:14px;height:14px' }),
            el('span', { text: g.channel.title }));
      var luckValue = el('div', { class: 'value', id: 'luck-value', text: (fromLuck != null ? fromLuck : me.luck) + '%' });
      var list = el('div', { id: 'tasks' });
      var screen = el('div', { class: 'screen' },
        el('div', { class: 'topbar' }, subChip, peopleChip()),
        el('div', { class: 'luck' },
          el('div', { class: 'label', text: 'Твоя удача' }), luckValue,
          el('div', { class: 'sub', id: 'luck-sub' })),
        g.status === 'running' ? null : finishedNotice(),
        g.status === 'running' && state.subscribed === false ? notsubNotice(true) : null,
        el('div', { class: 'section-title' }, el('h2', { text: 'Повысь удачу' })),
        list);
      fillTasks(list);
      return screen;
    });
    state.shownLuck = fromLuck != null ? fromLuck : me.luck;
    setTimeout(function () {
      updateLuckSub();
      if (fromLuck != null && fromLuck !== me.luck) animateLuck(fromLuck, me.luck);
      tickReady();
    }, REDUCED ? 0 : 320);
  }

  function updateLuckSub() {
    var sub = document.getElementById('luck-sub');
    if (!sub) return;
    var w = (state.me.luck / 100).toFixed(2).replace(/\.?0+$/, '');
    sub.textContent = '';
    sub.appendChild(document.createTextNode('вес в розыгрыше '));
    sub.appendChild(el('b', { text: '×' + w }));
    sub.appendChild(document.createTextNode(' · база 100%'));
  }

  // ═════════════ задания ═════════════
  function fillTasks(list) {
    list.textContent = '';
    state.boosts.forEach(function (it, i) { list.appendChild(taskCard(it, i)); });
  }
  function refreshTasks() {
    var list = document.getElementById('tasks');
    if (!list) return;
    list.textContent = '';
    state.boosts.forEach(function (it) {
      var c = taskCard(it, 0);
      c.style.animation = 'none';
      list.appendChild(c);
    });
  }

  function taskIcon(it) {
    var s = sticker(it.icon, { eager: true });     // экран 2 — на первую загрузку не влияет
    var box = el('div', { class: 'icon' });
    if (s) box.appendChild(s);
    else box.appendChild(sticker('join'));      // задание без своего стикера — общий стикер вместо звёздочки
    if (it.state === 'done') box.appendChild(el('span', { class: 'check', html: ICON.check }));
    return box;
  }

  function taskCard(it, i) {
    var cls = 'task glass' + (it.state === 'done' ? ' done' : '') +
              (it.state === 'locked' || it.state === 'unavailable' ? ' muted' : '');
    var card = el('div', { class: cls, 'data-boost': it.boost + ':' + it.ref,
                           style: '--d:' + (REDUCED ? 0 : i * 0.06) + 's;--fd:' + (-i * 0.7) + 's' });
    var body = el('div', { class: 'body' }, el('div', { class: 'title', text: it.title }),
      it.desc ? el('div', { class: 'desc', text: it.desc }) : null);
    if (it.kind === 'invite' && it.progress) {          // «3/20» → «3 из 20 друзей» (только у «Пригласи друга»)
      var p = it.progress.split('/'), cur = +p[0] || 0, max = +p[1] || 20;
      var meta = cur + ' из ' + max + ' ' + plural(max, ['друга', 'друзей', 'друзей']) + ' · +' + it.percent + '% за каждого';
      body.appendChild(el('div', { class: 'meta', text: meta }));
      body.appendChild(el('div', { class: 'progress' }, el('i', { style: 'width:' + Math.min(100, 100 * cur / max) + '%' })));
    }
    card.appendChild(taskIcon(it));
    card.appendChild(body);
    card.appendChild(el('span', { class: 'badge', text: (it.state === 'done' ? '✓ ' : '') + '+' + it.percent + '%' }));

    var actions = el('div', { class: 'actions' });
    if (it.state === 'available') {
      if (it.kind === 'invite') {
        card.appendChild(el('div', { class: 'linkbox', text: it.link }));
        actions.appendChild(el('button', { class: 'btn btn-primary', text: 'Пригласить',
          on: { click: function () { haptic('medium'); openUrl(it.share_url); } } }));
        actions.appendChild(el('button', { class: 'btn btn-ghost', text: 'Копировать',
          on: { click: function () { copy(it.link); } } }));
      } else if (it.kind === 'honor' || it.kind === 'verify') {
        var opened = it.ready_at != null;
        actions.appendChild(el('button', { class: 'btn ' + (opened ? 'btn-ghost' : 'btn-primary'), text: it.url_label || 'Открыть',
          on: { click: function () { doOpen(it); } } }));
        if (opened || it.kind === 'verify') {
          var label = it.kind === 'verify' ? 'Проверить' : 'Я сделал';
          var done = el('button', { class: 'btn ' + (opened ? 'btn-primary' : 'btn-ghost'), text: label,
                                    'data-ready': it.kind === 'honor' && opened ? String(it.ready_at) : null,
                                    'data-label': label, on: { click: function () { claim(it); } } });
          actions.appendChild(done);
        }
      }
    }
    card.appendChild(actions);
    return card;
  }

  function copy(text) {
    var ok = function () { haptic('success'); toast('Ссылка скопирована', true); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, function () { toast(text); });
    else toast(text);
  }

  function doOpen(it) {
    haptic('medium');
    openUrl(it.url);                                   // открываем сразу, чтобы не потерять жест пользователя
    api('/api/boosts/open', { gw: state.gw, boost: it.boost, ref: it.ref }).then(function (d) {
      if (d.ok) { it.ready_at = d.ready_at; refreshTasks(); tickReady(); }
    });
  }

  function claim(it) {
    if (state.busy) return;
    state.busy = true;
    haptic('medium');
    var before = state.me.luck;
    api('/api/boosts/claim', { gw: state.gw, boost: it.boost, ref: it.ref }).then(function (d) {
      state.busy = false;
      if (d.boosts) state.boosts = d.boosts;
      if (typeof d.luck === 'number') state.me.luck = d.luck;
      if (d.ok) {
        celebrate([{ boost: it.boost, ref: it.ref, percent: d.added || (d.luck - before), title: it.title }], before);
      } else {
        haptic('error');
        toast(d.message);
        refreshTasks();
      }
    });
  }

  // ═════════════ удача: счётчик и праздник ═════════════
  function animateLuck(from, to) {
    var node = document.getElementById('luck-value');
    if (!node) return;
    state.shownLuck = to;
    if (REDUCED || from === to) { node.textContent = to + '%'; updateLuckSub(); return; }
    var t0 = performance.now(), dur = 900 + Math.min(900, Math.abs(to - from) * 4), done = false;
    var finish = function () {
      if (done) return;
      done = true;
      node.textContent = to + '%';
      node.classList.remove('pop'); void node.offsetWidth; node.classList.add('pop');
      updateLuckSub();
    };
    (function step(t) {
      if (done) return;
      // метка rAF бывает чуть раньше t0 — без ограничения снизу счётчик улетал в минус
      var k = Math.max(0, Math.min(1, (t - t0) / dur)), e = 1 - Math.pow(1 - k, 3);
      node.textContent = Math.round(from + (to - from) * e) + '%';
      if (k < 1) requestAnimationFrame(step); else finish();
    })(t0);
    setTimeout(finish, dur + 200);        // страховка: свёрнутая вкладка не крутит rAF
  }

  function celebrate(granted, before) {
    var total = granted.reduce(function (s, x) { return s + (x.percent || 0); }, 0);
    refreshTasks();
    granted.forEach(function (x) {
      var card = document.querySelector('[data-boost="' + x.boost + ':' + (x.ref || '') + '"]') ||
                 document.querySelector('[data-boost^="' + x.boost + ':"]');
      if (card) { card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash'); }
    });
    haptic('success');
    toast(granted.length === 1 ? (granted[0].title + ': +' + granted[0].percent + '% удачи')
                               : ('Задания засчитаны: +' + total + '% удачи'), true);
    var luckBox = document.querySelector('.luck');
    if (luckBox && total > 0 && !REDUCED) {
      var g = el('div', { class: 'gain', text: '+' + total + '%' });
      luckBox.appendChild(g);
      setTimeout(function () { g.remove(); }, 1500);
    }
    animateLuck(before, state.me.luck);
    confetti(total >= 50 ? 70 : 36, false);
  }

  // ═════════════ конфетти (canvas, лёгкое) ═════════════
  function confetti(count, withSticker) {
    if (withSticker && STICKERS.confetti) {
      var s = el('div', { class: 'burst-sticker' }, sticker('confetti', { eager: true }));
      document.body.appendChild(s);
      setTimeout(function () { s.remove(); }, 2000);
    }
    if (REDUCED) return;
    var cv = document.getElementById('confetti'), ctx = cv.getContext('2d');
    var dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var colors = [C.violet, C.neon, C.magenta, C.cyan, '#f5d0fe'];
    var parts = [];
    for (var i = 0; i < count; i++) {
      var a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9, v = 7 + Math.random() * 8;
      parts.push({ x: W / 2 + (Math.random() - 0.5) * 60, y: H * 0.42, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
                   w: 5 + Math.random() * 6, h: 8 + Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
                   c: colors[i % colors.length], round: Math.random() < 0.3 });
    }
    var t0 = performance.now();
    (function frame(t) {
      var life = (t - t0) / 2200;
      ctx.clearRect(0, 0, W, H);
      parts.forEach(function (p) {
        p.vy += 0.28; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.globalAlpha = Math.max(0, 1 - life); ctx.translate(p.x, p.y); ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.w / 2, 0, 6.29); ctx.fill(); }
        else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });
      if (life < 1) requestAnimationFrame(frame); else ctx.clearRect(0, 0, W, H);
    })(t0);
  }

  // ═════════════ действия ═════════════
  function join() {
    if (state.busy) return;
    if (!state.human) {
      haptic('warning');
      var row = document.getElementById('human-row');
      if (row) { row.classList.remove('shake'); void row.offsetWidth; row.classList.add('shake'); }
      toast('Отметь «Я не бот»');
      return;
    }
    state.busy = true;
    haptic('heavy');
    var cta = document.getElementById('cta');
    var setCta = function (busy) {
      if (!cta) return;
      cta.disabled = busy;
      cta.querySelector('.cta-label').textContent = busy ? 'Проверяем…' : 'Участвовать';
    };
    setCta(true);
    api('/api/join', { gw: state.gw, human: true }).then(function (d) {
      state.busy = false;
      if (d.ok) {
        state.me = d.me;
        state.subscribed = true; state.notsub = false;
        haptic('success');
        confetti(130, true);
        return api('/api/boosts' + q()).then(function (b) {
          if (b.ok) { state.boosts = b.boosts; state.me.luck = b.luck; }
          renderLuck(0);
          if (d.granted && d.granted.length) setTimeout(function () { celebrate(d.granted, 100); }, 1600);
        });
      }
      haptic('error');
      setCta(false);
      if (d.error === 'not_subscribed') {
        state.subscribed = false;
        var sub = document.getElementById('sub-row');
        if (sub) {
          if (!state.notsub) sub.parentNode.insertBefore(notsubNotice(), sub);   // экран «не подписан»
          sub.replaceWith(subscribeRow()); sub = document.getElementById('sub-row'); sub.classList.add('shake');
        }
        state.notsub = true;
        return;
      }
      toast(d.message);
    });
  }

  // вернулся в апп (например, после подписки или буста) — перепроверяем сами
  function recheck() {
    if (state.checking || Date.now() - state.lastCheck < 1500 || !state.g) return;
    state.checking = true; state.lastCheck = Date.now();
    if (state.screen === 'join') {
      api('/api/giveaway' + q()).then(function (d) {
        state.checking = false;
        if (!d.ok) return;
        var was = state.subscribed;
        state.g = d.giveaway; state.me = d.me; state.subscribed = d.subscribed;
        var sub = document.getElementById('sub-row');
        if (sub) sub.replaceWith(subscribeRow());
        if (d.subscribed && state.notsub) {
          state.notsub = false;
          var ns = document.querySelector('.notice.notsub');
          if (ns) ns.remove();
        }
        if (!was && d.subscribed) { haptic('success'); toast('Подписка есть ✓', true); }
      });
      return;
    }
    if (state.screen !== 'luck') { state.checking = false; return; }
    var before = state.me.luck;
    api('/api/boosts/check', { gw: state.gw }).then(function (d) {
      state.checking = false;
      if (!d.ok) return;
      state.boosts = d.boosts; state.me.luck = d.luck;
      if (d.subscribed != null && d.subscribed !== state.subscribed) { state.subscribed = d.subscribed; renderLuck(); return; }
      if (d.granted && d.granted.length) celebrate(d.granted, before);
      else refreshTasks();
    });
  }

  // ═════════════ «Я сделал · 5»: отсчёт 6 секунд после открытия ссылки задания ═════════════
  // (времени окончания розыгрыша в мини-аппе нет — оно секрет)
  function tickReady() {
    var ready = document.querySelectorAll('[data-ready]');
    for (var j = 0; j < ready.length; j++) {
      var b = ready[j], wait = Math.ceil(+b.getAttribute('data-ready') - now());
      b.disabled = wait > 0;
      b.textContent = b.getAttribute('data-label') + (wait > 0 ? ' · ' + wait : '');
    }
  }

  // ═════════════ запуск ═════════════
  function setupTelegram() {
    tg.ready();
    try { tg.expand(); } catch (e) {}
    var v = function (x) { try { return tg.isVersionAtLeast(x); } catch (e) { return false; } };
    try { if (v('6.1')) { tg.setHeaderColor(C.bg); tg.setBackgroundColor(C.bg); } } catch (e) {}
    try { if (v('7.10')) tg.setBottomBarColor(C.bg); } catch (e) {}
    try { if (v('7.7')) tg.disableVerticalSwipes(); } catch (e) {}
  }

  function load() {
    return api('/api/giveaway' + q()).then(function (d) {
      if (!d.ok) { screenMessage('Не получилось открыть', d.message || 'Попробуй ещё раз'); return; }
      state.g = d.giveaway; state.me = d.me; state.gw = d.giveaway.id; state.subscribed = d.subscribed;
      if (!d.me.joined) { renderJoin(); return; }
      var before = d.me.luck;
      return api('/api/boosts/check', { gw: state.gw }).then(function (c) {
        if (c.ok) { state.boosts = c.boosts; state.me.luck = c.luck; if (c.subscribed != null) state.subscribed = c.subscribed; }
        else return api('/api/boosts' + q()).then(function (b) { if (b.ok) { state.boosts = b.boosts; state.me.luck = b.luck; } renderLuck(); });
        renderLuck(before);
        if (c.granted && c.granted.length) setTimeout(function () { celebrate(c.granted, before); }, 700);
      });
    });
  }

  if (!tg || !tg.initData) {
    // бывает после страницы-предупреждения ngrok: повторное открытие проходит сразу
    screenMessage('Открой через Telegram', 'Закрой мини-апп и открой его ещё раз кнопкой «Участвовать» под постом.');
    return;
  }
  setupTelegram();
  var sp = (tg.initDataUnsafe && tg.initDataUnsafe.start_param) || '';
  var m = /^gw_(\d+)/.exec(sp);
  state.gw = m ? m[1] : (new URLSearchParams(location.search).get('gw') || '');

  load();
  setInterval(tickReady, 1000);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') setTimeout(recheck, 400);
  });
  try { tg.onEvent('activated', function () { setTimeout(recheck, 400); }); } catch (e) {}
})();
