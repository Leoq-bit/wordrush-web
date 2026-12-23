/* 音效与语音：全部用 WebAudio 合成，不依赖任何外部音频文件 */
(function () {
  var A = {
    ctx: null,
    master: null,
    sfxBus: null,
    bgmBus: null,
    sfxOn: true,
    bgmOn: true,
    _bgmTimer: null,
    _bgmStep: 0,
    _bgmMode: "home",
    _voices: [],

    ensure: function () {
      if (this.ctx) {
        if (this.ctx.state === "suspended") this.ctx.resume();
        return this.ctx;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.9;
        this.master.connect(this.ctx.destination);
        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.value = this.sfxOn ? 1 : 0;
        this.sfxBus.connect(this.master);
        this.bgmBus = this.ctx.createGain();
        this.bgmBus.gain.value = this.bgmOn ? 0.5 : 0;
        this.bgmBus.connect(this.master);
      } catch (e) {
        this.ctx = null;
      }
      return this.ctx;
    },

    _tone: function (opt) {
      var ctx = this.ensure();
      if (!ctx) return;
      var t0 = ctx.currentTime + (opt.delay || 0);
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = opt.type || "square";
      osc.frequency.setValueAtTime(opt.f0, t0);
      if (opt.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opt.f1), t0 + opt.dur);
      var v = opt.vol == null ? 0.12 : opt.vol;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(v, t0 + Math.min(0.02, opt.dur * 0.3));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + opt.dur);
      osc.connect(g);
      g.connect(opt.bus || this.sfxBus);
      osc.start(t0);
      osc.stop(t0 + opt.dur + 0.03);
    },

    _noise: function (dur, vol, f0, f1, delay) {
      var ctx = this.ensure();
      if (!ctx) return;
      var t0 = ctx.currentTime + (delay || 0);
      var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var flt = ctx.createBiquadFilter();
      flt.type = "bandpass";
      flt.frequency.setValueAtTime(f0 || 1200, t0);
      flt.frequency.exponentialRampToValueAtTime(f1 || 300, t0 + dur);
      flt.Q.value = 0.8;
      var g = ctx.createGain();
      g.gain.setValueAtTime(vol == null ? 0.2 : vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(flt);
      flt.connect(g);
      g.connect(this.sfxBus);
      src.start(t0);
    },

    click: function () {
      this._tone({ f0: 660, f1: 880, dur: 0.06, type: "triangle", vol: 0.1 });
    },
    correct: function (combo) {
      var c = Math.min(combo || 1, 15);
      var base = 440 * Math.pow(2, Math.min(c, 10) / 12);
      this._noise(0.14, 0.16, 2400, 500, 0);
      this._tone({ f0: 180, f1: 70, dur: 0.14, type: "sawtooth", vol: 0.16, delay: 0.02 });
      this._tone({ f0: base, f1: base * 1.5, dur: 0.09, type: "square", vol: 0.09, delay: 0.05 });
      this._tone({ f0: base * 1.5, dur: 0.1, type: "square", vol: 0.08, delay: 0.12 });
      this._tone({ f0: base * 2, dur: 0.14, type: "square", vol: 0.07, delay: 0.19 });
    },
    wrong: function () {
      this._tone({ f0: 220, f1: 110, dur: 0.22, type: "sawtooth", vol: 0.13 });
      this._tone({ f0: 150, f1: 80, dur: 0.28, type: "square", vol: 0.1, delay: 0.08 });
    },
    hit: function () {
      this._tone({ f0: 140, f1: 50, dur: 0.16, type: "triangle", vol: 0.22 });
      this._noise(0.12, 0.2, 900, 200, 0);
    },
    hurt: function () {
      this._tone({ f0: 300, f1: 90, dur: 0.25, type: "sawtooth", vol: 0.16 });
    },
    coin: function (delay) {
      this._tone({ f0: 988, dur: 0.07, type: "square", vol: 0.07, delay: delay || 0 });
      this._tone({ f0: 1319, dur: 0.12, type: "square", vol: 0.07, delay: (delay || 0) + 0.07 });
    },
    shield: function () {
      this._noise(0.22, 0.22, 3200, 900, 0);
      this._tone({ f0: 1200, f1: 380, dur: 0.2, type: "triangle", vol: 0.12 });
    },
    bossDown: function () {
      var self = this;
      [0, 0.1, 0.2, 0.32].forEach(function (d, i) {
        self._tone({ f0: 160 - i * 20, f1: 40, dur: 0.35, type: "sawtooth", vol: 0.18, delay: d });
        self._noise(0.3, 0.22, 800, 120, d);
      });
    },
    victory: function () {
      var self = this;
      [523, 659, 784, 1047, 1319].forEach(function (f, i) {
        self._tone({ f0: f, dur: 0.16, type: "square", vol: 0.09, delay: i * 0.11 });
      });
    },
    levelup: function () {
      var self = this;
      [392, 523, 659, 784].forEach(function (f, i) {
        self._tone({ f0: f, dur: 0.12, type: "triangle", vol: 0.12, delay: i * 0.07 });
      });
    },
    countTick: function () {
      this._tone({ f0: 1000, dur: 0.03, type: "square", vol: 0.05 });
    },

    /* ---------- 背景音乐（极简芯片音循环） ---------- */
    _bgmTracks: {
      home: {
        bpm: 96,
        lead: [523, 0, 659, 0, 784, 0, 659, 0, 587, 0, 698, 0, 880, 0, 698, 0,
               523, 0, 659, 0, 784, 0, 988, 0, 880, 0, 784, 0, 659, 0, 587, 0],
        bass: [131, 0, 0, 0, 196, 0, 0, 0, 147, 0, 0, 0, 220, 0, 0, 0,
               131, 0, 0, 0, 196, 0, 0, 0, 175, 0, 0, 0, 147, 0, 0, 0]
      },
      battle: {
        bpm: 126,
        lead: [659, 0, 784, 659, 880, 0, 784, 0, 659, 0, 784, 659, 988, 0, 880, 0,
               587, 0, 698, 587, 784, 0, 698, 0, 587, 0, 698, 587, 880, 0, 784, 0],
        bass: [110, 0, 110, 0, 165, 0, 110, 0, 123, 0, 123, 0, 185, 0, 123, 0,
               98, 0, 98, 0, 147, 0, 98, 0, 110, 0, 110, 0, 165, 0, 110, 0]
      }
    },
    bgmStart: function (mode) {
      if (this._bgmTimer) return;
      if (mode) this._bgmMode = mode;
      var self = this;
      this._bgmStep = 0;
      var interval = 60 / this._bgmTracks[this._bgmMode].bpm / 2 * 1000;
      this._bgmTimer = setInterval(function () { self._bgmTick(); }, interval);
    },
    bgmStop: function () {
      if (this._bgmTimer) { clearInterval(this._bgmTimer); this._bgmTimer = null; }
    },
    bgmSwitch: function (mode) {
      if (this._bgmMode === mode) return;
      this._bgmMode = mode;
      if (this._bgmTimer) { this.bgmStop(); this.bgmStart(mode); }
    },
    _bgmTick: function () {
      if (!this.ctx || !this.bgmOn) { this._bgmStep++; return; }
      var tr = this._bgmTracks[this._bgmMode];
      var i = this._bgmStep % tr.lead.length;
      var f = tr.lead[i], b = tr.bass[i % tr.bass.length];
      if (f) this._tone({ f0: f, dur: 0.16, type: "square", vol: 0.028, bus: this.bgmBus });
      if (b) this._tone({ f0: b, dur: 0.2, type: "triangle", vol: 0.05, bus: this.bgmBus });
      if (i % 4 === 0) this._noise(0.04, 0.03, 6000, 3000, 0);
      this._bgmStep++;
    },
    setSfx: function (on) {
      this.sfxOn = on;
      if (this.sfxBus) this.sfxBus.gain.value = on ? 1 : 0;
    },
    setBgm: function (on) {
      this.bgmOn = on;
      if (this.bgmBus) this.bgmBus.gain.value = on ? 0.5 : 0;
    },

    /* ---------- 朗读 ---------- */
    loadVoices: function () {
      if (!window.speechSynthesis) return;
      var self = this;
      this._voices = window.speechSynthesis.getVoices() || [];
      if (window.speechSynthesis.onvoiceschanged !== undefined) {
        window.speechSynthesis.onvoiceschanged = function () {
          self._voices = window.speechSynthesis.getVoices() || [];
        };
      }
    },
    canSpeak: function () {
      return !!window.speechSynthesis && typeof window.SpeechSynthesisUtterance !== "undefined";
    },
    speak: function (text, lang, rate, cb) {
      if (!this.canSpeak()) { if (cb) cb(false); return false; }
      try {
        var syn = window.speechSynthesis;
        syn.cancel();
        var u = new window.SpeechSynthesisUtterance(text);
        var code = lang === "ja" ? "ja-JP" : "en-US";
        u.lang = code;
        u.rate = rate || 1;
        var voices = this._voices.length ? this._voices : (syn.getVoices() || []);
        var pick = null;
        for (var i = 0; i < voices.length; i++) {
          if (voices[i].lang && voices[i].lang.toLowerCase().indexOf(code.slice(0, 2)) === 0) { pick = voices[i]; break; }
        }
        if (pick) u.voice = pick;
        u.onend = function () { if (cb) cb(true); };
        u.onerror = function () { if (cb) cb(false); };
        syn.speak(u);
        return true;
      } catch (e) {
        if (cb) cb(false);
        return false;
      }
    },
    stopSpeak: function () {
      try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
    }
  };
  window.WRAudio = A;
})();
