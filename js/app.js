/* 词刃出击 · Word Blade —— 主逻辑 */
(function () {
  "use strict";
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var DAY = 86400000;
  var MIN = 60000;
  var INTERVALS = [0, 1, 3, 7, 15, 30, 60]; // 天
  var LS_KEY = "wordblade-web-v1";
  var METER_CELLS = 9;
  var FONT = "'PingFang SC','Microsoft YaHei','Noto Sans SC',sans-serif";

  var CHARS = {
    sword: { name: "凌风", role: "剑士 · 冲刺挥剑", letter: "凌" },
    mage: { name: "绯月", role: "魔法师 · 挥笔施法", letter: "绯" }
  };
  var RATING_LABEL = {
    "SSS+": "完美斩击！单词都怕你了",
    "SSS": "势不可挡！手感火热",
    "SS": "锋芒毕露！再快一点就是 SSS",
    "S": "表现出色！稳扎稳打",
    "A": "稳步提升，继续连击",
    "B": "已经入门，多练几局",
    "C": "别灰心，错词再斩一遍"
  };

  /* ============================ 词库预处理 ============================ */
  var BOOKS = window.WR_BOOKS || [];
  var WORD_INDEX = {};
  BOOKS.forEach(function (book) {
    book.words.forEach(function (w) {
      w._key = book.lang === "ja" ? w.w : w.w.toLowerCase();
      w._book = book.id;
      w._lang = book.lang;
      if (!WORD_INDEX[w._key]) WORD_INDEX[w._key] = w;
    });
  });
  function getBook(id) {
    for (var i = 0; i < BOOKS.length; i++) if (BOOKS[i].id === id) return BOOKS[i];
    return BOOKS[0];
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function highlightSentence(sentence, word, lang) {
    var safe = esc(sentence);
    if (!word) return safe;
    try {
      if (lang === "ja") {
        var w = esc(word);
        if (safe.indexOf(w) >= 0) return safe.split(w).join('<span class="hl">' + w + "</span>");
        if (word.length > 1) {
          var stem = esc(word.slice(0, -1));
          if (stem.length >= 1 && safe.indexOf(stem) >= 0) return safe.split(stem).join('<span class="hl">' + stem + "</span>");
        }
        return safe;
      }
      var re = new RegExp("\\b(" + word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")\\b", "ig");
      return safe.replace(re, '<span class="hl">$1</span>');
    } catch (e) {
      return safe;
    }
  }

  /* ============================ 状态与存储 ============================ */
  function defaultState() {
    return {
      coins: 0,
      unlocked: ["sword"],
      char: "sword",
      lang: "en",
      bookId: "en-primary",
      settings: { dailyNew: 10, perRound: 9, autoRead: true, rate: 0.75, rateV: 2, sfx: true, bgm: true },
      progress: {},
      rounds: 0
    };
  }
  var state = defaultState();
  function loadState() {
    var s = defaultState();
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === "object") {
          s = Object.assign(s, o);
          s.settings = Object.assign(defaultState().settings, o.settings || {});
          // 旧存档迁移：朗读默认语速由 1.0 降到 0.75（只迁一次，之后保留用户自己的选择）
          if (!o.settings || !o.settings.rateV) {
            s.settings.rate = 0.75;
            s.settings.rateV = 2;
          }
          if (!Array.isArray(s.unlocked)) s.unlocked = ["sword"];
          if (!s.progress || typeof s.progress !== "object") s.progress = {};
        }
      }
    } catch (e) { /* 忽略损坏的存档 */ }
    return s;
  }
  function save() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {}
  }
  function getRec(key) {
    if (!state.progress[key]) {
      state.progress[key] = { learned: false, learnedAt: 0, stage: 0, due: 0, mastered: false, wrong: 0, correct: 0, lastSeen: 0 };
    }
    return state.progress[key];
  }
  function todayStart() {
    var d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  function todayNewCount() {
    var t0 = todayStart(), n = 0;
    for (var k in state.progress) {
      var r = state.progress[k];
      if (r && r.learned && r.learnedAt >= t0) n++;
    }
    return n;
  }
  function bookStats(book) {
    var total = book.words.length, learned = 0, mastered = 0, due = 0, now = Date.now();
    book.words.forEach(function (w) {
      var r = state.progress[w._key];
      if (!r || !r.learned) return;
      learned++;
      if (r.mastered) mastered++;
      else if ((r.due || 0) <= now) due++;
    });
    return { total: total, learned: learned, mastered: mastered, due: due };
  }
  function newWords(book) {
    return book.words.filter(function (w) {
      var r = state.progress[w._key];
      return !r || (!r.learned && !r.mastered);
    });
  }
  function pickReview(book, n) {
    var now = Date.now();
    var learned = book.words.filter(function (w) {
      var r = state.progress[w._key];
      return r && r.learned && !r.mastered;
    });
    var due = [], rest = [];
    learned.forEach(function (w) {
      if ((state.progress[w._key].due || 0) <= now) due.push(w); else rest.push(w);
    });
    var byDue = function (a, b) { return (state.progress[a._key].due || 0) - (state.progress[b._key].due || 0); };
    due.sort(byDue); rest.sort(byDue);
    return due.concat(rest).slice(0, n);
  }

  /* ============================ 全局变量 ============================ */
  var world = null;
  var paused = false;
  var pausedAt = 0;
  var lastT = 0;
  var session = null;
  var learnIdx = 0;
  var bannerTimer = null;
  var toastTimer = null;
  var lastRadar = null;
  var numAnim = 0;
  var wlFilter = "all";

  var battle = {
    active: false, stage: "normal", queue: [], qi: 0, q: null, answered: false,
    timeLeft: 0, timeTotal: 10, qAt: 0, nextAt: 0,
    combo: 0, maxCombo: 0, score: 0,
    stats: { normalTotal: 0, normalCorrect: 0, bossTotal: 0, bossCorrect: 0, times: [] },
    pass: {}, wrongWords: new Map(), retryWords: [],
    shields: 0, shieldsMax: 0, bossType: "pot"
  };

  /* ============================ 界面切换 ============================ */
  function setVisible(id, on) {
    var el = document.getElementById(id);
    if (el) el.classList.toggle("hidden", !on);
  }
  function toast(msg, ms) {
    var el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, ms || 2100);
  }

  /* ============================ 音频封装 ============================ */
  function applySettings() {
    window.WRAudio.setSfx(!!state.settings.sfx);
    window.WRAudio.setBgm(!!state.settings.bgm);
  }
  function speakWord(w, delay) {
    var lang = w._lang || (session ? getBook(session.bookId).lang : "en");
    setTimeout(function () { window.WRAudio.speak(w.w, lang, state.settings.rate); }, (delay || 0) * 1000);
  }
  function speakExample(w) {
    var lang = w._lang || (session ? getBook(session.bookId).lang : "en");
    window.WRAudio.speak(w.ex, lang, state.settings.rate);
  }

  /* ============================ 布局 ============================ */
  function layout() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var portrait = vw / vh < 1.08;
    document.body.classList.toggle("portrait", portrait);
    var cv = $("#world");
    if (portrait) {
      // 竖屏：战场加高并轻微裁掉两侧，让角色更大、留白更少
      var h = Math.round(Math.min(vh * 0.40, vw * 0.9));
      var w = Math.round(h * 16 / 9);
      cv.style.width = w + "px";
      cv.style.height = h + "px";
      var focusX = w > vw ? 305 : 320;
      cv.style.left = Math.round(vw / 2 - focusX * w / 640) + "px";
      cv.style.top = "0px";
      document.documentElement.style.setProperty("--world-h", h + "px");
    } else {
      var s = Math.max(vw / 640, vh / 360);
      var cw = 640 * s, ch = 360 * s;
      cv.style.width = cw + "px";
      cv.style.height = ch + "px";
      cv.style.left = Math.round((vw - cw) / 2) + "px";
      cv.style.top = Math.round(vh - ch) + "px";
      document.documentElement.style.setProperty("--world-h", Math.round(ch) + "px");
    }
    fitOptions();
    fitWordText();
    if (lastRadar && !$("#result").classList.contains("hidden")) drawRadar(lastRadar);
  }

  function fitOptions() {
    $$("#options .opt").forEach(function (btn) {
      btn.style.fontSize = "";
      var fs = parseFloat(getComputedStyle(btn).fontSize);
      var guard = 0;
      while (btn.scrollHeight > btn.clientHeight + 2 && fs > 10 && guard++ < 30) {
        fs -= 1;
        btn.style.fontSize = fs + "px";
      }
    });
  }
  function fitWordText() {
    var el = $("#wordText");
    if (!el || !el.parentElement) return;
    el.style.fontSize = "";
    var fs = parseFloat(getComputedStyle(el).fontSize);
    var maxW = el.parentElement.clientWidth;
    var guard = 0;
    while (el.scrollWidth > maxW + 1 && fs > 14 && guard++ < 40) {
      fs -= 2;
      el.style.fontSize = fs + "px";
    }
  }

  /* ============================ 首页 ============================ */
  function renderHome() {
    $("#coinNum").textContent = state.coins;
    var sb = $("#btnHomeSound");
    sb.classList.toggle("off", !state.settings.sfx && !state.settings.bgm);

    $$(".lang-tab").forEach(function (b) {
      b.classList.toggle("active", b.dataset.lang === state.lang);
    });
    var books = BOOKS.filter(function (b) { return b.lang === state.lang; });
    if (!books.some(function (b) { return b.id === state.bookId; })) state.bookId = books[0].id;

    var row = $("#booksRow");
    row.innerHTML = "";
    books.forEach(function (b) {
      var st = bookStats(b);
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "book-card" + (b.id === state.bookId ? " active" : "");
      var pct = st.total ? Math.round(st.learned / st.total * 100) : 0;
      var badge = "";
      if (st.due > 0) badge = '<span class="bc-due">' + st.due + " 待复习</span>";
      else if (st.total && st.learned >= st.total) badge = '<span class="bc-done">已学完</span>';
      btn.innerHTML =
        '<div class="bc-name">' + esc(b.name) + "</div>" +
        '<div class="bc-meta">' + st.learned + "/" + st.total + " 已学" + (st.mastered ? " · 掌握 " + st.mastered : "") + "</div>" +
        '<div class="bc-bar"><i style="width:' + pct + '%"></i></div>' + badge;
      btn.addEventListener("click", function () {
        window.WRAudio.ensure(); window.WRAudio.click();
        state.bookId = b.id; save(); renderHome();
      });
      row.appendChild(btn);
    });

    var book = getBook(state.bookId);
    var st = bookStats(book);
    var pct2 = st.total ? Math.round(st.learned / st.total * 100) : 0;
    $("#bookInfo").innerHTML =
      "<b>" + esc(book.name) + "</b>" +
      '<span class="bi-stat">' + esc(book.desc) + "</span>" +
      '<div class="bi-bar"><i style="width:' + pct2 + '%"></i></div>' +
      '<span class="bi-stat">已学 ' + st.learned + " · 掌握 " + st.mastered + " · 待复习 " + st.due + "</span>";

    renderChars();

    var pool = newWords(book);
    var dailyLeft = Math.max(0, state.settings.dailyNew - todayNewCount());
    var learnN = Math.min(dailyLeft, state.settings.perRound, pool.length);
    var learnSub;
    if (!pool.length) learnSub = "本词书新词已学完";
    else if (dailyLeft <= 0) learnSub = "今日新词已学完";
    else learnSub = "今日新词 " + learnN + " 个 · 每局 " + state.settings.perRound + " 词";
    $("#learnSub").textContent = learnSub;

    var rev = pickReview(book, state.settings.perRound);
    $("#reviewSub").textContent = rev.length ? "待复习 " + rev.length + " 个" : "暂无到期词";
    $("#btnReview").classList.toggle("pulse", rev.length === 0 && pool.length > 0);
    $("#btnLearn").classList.toggle("pulse", rev.length === 0 && pool.length > 0 && dailyLeft > 0);

    var hint = "";
    if (rev.length === 0 && pool.length > 0 && dailyLeft > 0) hint = "还没有可复习的词，先点「开始学习」认识几个新词吧";
    else if (dailyLeft <= 0 && pool.length > 0) hint = "今天的新词额度用完了，可以复习，或在设置里调高每日新词";
    else if (!pool.length && st.learned > 0) hint = "这本词书的新词已全部学完，去复习巩固，或换一本词书";
    $("#dailyHint").textContent = hint;

    var totalLearned = 0, totalMastered = 0;
    for (var k in state.progress) {
      var r = state.progress[k];
      if (r && r.learned) totalLearned++;
      if (r && r.mastered) totalMastered++;
    }
    $("#statStrip").innerHTML =
      '<div class="st"><b>' + totalLearned + "</b>已学单词</div>" +
      '<div class="st"><b>' + totalMastered + "</b>已掌握</div>" +
      '<div class="st"><b>' + (state.rounds || 0) + "</b>完成对局</div>";
  }

  function renderChars() {
    var row = $("#charRow");
    row.innerHTML = "";
    ["sword", "mage"].forEach(function (id) {
      var c = CHARS[id];
      var owned = state.unlocked.indexOf(id) >= 0;
      var active = state.char === id;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "char-card" + (active ? " active" : "") + (owned ? "" : " locked");
      var status = owned ? (active ? "出战中" : "点击出战") : "300 金币解锁";
      btn.innerHTML =
        (active ? '<span class="cc-tag">出战中</span>' : "") +
        '<span class="cc-avatar ' + id + '">' + c.letter + "</span>" +
        '<span class="cc-info"><div class="cc-name">' + c.name + '</div><div class="cc-role">' + c.role + '</div><div class="cc-status">' + status + "</div></span>";
      btn.addEventListener("click", function () {
        window.WRAudio.ensure(); window.WRAudio.click();
        if (owned) {
          state.char = id; world.setPlayer(id); save(); renderHome();
        } else {
          confirmUnlockMage();
        }
      });
      row.appendChild(btn);
    });
  }

  function confirmUnlockMage() {
    openModal(
      '<div class="modal-head"><h3>解锁魔法师 · 绯月</h3><button class="modal-close" data-close>✕</button></div>' +
      '<p style="font-weight:700;font-size:14px;line-height:1.7;color:#3b4660;">花费 <b>300 金币</b> 解锁魔法师「绯月」。<br>她挥笔施法，用墨浪与魔法阵斩怪。当前金币：<b>' + state.coins + "</b></p>" +
      '<div class="modal-actions"><button class="btn" data-close>再攒攒</button><button class="btn primary" id="mUnlock">确认解锁（300 金币）</button></div>'
    );
    $("#mUnlock").addEventListener("click", function () {
      if (state.coins < 300) { toast("金币不足，还差 " + (300 - state.coins) + " 金币"); return; }
      state.coins -= 300;
      state.unlocked.push("mage");
      state.char = "mage";
      world.setPlayer("mage");
      save(); closeModal(); renderHome();
      window.WRAudio.levelup();
      toast("绯月已加入队伍！");
    });
  }

  /* ============================ 模态框 ============================ */
  function openModal(html) {
    var box = $("#modalBox");
    box.innerHTML = html;
    $$("[data-close]", box).forEach(function (b) {
      b.addEventListener("click", closeModal);
    });
    setVisible("modal", true);
  }
  function closeModal() {
    setVisible("modal", false);
    $("#modalBox").innerHTML = "";
  }

  function openSettings() {
    var s = state.settings;
    openModal(
      '<div class="modal-head"><h3>设置</h3><button class="modal-close" data-close>✕</button></div>' +
      '<div class="set-row"><span>每日新词数量</span><select data-set="dailyNew">' +
      [5, 10, 15, 20].map(function (v) { return '<option value="' + v + '"' + (s.dailyNew === v ? " selected" : "") + ">" + v + " 个</option>"; }).join("") +
      "</select></div>" +
      '<div class="set-row"><span>每局词数</span><select data-set="perRound">' +
      [6, 9, 12].map(function (v) { return '<option value="' + v + '"' + (s.perRound === v ? " selected" : "") + ">" + v + " 个</option>"; }).join("") +
      "</select></div>" +
      '<div class="set-row"><span>答完后自动朗读例句</span><input type="checkbox" data-set="autoRead"' + (s.autoRead ? " checked" : "") + "></div>" +
      '<div class="set-row"><span>语音语速</span><span class="seg" data-seg="rate">' +
      [[0.6, "慢"], [0.75, "适中"], [1, "原速"], [1.25, "快"]].map(function (p) {
        return '<button type="button" data-v="' + p[0] + '" class="' + (Math.abs(s.rate - p[0]) < 0.01 ? "on" : "") + '">' + p[1] + "</button>";
      }).join("") + "</span></div>" +
      '<div class="set-row"><span>音效</span><input type="checkbox" data-set="sfx"' + (s.sfx ? " checked" : "") + "></div>" +
      '<div class="set-row"><span>背景音乐</span><input type="checkbox" data-set="bgm"' + (s.bgm ? " checked" : "") + "></div>" +
      '<p style="font-size:12px;font-weight:700;color:#6b6a82;line-height:1.6;margin:10px 2px 0;">语音朗读使用浏览器内置的语音合成（TTS），不同设备的发音人可能不同；没有可用语音时会静默跳过。</p>' +
      '<div class="modal-actions"><button class="btn primary" data-close>完成</button></div>'
    );
    $$("#modalBox [data-set]").forEach(function (el) {
      el.addEventListener("change", function () {
        var k = el.dataset.set;
        if (el.type === "checkbox") state.settings[k] = el.checked;
        else state.settings[k] = Number(el.value);
        applySettings(); save(); renderHome();
      });
    });
    $$('#modalBox [data-seg="rate"] button').forEach(function (b) {
      b.addEventListener("click", function () {
        state.settings.rate = Number(b.dataset.v);
        $$('#modalBox [data-seg="rate"] button').forEach(function (x) { x.classList.toggle("on", x === b); });
        save();
      });
    });
  }

  function openWordList(filter) {
    var book = getBook(state.bookId);
    if (filter) wlFilter = filter;
    var counts = { all: book.words.length, new: 0, learning: 0, mastered: 0 };
    var rows = book.words.map(function (w) {
      var r = state.progress[w._key];
      var st = "new";
      if (r && r.mastered) st = "mastered";
      else if (r && r.learned) st = "learning";
      counts[st]++;
      return { w: w, r: r, st: st };
    });
    var list = rows.filter(function (x) { return wlFilter === "all" || x.st === wlFilter; });
    var label = { new: "未学", learning: "学习中", mastered: "已掌握" };
    var html =
      '<div class="modal-head"><h3>' + esc(book.name) + " · 词表（" + book.words.length + "）</h3><button class=\"modal-close\" data-close>✕</button></div>" +
      '<div class="wl-filter">' +
      [["all", "全部"], ["new", "未学"], ["learning", "学习中"], ["mastered", "已掌握"]].map(function (p) {
        return '<button type="button" data-f="' + p[0] + '" class="' + (wlFilter === p[0] ? "on" : "") + '">' + p[1] + " " + counts[p[0]] + "</button>";
      }).join("") + "</div>" +
      '<div class="wl-list" id="wlList">' +
      (list.length ? list.map(function (x) {
        var w = x.w, st = x.st;
        var cls = st === "new" ? 0 : st === "learning" ? 1 : 2;
        return '<div class="wl-row" data-key="' + esc(w._key) + '">' +
          '<div class="wl-main"><div class="wl-word">' + esc(w.w) + " <small>" + esc(book.lang === "ja" ? w.r : w.p) + "</small></div>" +
          '<div class="wl-mean">' + esc(w.m) + "</div></div>" +
          '<span class="wl-status s' + cls + '">' + label[st] + "</span>" +
          '<button type="button" class="mini-btn" data-act="say">读</button>' +
          '<button type="button" class="mini-btn" data-act="master">' + (st === "mastered" ? "取消掌握" : "标为已掌握") + "</button>" +
          "</div>";
      }).join("") : '<div class="wrong-empty">这个分类下暂时没有单词</div>') +
      "</div>" +
      '<p style="font-size:12px;font-weight:700;color:#6b6a82;line-height:1.6;margin:10px 2px 0;">同一个单词在多本词书里共用一份学习进度。标为「已掌握」后，学习和复习都会跳过它。</p>';
    openModal(html);
    $$("#modalBox [data-f]").forEach(function (b) {
      b.addEventListener("click", function () { openWordList(b.dataset.f); });
    });
    $("#wlList").addEventListener("click", function (e) {
      var btn = e.target.closest("button");
      if (!btn) return;
      var row = btn.closest(".wl-row");
      if (!row) return;
      var key = row.dataset.key;
      var w = WORD_INDEX[key];
      if (!w) return;
      if (btn.dataset.act === "say") {
        window.WRAudio.speak(w.w, book.lang, state.settings.rate);
        return;
      }
      if (btn.dataset.act === "master") {
        var r = getRec(key);
        r.mastered = !r.mastered;
        if (r.mastered) {
          if (!r.learned) { r.learned = true; r.learnedAt = Date.now(); r.due = Date.now(); }
        }
        save(); window.WRAudio.click(); renderHome(); openWordList();
      }
    });
  }

  function openHowTo() {
    openModal(
      '<div class="modal-head"><h3>玩法说明</h3><button class="modal-close" data-close>✕</button></div>' +
      '<div class="howto">' +
      "<h4>一局怎么打</h4>" +
      "<ul><li><b>选词书：</b>英语可选小学、初中、高中、四级、六级、雅思、托福；日语可选 JLPT N5 到 N1。</li>" +
      "<li><b>开始学习：</b>先看新词卡（单词、读音、释义、例句），再带着这些词上战场。</li>" +
      "<li><b>选词义：</b>点击答案，或按键盘 <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> <kbd>4</kbd>。答得越快得分越高，连击会叠加倍率。</li>" +
      "<li><b>答错 / 超时：</b>怪物反击，连击中断；错词会在 Boss 战前重新考，直到答对。</li>" +
      "<li><b>Boss 战：</b>遇到咕噜锅怪或横纲巨怪，每答对一次打碎一层护盾，护盾归零即胜利。</li>" +
      "<li><b>结算：</b>查看评级、得分、五维雷达图和本局错词，错词可以点读。</li></ul>" +
      "<h4>复习与进度</h4>" +
      "<ul><li>首页点「复习」直接开打：优先考到期的词，不够时用学过但还没掌握的词补足。</li>" +
      "<li>一个词在普通战斗和 Boss 战都答对，才会进入下一个复习间隔（1、3、7、15、30、60 天）。</li>" +
      "<li>同一个词在多本词书里共用一份进度；熟悉的词可在「词表」里标为「已掌握」。</li>" +
      "<li>每日新词数量、每局词数、语音语速、自动朗读都可以在「设置」里调整。</li></ul>" +
      "<h4>角色与操作</h4>" +
      "<ul><li>剑士<b>凌风</b>默认出战，冲刺挥剑；攒够 300 金币可解锁魔法师<b>绯月</b>，挥笔施法。</li>" +
      "<li><kbd>Esc</kbd> 暂停 / 继续，<kbd>Enter</kbd> 在答完题后立即进入下一题。</li>" +
      "<li>所有进度保存在本机浏览器（localStorage），换设备或清缓存不会同步。</li></ul>" +
      "</div>" +
      '<div class="modal-actions"><button class="btn primary" data-close>知道了</button></div>'
    );
  }

  function confirmReset() {
    openModal(
      '<div class="modal-head"><h3>重置全部进度</h3><button class="modal-close" data-close>✕</button></div>' +
      '<p style="font-weight:700;font-size:14px;line-height:1.7;color:#3b4660;">将清空所有学习进度、金币、已解锁角色和设置，且<b>无法恢复</b>。确定要重置吗？</p>' +
      '<div class="modal-actions"><button class="btn" data-close>取消</button><button class="btn danger" id="mReset">确认重置</button></div>'
    );
    $("#mReset").addEventListener("click", function () {
      try { localStorage.removeItem(LS_KEY); } catch (e) {}
      state = defaultState();
      applySettings();
      world.setPlayer(state.char);
      save(); closeModal(); renderHome();
      toast("进度已重置");
    });
  }

  /* ============================ 学习卡 ============================ */
  function startLearn() {
    var book = getBook(state.bookId);
    var pool = newWords(book);
    if (!pool.length) {
      toast(book.words.length ? "这本词书的新词已全部学完，去复习或换一本词书吧" : "暂无词库数据");
      return false;
    }
    var dailyLeft = Math.max(0, state.settings.dailyNew - todayNewCount());
    if (dailyLeft <= 0) {
      toast("今天的新词已学完，明天再来，或在设置里调高每日新词");
      return false;
    }
    var n = Math.min(dailyLeft, state.settings.perRound, pool.length);
    session = { mode: "learn", bookId: state.bookId, words: pool.slice(0, n) };
    learnIdx = 0;
    paused = false;
    ["home", "battle", "result", "pause", "modal"].forEach(function (id) { setVisible(id, false); });
    setVisible("learn", true);
    window.WRAudio.bgmSwitch("home");
    showLearnCard();
    return true;
  }

  function showLearnCard() {
    var w = session.words[learnIdx];
    var lang = getBook(session.bookId).lang;
    $("#learnProgress").textContent = "新词学习 " + (learnIdx + 1) + " / " + session.words.length;
    $("#learnPos").textContent = w.pos || "word";
    $("#learnWord").textContent = w.w;
    $("#learnSub2").textContent = lang === "ja" ? w.r : w.p;
    $("#learnMeaning").textContent = w.m;
    $("#learnEx").innerHTML = highlightSentence(w.ex, w.w, lang);
    $("#learnExZh").textContent = w.exZh;
    $("#btnLearnPrev").disabled = learnIdx === 0;
    $("#btnLearnNext").textContent = learnIdx === session.words.length - 1 ? "开始战斗！" : "下一个 →";
    $("#learnDots").innerHTML = session.words.map(function (_, i) {
      return '<i class="' + (i === learnIdx ? "on" : i < learnIdx ? "past" : "") + '"></i>';
    }).join("");
    var card = $("#learnCard");
    card.style.animation = "none";
    void card.offsetWidth;
    card.style.animation = "";
    window.WRAudio.stopSpeak();
    if (state.settings.autoRead) {
      setTimeout(function () {
        if (!$("#learn").classList.contains("hidden") && session && session.words[learnIdx] === w) speakWord(w, 0);
      }, 260);
    }
  }
  function learnNext() {
    if (!session || $("#learn").classList.contains("hidden")) return;
    window.WRAudio.click();
    if (learnIdx >= session.words.length - 1) {
      setVisible("learn", false);
      window.WRAudio.stopSpeak();
      startBattleSession("learn");
      return;
    }
    learnIdx++;
    showLearnCard();
  }
  function learnPrev() {
    if (!session || learnIdx <= 0) return;
    window.WRAudio.click();
    learnIdx--;
    showLearnCard();
  }

  /* ============================ 题目构建 ============================ */
  function buildQuestions(words) {
    var book = getBook(session.bookId);
    return words.map(function (w) {
      var same = shuffle(book.words.filter(function (x) { return x._key !== w._key && x.pos === w.pos; }));
      var other = shuffle(book.words.filter(function (x) { return x._key !== w._key && x.pos !== w.pos; }));
      var cands = same.concat(other);
      var opts = [], seen = {};
      seen[w.m] = 1;
      for (var i = 0; i < cands.length && opts.length < 3; i++) {
        if (seen[cands[i].m]) continue;
        seen[cands[i].m] = 1;
        opts.push(cands[i].m);
      }
      var filler = ["以上都不是", "以上全部正确", "与该词无关"];
      var fi = 0;
      while (opts.length < 3) opts.push(filler[fi++ % filler.length]);
      var all = shuffle([{ t: w.m, ok: true }].concat(opts.map(function (t) { return { t: t, ok: false }; })));
      var ans = 0;
      for (var j = 0; j < all.length; j++) if (all[j].ok) { ans = j; break; }
      return { word: w, options: all, ans: ans };
    });
  }

  /* ============================ 战斗流程 ============================ */
  function startBattleSession(mode) {
    session.mode = mode;
    var now = Date.now();
    session.words.forEach(function (w) {
      var r = getRec(w._key);
      if (!r.learned) { r.learned = true; r.learnedAt = now; r.due = now; r.stage = 0; }
    });
    save();

    paused = false;
    battle = {
      active: true, stage: "normal", queue: [], qi: 0, q: null, answered: false,
      timeLeft: 0, timeTotal: 10, qAt: 0, nextAt: 0,
      combo: 0, maxCombo: 0, score: 0,
      stats: { normalTotal: 0, normalCorrect: 0, bossTotal: 0, bossCorrect: 0, times: [] },
      pass: {}, wrongWords: new Map(), retryWords: [],
      shields: 0, shieldsMax: 0, bossType: "pot"
    };
    session.words.forEach(function (w) { battle.pass[w._key] = { n: false, b: false }; });

    ["home", "learn", "result", "pause", "modal"].forEach(function (id) { setVisible(id, false); });
    setVisible("battle", true);
    world.setMode("battle");
    world.setPlayer(state.char);
    world.removeBoss();
    world.clearTarget();
    window.WRAudio.bgmSwitch("battle");
    hideBossHud();
    hideExample();
    updateComboUI(false, true);
    $("#comboBadge").classList.add("hidden");
    $("#comboBanner").classList.remove("show");
    startNormalStage();
  }

  function updateStageTag(text) {
    $("#stageTag").textContent = text;
  }

  function startNormalStage() {
    battle.stage = "normal";
    battle.queue = buildQuestions(shuffle(session.words));
    battle.qi = 0;
    updateStageTag("普通战斗");
    world.setMode("battle");
    world.removeBoss();
    hideBossHud();
    showQuestion();
  }

  function startRetryStage() {
    battle.stage = "retry";
    battle.queue = buildQuestions(shuffle(battle.retryWords));
    battle.qi = 0;
    updateStageTag("错词重考");
    showBanner("错词重考！", 1100, "retry");
    showQuestion();
  }

  function startBossStage() {
    battle.stage = "boss";
    updateStageTag("Boss 战");
    battle.bossType = Math.random() < 0.5 ? "pot" : "sumo";
    battle.shieldsMax = Math.max(1, session.words.length);
    battle.shields = battle.shieldsMax;
    world.setMode("battle");
    world.clearTarget();
    world.spawnBoss(battle.bossType, battle.shields);
    showBossHud();
    showBanner(battle.bossType === "sumo" ? "横纲巨怪 登场！" : "咕噜锅怪 登场！", 1250, "boss");
    window.WRAudio.levelup();
    battle.queue = buildQuestions(shuffle(session.words));
    battle.qi = 0;
    var guard = 0;
    while (battle.queue.length < battle.shieldsMax + 2 && guard++ < 10) {
      battle.queue = battle.queue.concat(buildQuestions(shuffle(session.words)));
    }
    battle.q = null;
    battle.answered = false;
    hideExample();
    $("#options").innerHTML = "";
    $("#wordText").textContent = "Boss";
    $("#wordSub").textContent = "准备迎战……";
    $("#timerFill").style.width = "100%";
    $("#timerFill").classList.remove("low");
    battle.qAt = performance.now() + 850;
  }

  function showBossHud() {
    $("#bossHud").classList.remove("hidden");
    updateBossHud();
  }
  function updateBossHud() {
    var name = battle.bossType === "sumo" ? "横纲巨怪" : "咕噜锅怪";
    $("#bossName").textContent = name + " · 护盾 ×" + battle.shields;
    var html = "";
    for (var i = 0; i < battle.shieldsMax; i++) {
      html += '<span class="pip' + (i < battle.shields ? "" : " broken") + '"></span>';
    }
    $("#bossShields").innerHTML = html;
  }
  function hideBossHud() {
    $("#bossHud").classList.add("hidden");
  }

  function renderWordCard(w) {
    var lang = getBook(session.bookId).lang;
    $("#wordText").textContent = w.w;
    $("#wordSub").textContent = lang === "ja" ? w.r : w.p;
    fitWordText();
  }

  function renderOptions(q) {
    var box = $("#options");
    box.classList.remove("locked");
    box.innerHTML = q.options.map(function (o, i) {
      return '<button class="opt" data-i="' + i + '" type="button">' +
        '<span class="num n' + i + '">' + (i + 1) + "</span>" +
        '<span class="opt-text">' + esc(o.t) + "</span>" +
        '<span class="mark"></span></button>';
    }).join("");
    $$(".opt", box).forEach(function (btn) {
      btn.addEventListener("click", function () { onChoose(Number(btn.dataset.i)); });
    });
    fitOptions();
  }

  function markOptions(chosen, correct, q) {
    var box = $("#options");
    box.classList.add("locked");
    $$(".opt", box).forEach(function (btn, i) {
      if (i === q.ans) {
        btn.classList.add("correct");
        btn.querySelector(".mark").textContent = "✓";
      } else if (i === chosen) {
        btn.classList.add("wrong");
        btn.querySelector(".mark").textContent = "✕";
      } else {
        btn.classList.add("dim");
      }
    });
  }

  function showExample(q, ok) {
    var w = q.word;
    var lang = getBook(session.bookId).lang;
    $("#exMeaning").textContent = w.m;
    $("#exEn").innerHTML = highlightSentence(w.ex, w.w, lang);
    $("#exZh").textContent = w.exZh;
    var okEl = $("#examplePanel .ex-ok");
    okEl.textContent = ok ? "✓" : "✗";
    okEl.style.background = ok ? "#38b85a" : "#e5484d";
    $("#examplePanel").classList.remove("hidden");
    $("#options").classList.add("hidden");
  }
  function hideExample() {
    $("#examplePanel").classList.add("hidden");
    $("#options").classList.remove("hidden");
  }

  function updateTimerUI() {
    var pct = clamp(battle.timeLeft / battle.timeTotal, 0, 1);
    var f = $("#timerFill");
    f.style.width = (pct * 100) + "%";
    f.classList.toggle("low", pct < 0.3);
  }

  function showQuestion() {
    if (!battle.active) return;
    var q = battle.queue[battle.qi];
    if (!q) return;
    battle.q = q;
    battle.answered = false;
    battle.qAt = 0;
    battle.nextAt = 0;
    battle.timeTotal = battle.stage === "boss" ? 8 : 10;
    battle.timeLeft = battle.timeTotal;
    renderWordCard(q.word);
    hideExample();
    renderOptions(q);
    updateTimerUI();
    if (battle.stage !== "boss") {
      if (!world.target || world.target.state === "dead") {
        var lang = getBook(session.bookId).lang;
        var w = q.word;
        world.spawnTarget({
          mark: lang === "ja" ? w.w.charAt(0) : String(1 + Math.floor(Math.random() * 9))
        });
      }
    }
  }

  function onChoose(i) {
    if (!battle.active || battle.answered || !battle.q || paused) return;
    battle.answered = true;
    var q = battle.q;
    var stage = battle.stage;
    var rt = Math.max(0, battle.timeTotal - battle.timeLeft);
    var isCorrect = i === q.ans;
    var key = q.word._key;
    var pts = 0;

    if (stage === "normal") {
      battle.stats.normalTotal++;
      if (isCorrect) battle.stats.normalCorrect++;
      battle.stats.times.push(rt);
    } else if (stage === "boss") {
      battle.stats.bossTotal++;
      if (isCorrect) battle.stats.bossCorrect++;
      battle.stats.times.push(rt);
    }

    markOptions(i, isCorrect, q);

    if (isCorrect) {
      if (stage !== "retry") {
        battle.combo++;
        if (battle.combo > battle.maxCombo) battle.maxCombo = battle.combo;
        var mult = 1 + Math.min(battle.combo - 1, 15) * 0.1;
        pts = Math.round((100 + 100 * (battle.timeLeft / battle.timeTotal)) * mult);
        battle.score += pts;
        updateComboUI(true, false);
        if (battle.combo > 0 && battle.combo % 5 === 0) showBanner(battle.combo + " COMBO!", 1050, "combo");
      }
      if (stage === "normal") battle.pass[key].n = true;
      if (stage === "boss") {
        battle.pass[key].b = true;
        battle.shields = Math.max(0, battle.shields - 1);
        updateBossHud();
      }
      // 世界表现
      var tx = stage === "boss" ? (world.boss ? world.boss.x : 440) : (world.target ? world.target.x : 336);
      world.playerAttack(stage !== "retry" && battle.combo > 0 && battle.combo % 5 === 0 ? "big" : "normal", tx);
      window.WRAudio.correct(stage === "retry" ? 1 : battle.combo);
      if (stage === "boss") {
        setTimeout(function () {
          if (!battle.active || battle.stage !== "boss") return;
          world.bossBreakShield();
          window.WRAudio.shield();
          if (battle.shields > 0) window.WRAudio.hit();
        }, 150);
      } else {
        setTimeout(function () {
          if (!battle.active) return;
          world.killTarget({ text: pts > 0 ? "+" + pts : "", color: "#ffe066" });
          window.WRAudio.hit();
          window.WRAudio.coin(0.08);
        }, 130);
      }
      var delay = stage === "retry" ? 1500 : (stage === "boss" && battle.shields === 0 ? 1450 : 2100);
      battle.nextAt = performance.now() + delay;
    } else {
      // 答错或超时
      if (stage === "normal") battle.pass[key].n = false;
      if (stage === "boss") battle.pass[key].b = false;
      if (stage !== "retry") {
        battle.combo = 0;
        updateComboUI(false, false);
      }
      battle.wrongWords.set(key, q.word);
      world.monsterAttack();
      window.WRAudio.wrong();
      window.WRAudio.hurt();
      if (stage === "normal") battle.retryWords.push(q.word);
      if (stage === "retry") battle.queue.push(q);
      battle.nextAt = performance.now() + (stage === "retry" ? 2500 : 2900);
    }

    showExample(q, isCorrect);
    if (state.settings.autoRead) {
      setTimeout(function () {
        if (battle.active && !paused && battle.q === q) speakExample(q.word);
      }, 460);
    }
  }

  function advanceNow() {
    if (!battle.active || !battle.answered || !battle.nextAt) return;
    battle.nextAt = 0;
    nextQuestion();
  }

  function nextQuestion() {
    if (!battle.active) return;
    battle.nextAt = 0;
    battle.qAt = 0;
    battle.qi++;
    var st = battle.stage;
    if (st === "normal") {
      if (battle.qi >= battle.queue.length) {
        if (battle.retryWords.length) { startRetryStage(); return; }
        startBossStage(); return;
      }
    } else if (st === "retry") {
      if (battle.qi >= battle.queue.length) { startBossStage(); return; }
    } else if (st === "boss") {
      if (battle.shields <= 0) { finishBattle(); return; }
      if (battle.qi >= battle.queue.length) {
        battle.queue = buildQuestions(shuffle(session.words));
        battle.qi = 0;
      }
    }
    showQuestion();
  }

  function updateComboUI(pop, reset) {
    var badge = $("#comboBadge");
    var meter = $("#comboMeter");
    if (reset) {
      badge.classList.add("hidden");
      var h = "";
      for (var i = 0; i < METER_CELLS; i++) h += '<span class="cell' + (i === 0 ? " cur" : "") + '"></span>';
      meter.innerHTML = h + '<span class="marker"></span>';
      positionMarker(0);
      return;
    }
    var combo = battle.combo;
    if (combo >= 2) {
      badge.classList.remove("hidden");
      $("#comboNum").textContent = combo;
      badge.classList.toggle("hot", combo >= 10);
      if (pop) {
        badge.classList.remove("pop");
        void badge.offsetWidth;
        badge.classList.add("pop");
      }
    } else {
      badge.classList.add("hidden");
    }
    var cyc = combo % METER_CELLS;
    var filled = combo > 0 && cyc === 0 ? METER_CELLS : cyc;
    var html = "";
    for (var j = 0; j < METER_CELLS; j++) {
      var cls = "cell";
      if (j < filled) cls += " done";
      else if (j === filled) cls += " cur";
      html += '<span class="' + cls + '"></span>';
    }
    meter.innerHTML = html + '<span class="marker"></span>';
    positionMarker(Math.min(filled, METER_CELLS - 1));
  }
  function positionMarker(idx) {
    var meter = $("#comboMeter");
    var cells = meter.querySelectorAll(".cell");
    var marker = meter.querySelector(".marker");
    if (!cells.length || !marker) return;
    var c = cells[Math.max(0, Math.min(idx, cells.length - 1))];
    marker.style.left = (c.offsetLeft + c.offsetWidth / 2) + "px";
  }

  function showBanner(text, ms, kind) {
    var el = $("#comboBanner");
    el.textContent = text;
    el.style.color = kind === "boss" ? "#ff9a3d" : kind === "retry" ? "#ff7bd5" : "#ffe066";
    el.classList.remove("show");
    void el.offsetWidth;
    el.classList.add("show");
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () { el.classList.remove("show"); }, ms || 1050);
  }

  /* ============================ 结算 ============================ */
  function computeRating(acc, avg, maxCombo, total) {
    if (acc >= 0.98 && avg <= 2.2 && maxCombo >= Math.min(total, 8)) return "SSS+";
    if (acc >= 0.95 && avg <= 2.9) return "SSS";
    if (acc >= 0.9 && avg <= 3.6) return "SS";
    if (acc >= 0.8) return "S";
    if (acc >= 0.65) return "A";
    if (acc >= 0.5) return "B";
    return "C";
  }
  function ratingClass(r) {
    return r === "SSS+" ? "r-sssplus" : r === "SSS" ? "r-sss" : r === "SS" ? "r-ss" : r === "S" ? "r-s" : r === "A" ? "r-a" : r === "B" ? "r-b" : "r-c";
  }

  function finishBattle() {
    battle.active = false;
    battle.q = null;
    battle.nextAt = 0;
    battle.qAt = 0;
    hideExample();
    hideBossHud();
    window.WRAudio.stopSpeak();

    var st = battle.stats;
    var total = st.normalTotal + st.bossTotal;
    var correct = st.normalCorrect + st.bossCorrect;
    var acc = total ? correct / total : 0;
    var times = st.times;
    var avg = times.length ? times.reduce(function (a, b) { return a + b; }, 0) / times.length : 10;
    var std = 0;
    if (times.length > 1) {
      var m = avg;
      std = Math.sqrt(times.reduce(function (a, t) { return a + (t - m) * (t - m); }, 0) / times.length);
    }
    var accuracy = Math.round(acc * 100);
    var speed = Math.round(clamp((10 - avg) / 8 * 100, 0, 100));
    var comboScore = Math.round(clamp(battle.maxCombo / Math.max(1, session.words.length) * 100, 0, 100));
    var focus = Math.round(clamp(100 - (avg > 0 ? (std / avg) * 100 : 0), 30, 100));
    var power = Math.round(clamp(battle.score / (session.words.length * 260) * 100, 0, 100));
    var rating = computeRating(acc, avg, battle.maxCombo, session.words.length);
    var coins = Math.max(1, Math.round(battle.score / 70) + (rating.indexOf("SSS") === 0 ? 20 : rating.indexOf("SS") === 0 ? 12 : rating === "S" ? 6 : 0));

    state.coins += coins;
    state.rounds = (state.rounds || 0) + 1;

    // SRS 间隔复习更新
    var now = Date.now();
    session.words.forEach(function (w) {
      var r = getRec(w._key);
      var p = battle.pass[w._key] || { n: false, b: false };
      r.learned = true;
      r.lastSeen = now;
      if (p.n && p.b) {
        r.stage = Math.min(INTERVALS.length - 1, (r.stage || 0) + 1);
        r.due = now + INTERVALS[r.stage] * DAY;
        r.correct = (r.correct || 0) + 1;
      } else {
        r.stage = Math.max(0, (r.stage || 0) - 1);
        r.due = now + 10 * MIN;
        r.wrong = (r.wrong || 0) + 1;
      }
    });
    save();
    renderHome();

    var res = {
      accuracy: accuracy, speed: speed, comboScore: comboScore, focus: focus, power: power,
      rating: rating, avg: avg, maxCombo: battle.maxCombo, score: battle.score, coins: coins
    };
    lastRadar = [accuracy, speed, comboScore, focus, power];
    showResult(res);
  }

  function showResult(res) {
    ["battle", "learn", "home", "pause", "modal"].forEach(function (id) { setVisible(id, false); });
    setVisible("result", true);
    world.setMode("home");
    world.removeBoss();
    world.clearTarget();
    window.WRAudio.bgmSwitch("home");

    var el = $("#resRating");
    el.textContent = res.rating;
    el.className = "rating " + ratingClass(res.rating);
    $("#resRatingLabel").textContent = RATING_LABEL[res.rating] || "";
    animateNumber($("#resScore"), res.score);
    $("#resAcc").textContent = res.accuracy + "%";
    $("#resAvg").textContent = res.avg.toFixed(1) + "s";
    $("#resCombo").textContent = res.maxCombo;
    $("#resCoins").textContent = "+" + res.coins;
    renderWrongList();
    var note = $("#unlockNote");
    if (state.unlocked.indexOf("mage") < 0) {
      if (state.coins >= 300) note.textContent = "金币已攒够 300，回首页解锁魔法师「绯月」吧！";
      else note.textContent = "距离解锁魔法师「绯月」还差 " + (300 - state.coins) + " 金币";
    } else {
      note.textContent = "";
    }
    requestAnimationFrame(function () { drawRadar(lastRadar); });
  }

  function animateNumber(el, target) {
    var id = ++numAnim;
    var t0 = performance.now();
    var dur = 750;
    function step(now) {
      if (id !== numAnim) return;
      var k = Math.min(1, (now - t0) / dur);
      var e = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(target * e);
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function renderWrongList() {
    var box = $("#resWrong");
    var items = [];
    battle.wrongWords.forEach(function (w) { items.push(w); });
    if (!items.length) {
      box.innerHTML = '<div class="wrong-empty">全部答对，没有错词！<br>继续保持这股手感</div>';
      return;
    }
    var lang = getBook(session.bookId).lang;
    box.innerHTML = items.map(function (w) {
      return '<div class="wrong-row" data-key="' + esc(w._key) + '">' +
        '<div class="wr-top">' +
        '<span class="wr-word">' + esc(w.w) + "</span>" +
        '<span class="wr-sub">' + esc(lang === "ja" ? w.r : w.p) + "</span>" +
        '<button type="button" class="mini-btn" data-act="sayWord">读词</button>' +
        '<button type="button" class="mini-btn" data-act="sayEx">读句</button>' +
        "</div>" +
        '<div class="wr-mean">' + esc(w.m) + "</div>" +
        '<div class="wr-ex">' + highlightSentence(w.ex, w.w, lang) + "</div>" +
        '<div class="wr-ex" style="color:#7a7a90;font-weight:600">' + esc(w.exZh) + "</div>" +
        "</div>";
    }).join("");
    $$(".mini-btn", box).forEach(function (btn) {
      btn.addEventListener("click", function () {
        var row = btn.closest(".wrong-row");
        var w = battle.wrongWords.get(row.dataset.key);
        if (!w) return;
        if (btn.dataset.act === "sayWord") window.WRAudio.speak(w.w, lang, state.settings.rate);
        else window.WRAudio.speak(w.ex, lang, state.settings.rate);
      });
    });
  }

  function drawRadar(values) {
    var cv = $("#radar");
    if (!cv || !values) return;
    var cssW = cv.clientWidth || 300;
    var cssH = Math.round(cssW * 250 / 300);
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(cssW * dpr);
    cv.height = Math.round(cssH * dpr);
    cv.style.height = cssH + "px";
    var ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    var cx = cssW / 2, cy = cssH / 2 + 4;
    var R = Math.min(cssW, cssH) * 0.32;
    var labels = ["准确", "速度", "连击", "专注", "斩击"];
    var n = 5;
    function pt(i, r) {
      var a = -Math.PI / 2 + i * Math.PI * 2 / n;
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    }
    var i, p;
    for (var ring = 1; ring <= 4; ring++) {
      ctx.beginPath();
      for (i = 0; i < n; i++) {
        p = pt(i, R * ring / 4);
        if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
      }
      ctx.closePath();
      ctx.strokeStyle = ring === 4 ? "#b8a987" : "#ddd0b2";
      ctx.lineWidth = ring === 4 ? 2 : 1.2;
      ctx.stroke();
    }
    for (i = 0; i < n; i++) {
      p = pt(i, R);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(p[0], p[1]);
      ctx.strokeStyle = "#ddd0b2";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    function ratio(v) { return Math.max(0.08, Math.min(1, v / 100)); }
    ctx.beginPath();
    for (i = 0; i < n; i++) {
      p = pt(i, R * ratio(values[i]));
      if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
    }
    ctx.closePath();
    ctx.fillStyle = "rgba(255,157,46,0.42)";
    ctx.fill();
    ctx.strokeStyle = "#ff9d2e";
    ctx.lineWidth = 2.6;
    ctx.lineJoin = "round";
    ctx.stroke();
    for (i = 0; i < n; i++) {
      p = pt(i, R * ratio(values[i]));
      ctx.beginPath();
      ctx.arc(p[0], p[1], 4, 0, Math.PI * 2);
      ctx.fillStyle = "#ff9d2e";
      ctx.fill();
      ctx.strokeStyle = "#26223a";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.font = "800 12px " + FONT;
    ctx.fillStyle = "#3b4660";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (i = 0; i < n; i++) {
      p = pt(i, R + 22);
      ctx.fillText(labels[i] + " " + Math.round(values[i]), p[0], p[1]);
    }
  }

  /* ============================ 复习 / 重开 / 退出 ============================ */
  function startReview() {
    var book = getBook(state.bookId);
    var words = pickReview(book, state.settings.perRound);
    if (!words.length) {
      toast("暂无需要复习的词，先去学习新词吧");
      return false;
    }
    session = { mode: "review", bookId: state.bookId, words: words };
    startBattleSession("review");
    return true;
  }

  function goHome() {
    paused = false;
    battle.active = false;
    battle.q = null;
    battle.nextAt = 0;
    battle.qAt = 0;
    window.WRAudio.stopSpeak();
    ["battle", "learn", "result", "pause", "modal"].forEach(function (id) { setVisible(id, false); });
    setVisible("home", true);
    world.setMode("home");
    world.removeBoss();
    world.clearTarget();
    window.WRAudio.bgmSwitch("home");
    renderHome();
  }

  function pauseGame() {
    if (!battle.active || paused) return;
    paused = true;
    pausedAt = performance.now();
    window.WRAudio.stopSpeak();
    setVisible("pause", true);
  }
  function resumeGame() {
    if (!paused) return;
    var d = performance.now() - pausedAt;
    if (battle.nextAt) battle.nextAt += d;
    if (battle.qAt) battle.qAt += d;
    paused = false;
    lastT = performance.now();
    setVisible("pause", false);
  }
  function restartBattle() {
    if (!session) { goHome(); return; }
    paused = false;
    setVisible("pause", false);
    window.WRAudio.stopSpeak();
    startBattleSession(session.mode);
  }

  /* ============================ 主循环 ============================ */
  function loop(now) {
    requestAnimationFrame(loop);
    var dt = (now - lastT) / 1000;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.05) dt = 0.05;
    lastT = now;
    if (!paused) {
      world.update(dt);
      if (battle.active) {
        if (battle.q && !battle.answered) {
          battle.timeLeft -= dt;
          if (battle.timeLeft <= 0) {
            battle.timeLeft = 0;
            updateTimerUI();
            onChoose(-1);
          } else {
            updateTimerUI();
          }
        }
        if (!battle.q && battle.qAt && now >= battle.qAt) {
          battle.qAt = 0;
          showQuestion();
        }
        if (battle.answered && battle.nextAt && now >= battle.nextAt) {
          battle.nextAt = 0;
          nextQuestion();
        }
      }
    }
    world.render();
  }

  /* ============================ 事件绑定 ============================ */
  function bindEvents() {
    // 首页
    $$(".lang-tab").forEach(function (b) {
      b.addEventListener("click", function () {
        window.WRAudio.ensure(); window.WRAudio.click();
        state.lang = b.dataset.lang;
        var books = BOOKS.filter(function (x) { return x.lang === state.lang; });
        if (!books.some(function (x) { return x.id === state.bookId; })) state.bookId = books[0].id;
        save(); renderHome();
      });
    });
    $("#btnLearn").addEventListener("click", function () {
      window.WRAudio.ensure(); window.WRAudio.click(); startLearn();
    });
    $("#btnReview").addEventListener("click", function () {
      window.WRAudio.ensure(); window.WRAudio.click(); startReview();
    });
    $("#btnWordList").addEventListener("click", function () {
      window.WRAudio.ensure(); window.WRAudio.click(); openWordList("all");
    });
    $("#btnHowTo").addEventListener("click", function () { window.WRAudio.click(); openHowTo(); });
    $("#btnHomeSettings").addEventListener("click", function () { window.WRAudio.click(); openSettings(); });
    $("#btnHomeSettings2").addEventListener("click", function () { window.WRAudio.click(); openSettings(); });
    $("#btnReset").addEventListener("click", function () { window.WRAudio.click(); confirmReset(); });
    $("#btnHomeSound").addEventListener("click", function () {
      window.WRAudio.ensure();
      var on = !(state.settings.sfx || state.settings.bgm);
      state.settings.sfx = on; state.settings.bgm = on;
      applySettings(); save(); renderHome();
      if (on) window.WRAudio.click();
    });

    // 模态背景
    $("#modal").addEventListener("click", function (e) { if (e.target.id === "modal") closeModal(); });

    // 学习卡
    $("#btnLearnNext").addEventListener("click", learnNext);
    $("#btnLearnPrev").addEventListener("click", learnPrev);
    $("#btnLearnQuit").addEventListener("click", function () {
      if (!session) return;
      window.WRAudio.click();
      setVisible("learn", false);
      window.WRAudio.stopSpeak();
      startBattleSession("learn");
    });
    $("#btnLearnSpeak").addEventListener("click", function () {
      if (session) window.WRAudio.speak(session.words[learnIdx].w, getBook(session.bookId).lang, state.settings.rate);
    });
    $("#btnLearnSpeakEx").addEventListener("click", function () {
      if (session) window.WRAudio.speak(session.words[learnIdx].ex, getBook(session.bookId).lang, state.settings.rate);
    });

    // 战斗 HUD
    $("#btnPause").addEventListener("click", function () { window.WRAudio.click(); pauseGame(); });
    $("#btnBook").addEventListener("click", function () { window.WRAudio.click(); openWordList("all"); });
    $("#btnSpeakWord").addEventListener("click", function () {
      if (battle.q) window.WRAudio.speak(battle.q.word.w, getBook(session.bookId).lang, state.settings.rate);
    });
    $("#btnSpeakEx").addEventListener("click", function () {
      if (battle.q) window.WRAudio.speak(battle.q.word.ex, getBook(session.bookId).lang, state.settings.rate);
    });
    $("#examplePanel").addEventListener("click", function (e) {
      if (e.target.closest("button")) return;
      advanceNow();
    });

    // 暂停
    $("#btnResume").addEventListener("click", function () { window.WRAudio.click(); resumeGame(); });
    $("#btnRestart").addEventListener("click", function () { window.WRAudio.click(); restartBattle(); });
    $("#btnPauseSettings").addEventListener("click", function () { window.WRAudio.click(); openSettings(); });
    $("#btnQuit").addEventListener("click", function () { window.WRAudio.click(); goHome(); });

    // 结算
    $("#btnAgain").addEventListener("click", function () {
      window.WRAudio.click();
      var mode = session ? session.mode : "review";
      setVisible("result", false);
      world.setMode("home");
      var ok = mode === "learn" ? startLearn() : startReview();
      if (!ok) { setVisible("home", true); world.setMode("home"); renderHome(); }
    });
    $("#btnHome").addEventListener("click", function () { window.WRAudio.click(); goHome(); });

    // 键盘
    window.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if (!$("#modal").classList.contains("hidden")) { closeModal(); return; }
        if (!$("#pause").classList.contains("hidden")) { resumeGame(); return; }
        if (battle.active && !$("#battle").classList.contains("hidden")) { pauseGame(); return; }
        return;
      }
      if (e.key === "Enter") {
        if (!$("#modal").classList.contains("hidden")) return;
        if (!$("#learn").classList.contains("hidden")) { e.preventDefault(); learnNext(); return; }
        if (battle.active && battle.answered) { e.preventDefault(); advanceNow(); return; }
        return;
      }
      if (!$("#learn").classList.contains("hidden")) {
        if (e.key === "ArrowRight") { e.preventDefault(); learnNext(); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); learnPrev(); }
        return;
      }
      if (battle.active && battle.q && !battle.answered && !paused && !$("#battle").classList.contains("hidden")) {
        if (e.key >= "1" && e.key <= "4") {
          e.preventDefault();
          onChoose(Number(e.key) - 1);
        }
      }
    });

    window.addEventListener("resize", layout);
    window.addEventListener("orientationchange", function () { setTimeout(layout, 120); });
  }

  /* ============================ 启动 ============================ */
  function init() {
    window.WRAudio.loadVoices();
    state = loadState();
    save();
    applySettings();
    world = new window.WRWorld.World($("#world"));
    world.setPlayer(state.char);
    world.setMode("home");
    layout();
    bindEvents();
    renderHome();
    updateComboUI(false, true);
    lastT = performance.now();
    requestAnimationFrame(loop);

    // 首次交互后再启动音频上下文与背景音乐（绕过浏览器自动播放限制）
    function kick() {
      window.WRAudio.ensure();
      if (state.settings.bgm) window.WRAudio.bgmStart(world.mode === "home" ? "home" : "battle");
      window.removeEventListener("pointerdown", kick);
      window.removeEventListener("keydown", kick);
    }
    window.addEventListener("pointerdown", kick);
    window.addEventListener("keydown", kick);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
