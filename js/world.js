/* 2.5D 像素卡通世界：逻辑坐标 640x360，内部按 2 倍（1280x720）绘制，逐帧程序生成，无外部图片 */
(function () {
  "use strict";
  var W = 640, H = 360, S = 2;
  var TAU = Math.PI * 2;
  var PATH_TOP = 194, PATH_BOT = 252;
  var PLAYER_X = 150, PLAYER_Y = 237;
  var TARGET_X = 340, TARGET_Y = 235;
  var BOSS_X = 448, BOSS_Y = 250;
  var INK = "#2a2440";
  var FONT = "'PingFang SC','Microsoft YaHei','Noto Sans SC',sans-serif";

  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  /* 填充 + 描边 */
  function fs(ctx, fill, lw, stroke) {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (lw) { ctx.strokeStyle = stroke || INK; ctx.lineWidth = lw; ctx.stroke(); }
  }

  /* ============================ 静态装饰数据 ============================ */
  var CLOUDS_FAR = [
    { x: 60, y: 22, s: 0.62 }, { x: 240, y: 40, s: 0.5 }, { x: 420, y: 16, s: 0.7 },
    { x: 600, y: 46, s: 0.55 }, { x: 760, y: 26, s: 0.66 }, { x: 930, y: 52, s: 0.48 },
    { x: 1080, y: 30, s: 0.6 }
  ];
  var CLOUDS_NEAR = [
    { x: 120, y: 34, s: 1.05 }, { x: 360, y: 20, s: 0.85 }, { x: 560, y: 52, s: 1.2 },
    { x: 800, y: 30, s: 0.95 }, { x: 1010, y: 58, s: 0.8 }
  ];
  var CLOUD_PERIOD = 1320;

  var FAR_PEAKS = [], MID_PEAKS = [], NEAR_PEAKS = [];
  (function () {
    var r = rng(11), i;
    for (i = 0; i < 9; i++) FAR_PEAKS.push({ x: i * 86 + r() * 26, w: 78 + r() * 40, h: 60 + r() * 40 });
    r = rng(29);
    for (i = 0; i < 8; i++) MID_PEAKS.push({ x: i * 104 + r() * 30, w: 84 + r() * 46, h: 54 + r() * 42 });
    r = rng(53);
    for (i = 0; i < 8; i++) NEAR_PEAKS.push({ x: i * 112 + r() * 34, w: 92 + r() * 44, h: 48 + r() * 38 });
  })();
  var FAR_PERIOD = 780, MID_PERIOD = 840, NEAR_PERIOD = 900;

  var TREES_BACK = [];
  (function () {
    var r = rng(71);
    for (var i = 0; i < 14; i++) {
      TREES_BACK.push({ wx: i * 132 + r() * 60, baseY: 184 + r() * 8, s: 0.62 + r() * 0.22, kind: r() < 0.35 ? 1 : 0 });
    }
  })();
  var TREES_FRONT = [];
  (function () {
    var r = rng(101);
    for (var i = 0; i < 13; i++) {
      TREES_FRONT.push({ wx: i * 152 + r() * 70, baseY: 194 + r() * 8, s: 0.92 + r() * 0.34, kind: r() < 0.3 ? 1 : 0 });
    }
  })();
  var TREE_BACK_PERIOD = 1880, TREE_FRONT_PERIOD = 2050;

  var DECOR = [];
  (function () {
    var r = rng(555);
    for (var i = 0; i < 30; i++) {
      var zone = r();
      var type = zone < 0.42 ? (r() < 0.52 ? "flower" : "tuft") : (r() < 0.36 ? "bush" : r() < 0.72 ? "flower" : "tuft");
      DECOR.push({
        wx: i * 56 + r() * 40,
        y: type === "bush" ? 246 + r() * 4 : (zone < 0.42 ? 172 + r() * 18 : 258 + r() * 20),
        type: type,
        c: Math.floor(r() * 4),
        s: 0.8 + r() * 0.45,
        ph: r() * 6
      });
    }
  })();
  var DECOR_PERIOD = 1700;

  var PATH_PEBBLES = [];
  (function () {
    var r = rng(999);
    for (var i = 0; i < 40; i++) {
      PATH_PEBBLES.push({ wx: r() * 1400, y: PATH_TOP + 9 + r() * (PATH_BOT - PATH_TOP - 16), s: 0.7 + r() * 1.4, kind: r() < 0.3 ? 1 : 0 });
    }
  })();
  var PATH_PERIOD = 1400;

  var SIGNS = [{ wx: 130 }, { wx: 780 }, { wx: 1400 }];
  var SIGN_PERIOD = 1520;

  var FG_BLADES = [];
  (function () {
    var r = rng(321);
    for (var i = 0; i < 44; i++) {
      FG_BLADES.push({ wx: r() * 1500, y: 262 + r() * 82, s: 0.8 + r() * 0.7, c: Math.floor(r() * 3), ph: r() * 6 });
    }
  })();
  var FG_PERIOD = 1500;

  var AMBIENT = [];
  (function () {
    var r = rng(88);
    for (var i = 0; i < 5; i++) {
      AMBIENT.push({ wx: r() * 1300, y: 174 + r() * 14, hue: Math.floor(r() * 3), phase: r() * 6 });
    }
  })();
  var AMBIENT_PERIOD = 1300;

  /* ============================ World ============================ */
  function World(canvas) {
    this.canvas = canvas;
    canvas.width = W * S;
    canvas.height = H * S;
    this.ctx = canvas.getContext("2d");
    this.ctx.imageSmoothingEnabled = true;
    this.t = 0;
    this.scroll = 0;
    this.speed = 165;
    this.mode = "home";
    this.player = { char: "sword", atk: null, flash: 0, hurtT: 0 };
    this.target = null;
    this.boss = null;
    this.fx = [];
    this.shake = 0;
    this.redFlash = 0;
    this.koFlash = 0;
    this.onTargetGone = null;
    this._dustT = 0;
  }

  World.prototype.setMode = function (mode) {
    this.mode = mode;
    this.speed = mode === "home" ? 150 : 175;
    if (mode === "home") {
      this.clearTarget();
      this.boss = null;
    }
  };
  World.prototype.setPlayer = function (charId) {
    this.player.char = charId === "mage" ? "mage" : "sword";
  };
  World.prototype.clearTarget = function () { this.target = null; };
  World.prototype.removeBoss = function () { this.boss = null; };

  World.prototype.spawnTarget = function (opts) {
    opts = opts || {};
    var r = Math.random();
    this.target = {
      type: opts.type || (r < 0.66 ? "slime" : "imp"),
      x: 700,
      y: TARGET_Y,
      homeX: opts.homeX || TARGET_X,
      state: "enter",
      timer: 0,
      variant: opts.variant == null ? Math.floor(Math.random() * 4) : opts.variant,
      mark: opts.mark || String(1 + Math.floor(Math.random() * 9)),
      dead: false,
      bob: Math.random() * 6
    };
  };

  World.prototype.spawnBoss = function (type, shields) {
    this.clearTarget();
    this.boss = {
      type: type === "sumo" ? "sumo" : "pot",
      x: 740,
      y: BOSS_Y,
      homeX: BOSS_X,
      shields: shields,
      maxShields: shields,
      state: "enter",
      timer: 0,
      hurt: 0,
      attackT: 0,
      deadT: 0
    };
  };

  World.prototype.playerAttack = function (kind, targetX) {
    var p = this.player;
    var isMage = p.char === "mage";
    p.atk = { t: 0, dur: isMage ? 0.58 : 0.52, kind: isMage ? "cast" : "slash" };
    var tx = targetX || (this.boss ? this.boss.x : this.target ? this.target.x : 420);
    var ty = this.boss ? this.boss.y - 52 : TARGET_Y - 28;
    if (isMage) {
      this.fx.push({ type: "magicCircle", x: tx, y: (this.boss ? this.boss.y + 2 : TARGET_Y + 1), t: 0, dur: 0.55, color: kind === "big" ? "#ff7bd5" : "#b58cff" });
      this.fx.push({ type: "wave", x0: PLAYER_X + 34, x1: tx - 10, y: ty, t: 0, dur: 0.24, big: kind === "big" });
      this.fx.push({ type: "slash", x: tx, y: ty, t: 0, dur: 0.36, color: kind === "big" ? "#ff7bd5" : "#c7a6ff", mage: true, big: kind === "big" });
    } else {
      this.fx.push({ type: "slash", x: tx, y: ty, t: 0, dur: 0.34, color: kind === "big" ? "#ff9a3d" : "#ffb347", big: kind === "big" });
      this.fx.push({ type: "dashDust", x: PLAYER_X + 12, y: PLAYER_Y, t: 0, dur: 0.45 });
    }
  };

  World.prototype.killTarget = function (opts) {
    opts = opts || {};
    var tg = this.target;
    if (!tg) return;
    var cx = tg.x, cy = tg.y - (tg.type === "imp" ? 40 : 20);
    tg.state = "dead";
    tg.timer = 0.3;
    tg.dead = true;
    this._burst(cx, cy, opts.color || (tg.type === "imp" ? "#ffb347" : "#b3a8f5"), 22, 1.15);
    this._burst(cx, cy, "#ffffff", 8, 0.8);
    this.fx.push({ type: "ring", x: cx, y: cy, t: 0, dur: 0.38, color: "#ffffff", r0: 8, r1: 58 });
    this.fx.push({ type: "star", x: cx, y: cy, t: 0, dur: 0.34, color: "#ffe066", size: 26 });
    for (var i = 0; i < 4; i++) {
      this.fx.push({
        type: "coin", x: cx + (i - 1.5) * 9, y: cy, vx: (i - 1.5) * 32 + (Math.random() * 16 - 8), vy: -170 - Math.random() * 60,
        t: 0, dur: 0.78 + i * 0.05
      });
    }
    if (opts.text) this.fx.push({ type: "text", x: cx, y: cy - 30, text: opts.text, color: opts.textColor || "#ffe066", t: 0, dur: 0.85, size: 17 });
    this.shake = Math.max(this.shake, 4);
  };

  World.prototype.monsterAttack = function () {
    var p = this.player;
    if (this.target) { this.target.state = "attack"; this.target.timer = 0.45; }
    if (this.boss) this.boss.attackT = 0.55;
    p.flash = 0.4;
    p.hurtT = 0.35;
    this.shake = 9;
    this.redFlash = 0.5;
  };

  World.prototype.bossBreakShield = function () {
    var b = this.boss;
    if (!b) return;
    var before = b.shields;
    b.shields = Math.max(0, b.shields - 1);
    b.hurt = 0.35;
    var cx = b.x, cy = b.y - 50;
    this._burst(cx, cy, "#8fe8ff", 24, 1.35);
    this._burst(cx, cy, "#ffffff", 10, 0.9);
    this.fx.push({ type: "ring", x: cx, y: cy, t: 0, dur: 0.48, color: "#8fe8ff", r0: 34, r1: 112 });
    this.fx.push({ type: "star", x: cx, y: cy, t: 0, dur: 0.34, color: "#ffffff", size: 30 });
    this.shake = 8;
    if (before > 0 && b.shields === 0) {
      b.state = "dying";
      b.deadT = 0;
      this.koFlash = 0.5;
    }
  };

  World.prototype._burst = function (x, y, color, n, spd) {
    spd = spd || 1;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU;
      var v = (50 + Math.random() * 160) * spd;
      this.fx.push({
        type: "p", x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50,
        g: 280, t: 0, dur: 0.35 + Math.random() * 0.4,
        color: color, size: 1.6 + Math.random() * 2.4
      });
    }
  };

  /* ============================ 更新 ============================ */
  World.prototype.update = function (dt) {
    dt = Math.min(dt, 0.05);
    this.t += dt;
    this.scroll += this.speed * dt;
    var p = this.player;
    if (p.atk) {
      p.atk.t += dt;
      if (p.atk.t >= p.atk.dur) p.atk = null;
    }
    if (p.flash > 0) p.flash = Math.max(0, p.flash - dt);
    if (p.hurtT > 0) p.hurtT = Math.max(0, p.hurtT - dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 26);
    if (this.redFlash > 0) this.redFlash = Math.max(0, this.redFlash - dt * 1.6);
    if (this.koFlash > 0) this.koFlash = Math.max(0, this.koFlash - dt * 1.4);

    // 跑动扬尘
    this._dustT -= dt;
    if (this._dustT <= 0) {
      this._dustT = 0.19;
      this.fx.push({
        type: "dust", x: PLAYER_X - 8 + Math.random() * 6, y: PLAYER_Y - 1, vx: -34 - Math.random() * 24,
        vy: -4 - Math.random() * 8, t: 0, dur: 0.5, size: 2.6 + Math.random() * 2
      });
    }

    var tg = this.target;
    if (tg) {
      if (tg.state === "enter") {
        tg.x = lerp(tg.x, tg.homeX, Math.min(1, dt * 5));
        if (tg.x - tg.homeX < 4) { tg.x = tg.homeX; tg.state = "idle"; }
      } else if (tg.state === "dead") {
        tg.timer -= dt;
        if (tg.timer <= 0) {
          this.target = null;
          if (this.onTargetGone) { var cb = this.onTargetGone; this.onTargetGone = null; cb(); }
        }
      } else if (tg.state === "attack") {
        tg.timer -= dt;
        if (tg.timer <= 0) tg.state = "idle";
      }
    }
    var b = this.boss;
    if (b) {
      if (b.state === "enter") {
        b.x = lerp(b.x, b.homeX, Math.min(1, dt * 3.2));
        if (b.x - b.homeX < 4) { b.x = b.homeX; b.state = "idle"; }
      }
      if (b.hurt > 0) b.hurt = Math.max(0, b.hurt - dt);
      if (b.attackT > 0) b.attackT = Math.max(0, b.attackT - dt);
      if (b.state === "dying") {
        b.deadT += dt;
        if (b.deadT < 0.95 && Math.random() < 0.4) {
          this._burst(b.x + (Math.random() * 80 - 40), b.y - 30 - Math.random() * 60, Math.random() < 0.5 ? "#ffe066" : "#ff9a3d", 7, 1.25);
        }
        if (b.deadT > 0.95 && b.state === "dying") b.state = "gone";
      }
    }

    for (var i = this.fx.length - 1; i >= 0; i--) {
      var f = this.fx[i];
      f.t += dt;
      if (f.type === "p") {
        f.x += f.vx * dt; f.y += f.vy * dt; f.vy += f.g * dt;
      } else if (f.type === "coin") {
        f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 430 * dt;
      } else if (f.type === "text") {
        f.y -= 34 * dt;
      } else if (f.type === "dust") {
        f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 14 * dt;
      }
      if (f.t >= f.dur) this.fx.splice(i, 1);
    }
  };

  /* ============================ 绘制入口 ============================ */
  World.prototype.render = function () {
    var ctx = this.ctx;
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.clearRect(0, 0, W, H);
    var shx = 0, shy = 0;
    if (this.shake > 0.2) {
      shx = (Math.random() * 2 - 1) * this.shake;
      shy = (Math.random() * 2 - 1) * this.shake * 0.6;
    }
    ctx.save();
    ctx.translate(Math.round(shx), Math.round(shy));

    this._drawSky(ctx);
    this._drawBirds(ctx);
    this._drawClouds(ctx);
    this._drawMountains(ctx);
    this._drawMist(ctx);
    this._drawHills(ctx);
    this._drawTrees(ctx);
    this._drawGround(ctx);
    this._drawDecor(ctx);
    this._drawPath(ctx);
    this._drawSigns(ctx);
    this._drawButterflies(ctx);

    if (this.boss) this._drawBoss(ctx, this.boss);
    if (this.target) this._drawTarget(ctx, this.target);
    this._drawPlayer(ctx);
    this._drawFx(ctx);
    this._drawForeground(ctx);
    this._drawMotes(ctx);

    ctx.restore();

    // 暗角
    var vg = ctx.createRadialGradient(W / 2, H / 2, 190, W / 2, H / 2, 420);
    vg.addColorStop(0, "rgba(12,24,54,0)");
    vg.addColorStop(1, "rgba(12,24,54,0.18)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    if (this.redFlash > 0) {
      ctx.fillStyle = "rgba(229,72,77," + (this.redFlash * 0.35).toFixed(3) + ")";
      ctx.fillRect(0, 0, W, H);
    }
    if (this.koFlash > 0) {
      ctx.fillStyle = "rgba(255,255,255," + (this.koFlash * 0.85).toFixed(3) + ")";
      ctx.fillRect(0, 0, W, H);
    }
  };

  /* ============================ 天空 ============================ */
  World.prototype._drawSky = function (ctx) {
    var g = ctx.createLinearGradient(0, 0, 0, 220);
    g.addColorStop(0, "#37a9e8");
    g.addColorStop(0.38, "#5fc6f5");
    g.addColorStop(0.72, "#9fe1fb");
    g.addColorStop(1, "#e4f9ff");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, 232);
    // 太阳与光晕
    var sx = 505, sy = 42;
    var sg = ctx.createRadialGradient(sx, sy, 4, sx, sy, 130);
    sg.addColorStop(0, "rgba(255,253,232,0.95)");
    sg.addColorStop(0.22, "rgba(255,247,205,0.55)");
    sg.addColorStop(1, "rgba(255,247,205,0)");
    ctx.fillStyle = sg;
    ctx.fillRect(sx - 140, sy - 140, 280, 280);
    ctx.beginPath();
    ctx.arc(sx, sy, 12, 0, TAU);
    ctx.fillStyle = "#fffbe8";
    ctx.fill();
  };

  World.prototype._drawBirds = function (ctx) {
    ctx.save();
    ctx.strokeStyle = "rgba(50,74,116,0.55)";
    ctx.lineWidth = 1.2;
    ctx.lineCap = "round";
    for (var i = 0; i < 4; i++) {
      var bx = ((this.t * 9 + i * 110 + 40) % 780) - 70;
      var by = 62 + i * 13 + Math.sin(this.t * 1.6 + i) * 4;
      var flap = Math.sin(this.t * 7 + i * 2) * 2.6;
      var s = 0.8 + (i % 2) * 0.3;
      ctx.beginPath();
      ctx.moveTo(bx - 7 * s, by - flap * s);
      ctx.quadraticCurveTo(bx - 3 * s, by - 1.5 * s, bx, by);
      ctx.quadraticCurveTo(bx + 3 * s, by - 1.5 * s, bx + 7 * s, by - flap * s);
      ctx.stroke();
    }
    ctx.restore();
  };

  World.prototype._drawClouds = function (ctx) {
    var i, c, x;
    var offFar = this.scroll * 0.03;
    for (i = 0; i < CLOUDS_FAR.length; i++) {
      c = CLOUDS_FAR[i];
      x = ((c.x - offFar) % CLOUD_PERIOD + CLOUD_PERIOD) % CLOUD_PERIOD - 100;
      this._cloud(ctx, Math.round(x), c.y + Math.sin(this.t * 0.35 + i) * 1.5, c.s, 0.72);
    }
    var offNear = this.scroll * 0.065;
    for (i = 0; i < CLOUDS_NEAR.length; i++) {
      c = CLOUDS_NEAR[i];
      x = ((c.x - offNear) % CLOUD_PERIOD + CLOUD_PERIOD) % CLOUD_PERIOD - 130;
      this._cloud(ctx, Math.round(x), c.y + Math.sin(this.t * 0.3 + i * 1.7) * 2, c.s, 0.96);
    }
  };

  World.prototype._cloud = function (ctx, x, y, s, alpha) {
    var puffs = [[14, 16, 13], [32, 9, 17], [52, 12, 15], [70, 18, 12], [44, 20, 13]];
    var base = [0, 20, 86, 15];
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.globalAlpha = alpha;
    // 底部阴影
    ctx.fillStyle = "#cfe6f8";
    var i;
    for (i = 0; i < puffs.length; i++) {
      ctx.beginPath(); ctx.arc(puffs[i][0], puffs[i][1] + 3.5, puffs[i][2], 0, TAU); ctx.fill();
    }
    rr(ctx, base[0], base[1] + 3, base[2], base[3], 7); ctx.fill();
    // 云体
    ctx.fillStyle = "#ffffff";
    for (i = 0; i < puffs.length; i++) {
      ctx.beginPath(); ctx.arc(puffs[i][0], puffs[i][1], puffs[i][2], 0, TAU); ctx.fill();
    }
    rr(ctx, base[0], base[1], base[2], base[3], 7); ctx.fill();
    // 高光
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.beginPath(); ctx.ellipse(30, 5, 10, 4.5, -0.2, 0, TAU); ctx.fill();
    ctx.restore();
  };

  /* ============================ 山脉 ============================ */
  World.prototype._drawMountains = function (ctx) {
    this._mountainRange(ctx, FAR_PEAKS, this.scroll * 0.09, FAR_PERIOD, 178, {
      fill: "#b8cdea", shade: "#a3bce0", snow: "#f8fbff", snowShade: "#d7e6f7", outline: "rgba(70,96,140,0.5)", lw: 0.9
    });
    this._mountainRange(ctx, MID_PEAKS, this.scroll * 0.15 + 170, MID_PERIOD, 182, {
      fill: "#93b0d8", shade: "#7d9ccb", snow: "#ffffff", snowShade: "#d2e2f4", outline: "rgba(52,78,122,0.6)", lw: 1.0
    });
    this._mountainRange(ctx, NEAR_PEAKS, this.scroll * 0.21 + 60, NEAR_PERIOD, 186, {
      fill: "#7698c6", shade: "#6184b4", snow: "#ffffff", snowShade: "#c4d8ee", outline: "rgba(40,62,104,0.72)", lw: 1.15
    });
  };

  World.prototype._mountainRange = function (ctx, peaks, off, period, baseY, c) {
    ctx.save();
    ctx.lineJoin = "round";
    var mod = ((off % period) + period) % period;
    for (var k = -1; k <= 1; k++) {
      for (var i = 0; i < peaks.length; i++) {
        var p = peaks[i];
        var px = p.x + k * period - mod;
        if (px < -160 || px > W + 160) continue;
        var topY = baseY - p.h;
        var hw = p.w / 2;
        // 主轮廓
        ctx.beginPath();
        ctx.moveTo(px - hw, baseY);
        ctx.lineTo(px - hw * 0.62, baseY - p.h * 0.4);
        ctx.lineTo(px - hw * 0.34, topY + p.h * 0.24);
        ctx.lineTo(px, topY);
        ctx.lineTo(px + hw * 0.3, topY + p.h * 0.22);
        ctx.lineTo(px + hw * 0.58, baseY - p.h * 0.38);
        ctx.lineTo(px + hw, baseY);
        ctx.closePath();
        ctx.fillStyle = c.fill;
        ctx.fill();
        // 背光面
        ctx.beginPath();
        ctx.moveTo(px, topY);
        ctx.lineTo(px + hw * 0.3, topY + p.h * 0.22);
        ctx.lineTo(px + hw * 0.58, baseY - p.h * 0.38);
        ctx.lineTo(px + hw, baseY);
        ctx.lineTo(px + hw * 0.16, baseY);
        ctx.lineTo(px + hw * 0.06, topY + p.h * 0.46);
        ctx.closePath();
        ctx.fillStyle = c.shade;
        ctx.fill();
        // 山脊线
        ctx.beginPath();
        ctx.moveTo(px, topY);
        ctx.lineTo(px - hw * 0.06, topY + p.h * 0.3);
        ctx.lineTo(px + hw * 0.02, topY + p.h * 0.5);
        ctx.strokeStyle = "rgba(40,62,104,0.22)";
        ctx.lineWidth = 1;
        ctx.stroke();
        // 雪顶
        ctx.beginPath();
        ctx.moveTo(px - hw * 0.34, topY + p.h * 0.24);
        ctx.lineTo(px - hw * 0.2, topY + p.h * 0.33);
        ctx.lineTo(px - hw * 0.1, topY + p.h * 0.22);
        ctx.lineTo(px - hw * 0.02, topY + p.h * 0.35);
        ctx.lineTo(px + hw * 0.06, topY + p.h * 0.24);
        ctx.lineTo(px + hw * 0.14, topY + p.h * 0.32);
        ctx.lineTo(px + hw * 0.3, topY + p.h * 0.22);
        ctx.lineTo(px, topY);
        ctx.closePath();
        ctx.fillStyle = c.snow;
        ctx.fill();
        // 雪面阴影
        ctx.beginPath();
        ctx.moveTo(px + hw * 0.02, topY + p.h * 0.35);
        ctx.lineTo(px + hw * 0.06, topY + p.h * 0.24);
        ctx.lineTo(px + hw * 0.14, topY + p.h * 0.32);
        ctx.lineTo(px + hw * 0.3, topY + p.h * 0.22);
        ctx.lineTo(px + hw * 0.14, topY + p.h * 0.4);
        ctx.closePath();
        ctx.fillStyle = c.snowShade;
        ctx.fill();
        // 外轮廓
        ctx.beginPath();
        ctx.moveTo(px - hw, baseY);
        ctx.lineTo(px - hw * 0.62, baseY - p.h * 0.4);
        ctx.lineTo(px - hw * 0.34, topY + p.h * 0.24);
        ctx.lineTo(px, topY);
        ctx.lineTo(px + hw * 0.3, topY + p.h * 0.22);
        ctx.lineTo(px + hw * 0.58, baseY - p.h * 0.38);
        ctx.lineTo(px + hw, baseY);
        ctx.strokeStyle = c.outline;
        ctx.lineWidth = c.lw;
        ctx.stroke();
      }
    }
    ctx.restore();
  };

  World.prototype._drawMist = function (ctx) {
    var g = ctx.createLinearGradient(0, 150, 0, 200);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.45, "rgba(255,255,255,0.5)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 150, W, 52);
  };

  /* ============================ 山丘 ============================ */
  World.prototype._drawHills = function (ctx) {
    this._hill(ctx, this.scroll * 0.28, 191, 13, 560, 0, "#93e07e", "#7ad466", "rgba(50,130,62,0.55)", 1.0, "rgba(205,248,175,0.85)");
    this._hill(ctx, this.scroll * 0.37 + 140, 199, 11, 430, 1.7, "#73d35e", "#5cbb4c", "rgba(36,102,50,0.7)", 1.1, "rgba(170,238,140,0.8)");
  };

  World.prototype._hill = function (ctx, off, baseY, amp, period, phase, fillA, fillB, outline, lw, highlight) {
    var x, y;
    var g = ctx.createLinearGradient(0, baseY - amp, 0, baseY + 34);
    g.addColorStop(0, fillA);
    g.addColorStop(1, fillB);
    ctx.beginPath();
    ctx.moveTo(-20, baseY + 50);
    for (x = -20; x <= W + 20; x += 14) {
      var wx = x + off;
      y = baseY - Math.sin(wx / period * TAU + phase) * amp - Math.sin(wx / period * TAU * 2 + phase * 1.3) * (amp * 0.4);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W + 20, baseY + 50);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    // 顶边高光
    ctx.beginPath();
    for (x = -20; x <= W + 20; x += 14) {
      var wx2 = x + off + 16;
      y = baseY - Math.sin(wx2 / period * TAU + phase) * amp - Math.sin(wx2 / period * TAU * 2 + phase * 1.3) * (amp * 0.4) + 2.2;
      if (x === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = highlight;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    // 顶边描边
    ctx.beginPath();
    for (x = -20; x <= W + 20; x += 14) {
      var wx3 = x + off;
      y = baseY - Math.sin(wx3 / period * TAU + phase) * amp - Math.sin(wx3 / period * TAU * 2 + phase * 1.3) * (amp * 0.4);
      if (x === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = outline;
    ctx.lineWidth = lw;
    ctx.stroke();
  };

  /* ============================ 树 ============================ */
  World.prototype._drawTrees = function (ctx) {
    var i, tr, x;
    var offB = this.scroll * 0.5;
    ctx.save();
    ctx.globalAlpha = 0.86;
    for (i = 0; i < TREES_BACK.length; i++) {
      tr = TREES_BACK[i];
      x = ((tr.wx - offB) % TREE_BACK_PERIOD + TREE_BACK_PERIOD) % TREE_BACK_PERIOD - 80;
      if (x < -70 || x > W + 70) continue;
      this._tree(ctx, Math.round(x), Math.round(tr.baseY), tr.s, tr.kind, true);
    }
    ctx.restore();
    var offF = this.scroll * 0.62;
    for (i = 0; i < TREES_FRONT.length; i++) {
      tr = TREES_FRONT[i];
      x = ((tr.wx - offF) % TREE_FRONT_PERIOD + TREE_FRONT_PERIOD) % TREE_FRONT_PERIOD - 90;
      if (x < -80 || x > W + 80) continue;
      this._tree(ctx, Math.round(x), Math.round(tr.baseY), tr.s, tr.kind, false);
    }
  };

  World.prototype._tree = function (ctx, x, baseY, s, kind, back) {
    ctx.save();
    ctx.translate(x, baseY);
    ctx.scale(s, s);
    ctx.lineJoin = "round";
    var sway = Math.sin(this.t * 1.1 + x * 0.05) * 1.2;
    // 地面阴影
    ctx.fillStyle = "rgba(28,88,40,0.28)";
    ctx.beginPath();
    ctx.ellipse(0, 2, 26, 6.5, 0, 0, TAU);
    ctx.fill();
    // 树干
    var tg = ctx.createLinearGradient(-6, 0, 6, 0);
    tg.addColorStop(0, "#a36c38");
    tg.addColorStop(0.5, "#8a5829");
    tg.addColorStop(1, "#6b421c");
    ctx.beginPath();
    ctx.moveTo(-5.5, 0);
    ctx.lineTo(-4.5, -20);
    ctx.lineTo(-8, -27);
    ctx.lineTo(-2.5, -23);
    ctx.lineTo(-1.5, -30);
    ctx.lineTo(2.5, -30);
    ctx.lineTo(3, -23);
    ctx.lineTo(8.5, -27);
    ctx.lineTo(4.5, -20);
    ctx.lineTo(5.5, 0);
    ctx.closePath();
    fs(ctx, tg, 1.3);
    // 树皮纹理
    ctx.beginPath();
    ctx.moveTo(-1.5, -18); ctx.lineTo(-1, -8);
    ctx.moveTo(2, -14); ctx.lineTo(2.4, -6);
    ctx.strokeStyle = "rgba(70,40,15,0.35)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.translate(sway * 0.4, 0);

    if (kind === 1) {
      // 松树
      for (var k = 0; k < 3; k++) {
        var y0 = -18 - k * 15;
        var hw = 25 - k * 5.5;
        var pg = ctx.createLinearGradient(-hw, y0 - 28, hw, y0);
        pg.addColorStop(0, back ? "#2f8a52" : "#3cae60");
        pg.addColorStop(1, back ? "#1f6a40" : "#237a48");
        ctx.beginPath();
        ctx.moveTo(0, y0 - 30);
        ctx.lineTo(-hw, y0);
        ctx.quadraticCurveTo(0, y0 + 5, hw, y0);
        ctx.closePath();
        fs(ctx, pg, 1.5);
        // 亮面
        ctx.beginPath();
        ctx.moveTo(0, y0 - 28);
        ctx.lineTo(-hw + 5, y0 - 2);
        ctx.lineTo(-hw * 0.35, y0 - 1);
        ctx.closePath();
        ctx.fillStyle = back ? "rgba(110,205,130,0.35)" : "rgba(120,225,140,0.5)";
        ctx.fill();
      }
      // 树尖高光
      ctx.beginPath();
      ctx.moveTo(0, -80); ctx.lineTo(-6, -68); ctx.lineTo(-1, -70); ctx.lineTo(0, -63); ctx.lineTo(3, -70); ctx.lineTo(7, -68);
      ctx.closePath();
      fs(ctx, back ? "#4aa864" : "#6ad97c", 1);
    } else {
      // 阔叶树：先描边再分层填充
      var blobs = [[-15, -34, 16.5], [15, -36, 15.5], [0, -50, 20], [-8, -42, 15], [9, -44, 15]];
      var i;
      for (i = 0; i < blobs.length; i++) {
        ctx.beginPath();
        ctx.arc(blobs[i][0], blobs[i][1], blobs[i][2], 0, TAU);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.6;
        ctx.stroke();
      }
      ctx.fillStyle = back ? "#2b8f4a" : "#2f9a50";
      for (i = 0; i < blobs.length; i++) {
        ctx.beginPath();
        ctx.arc(blobs[i][0], blobs[i][1], blobs[i][2], 0, TAU);
        ctx.fill();
      }
      // 中间调
      ctx.fillStyle = back ? "#3aa65a" : "#43b862";
      ctx.beginPath(); ctx.arc(-6, -52, 15, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(8, -45, 12, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(-14, -36, 11, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(15, -38, 10, 0, TAU); ctx.fill();
      // 高光
      ctx.fillStyle = back ? "#5cc474" : "#6fdd80";
      ctx.beginPath(); ctx.arc(-9, -58, 9, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(3, -52, 6, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(-17, -41, 6, 0, TAU); ctx.fill();
      // 叶片斑点
      ctx.fillStyle = back ? "rgba(150,235,165,0.4)" : "rgba(175,245,185,0.55)";
      ctx.beginPath(); ctx.arc(-11, -63, 2.6, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(-19, -46, 2.2, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(11, -50, 2.4, 0, TAU); ctx.fill();
    }
    ctx.restore();
  };

  /* ============================ 地面 ============================ */
  World.prototype._drawGround = function (ctx) {
    var g = ctx.createLinearGradient(0, 172, 0, 360);
    g.addColorStop(0, "#8ade6a");
    g.addColorStop(0.28, "#74d358");
    g.addColorStop(0.6, "#63c64f");
    g.addColorStop(1, "#51b244");
    ctx.fillStyle = g;
    ctx.fillRect(0, 174, W, 186);
    // 顶部柔光
    ctx.fillStyle = "rgba(225,250,190,0.4)";
    ctx.fillRect(0, 174, W, 3);
    // 草地斑块
    for (var i = 0; i < 12; i++) {
      var px = ((i * 137 - this.scroll * 0.9) % 1500 + 1500) % 1500 - 90;
      var py = 182 + (i % 5) * 9;
      ctx.fillStyle = i % 2 ? "rgba(180,240,140,0.22)" : "rgba(40,130,55,0.12)";
      ctx.beginPath();
      ctx.ellipse(px, py, 42, 4.2, 0, 0, TAU);
      ctx.fill();
    }
  };

  /* ============================ 装饰 ============================ */
  World.prototype._drawDecor = function (ctx) {
    var off = this.scroll;
    for (var i = 0; i < DECOR.length; i++) {
      var d = DECOR[i];
      var x = ((d.wx - off) % DECOR_PERIOD + DECOR_PERIOD) % DECOR_PERIOD - 60;
      if (x < -44 || x > W + 44) continue;
      if (d.type === "flower") this._flower(ctx, Math.round(x), Math.round(d.y), d.c, d.s, d.ph);
      else if (d.type === "tuft") this._tuft(ctx, Math.round(x), Math.round(d.y), d.s, d.ph);
      else this._bush(ctx, Math.round(x), Math.round(d.y), d.s);
    }
    // 背景小方块怪
    var cols = ["#6fd3c9", "#7fb2ea", "#e98fc0"];
    for (var j = 0; j < AMBIENT.length; j++) {
      var a = AMBIENT[j];
      var ax = ((a.wx - this.scroll * 0.78) % AMBIENT_PERIOD + AMBIENT_PERIOD) % AMBIENT_PERIOD - 50;
      if (ax < -30 || ax > W + 30) continue;
      var ay = a.y + Math.sin(this.t * 1.6 + a.phase) * 2;
      this._miniCube(ctx, Math.round(ax), Math.round(ay), cols[a.hue], 13, a.phase);
    }
  };

  World.prototype._flower = function (ctx, x, y, c, s, ph) {
    var petals = ["#ffffff", "#ffe066", "#ffb3d1", "#c9b6ff"][c % 4];
    var sway = Math.sin(this.t * 1.4 + (ph || 0)) * 0.07;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.rotate(sway);
    ctx.lineJoin = "round";
    // 茎
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(1.5, -5, 0, -9);
    ctx.strokeStyle = "#2f8a40";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // 叶
    ctx.beginPath();
    ctx.ellipse(-2.6, -3.4, 3.2, 1.5, -0.5, 0, TAU);
    ctx.fillStyle = "#46a850";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(2.6, -4.6, 2.8, 1.3, 0.5, 0, TAU);
    ctx.fill();
    // 花瓣
    for (var i = 0; i < 5; i++) {
      var a = -Math.PI / 2 + i * TAU / 5;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 4, -10 + Math.sin(a) * 4, 3, 2.4, a, 0, TAU);
      ctx.fillStyle = petals;
      ctx.fill();
      ctx.strokeStyle = "rgba(42,36,64,0.28)";
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, -10, 2.1, 0, TAU);
    ctx.fillStyle = c === 1 ? "#f08a2a" : "#ffd23f";
    ctx.fill();
    ctx.strokeStyle = "rgba(42,36,64,0.35)";
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  };

  World.prototype._tuft = function (ctx, x, y, s, ph) {
    var sway = Math.sin(this.t * 1.8 + (ph || 0)) * 0.1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.rotate(sway);
    ctx.lineCap = "round";
    var blades = [[-5, -9, "#2f8f42"], [-1, -12, "#3fa94e"], [3, -11, "#2f8f42"], [7, -8, "#4cb85a"]];
    for (var i = 0; i < blades.length; i++) {
      ctx.beginPath();
      ctx.moveTo(blades[i][0] * 0.4, 0);
      ctx.quadraticCurveTo(blades[i][0] * 0.7, blades[i][1] * 0.5, blades[i][0] * 1.1, blades[i][1]);
      ctx.strokeStyle = blades[i][2];
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
    ctx.restore();
  };

  World.prototype._bush = function (ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.lineJoin = "round";
    ctx.fillStyle = "rgba(28,88,40,0.22)";
    ctx.beginPath();
    ctx.ellipse(0, 2, 22, 5, 0, 0, TAU);
    ctx.fill();
    var blobs = [[-11, -8, 11], [11, -8, 11], [0, -14, 13]];
    for (var i = 0; i < blobs.length; i++) {
      ctx.beginPath();
      ctx.arc(blobs[i][0], blobs[i][1], blobs[i][2], 0, TAU);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.fillStyle = "#2f9a50";
    for (i = 0; i < blobs.length; i++) {
      ctx.beginPath();
      ctx.arc(blobs[i][0], blobs[i][1], blobs[i][2], 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = "#45b862";
    ctx.beginPath(); ctx.arc(-3, -15, 9, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(-12, -8, 6, 0, TAU); ctx.fill();
    ctx.fillStyle = "#6fdd80";
    ctx.beginPath(); ctx.arc(-5, -19, 5, 0, TAU); ctx.fill();
    // 小浆果
    ctx.fillStyle = "#ff8fa3";
    ctx.beginPath(); ctx.arc(8, -13, 1.8, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(12, -6, 1.8, 0, TAU); ctx.fill();
    ctx.restore();
  };

  World.prototype._miniCube = function (ctx, x, y, color, size, phase) {
    var w = size, h = size * 0.9;
    var hop = Math.abs(Math.sin(this.t * 2.2 + (phase || 0))) * 2;
    ctx.save();
    ctx.translate(x, y - hop);
    ctx.lineJoin = "round";
    ctx.fillStyle = "rgba(25,80,40,0.25)";
    ctx.beginPath();
    ctx.ellipse(0, 2 + hop, w * 0.6, 2.6, 0, 0, TAU);
    ctx.fill();
    // 顶面
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h + 3);
    ctx.lineTo(-w / 2 + 3, -h - 1);
    ctx.lineTo(w / 2 + 3, -h - 1);
    ctx.lineTo(w / 2, -h + 3);
    ctx.closePath();
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.fill();
    ctx.strokeStyle = "rgba(42,36,64,0.5)";
    ctx.lineWidth = 1;
    ctx.stroke();
    // 正面
    ctx.beginPath();
    rr(ctx, -w / 2, -h + 3, w, h - 1, 3);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = "rgba(42,36,64,0.55)";
    ctx.lineWidth = 1.1;
    ctx.stroke();
    // 高光
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.beginPath();
    ctx.ellipse(-w * 0.18, -h + 6.5, w * 0.2, 1.8, 0, 0, TAU);
    ctx.fill();
    // 眼睛
    var blink = Math.sin(this.t * 1.3 + (phase || 0)) > 0.95;
    ctx.fillStyle = INK;
    if (blink) {
      ctx.fillRect(-w * 0.28, -h * 0.5 + 1, 2.2, 0.9);
      ctx.fillRect(w * 0.12, -h * 0.5 + 1, 2.2, 0.9);
    } else {
      ctx.beginPath(); ctx.ellipse(-w * 0.2, -h * 0.5 + 1.5, 1.3, 1.8, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(w * 0.2, -h * 0.5 + 1.5, 1.3, 1.8, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
  };

  /* ============================ 土路 ============================ */
  World.prototype._drawPath = function (ctx) {
    var self = this;
    var x, y;
    function topY(px) { return PATH_TOP + Math.sin((px + self.scroll) / 46) * 2.2; }
    function botY(px) { return PATH_BOT + Math.sin((px + self.scroll) / 58 + 1.4) * 2.4; }
    ctx.beginPath();
    ctx.moveTo(-10, topY(-10));
    for (x = -10; x <= W + 10; x += 12) ctx.lineTo(x, topY(x));
    for (x = W + 10; x >= -10; x -= 12) ctx.lineTo(x, botY(x));
    ctx.closePath();
    var g = ctx.createLinearGradient(0, PATH_TOP, 0, PATH_BOT);
    g.addColorStop(0, "#f8cd8f");
    g.addColorStop(0.45, "#eab066");
    g.addColorStop(1, "#d99a52");
    ctx.fillStyle = g;
    ctx.fill();

    ctx.save();
    ctx.clip();
    // 路面亮带
    ctx.fillStyle = "rgba(255,236,200,0.4)";
    for (var k = 0; k < 8; k++) {
      var lx = ((k * 101 - this.scroll) % 800 + 800) % 800 - 80;
      ctx.beginPath();
      ctx.ellipse(lx, PATH_TOP + 16, 30, 2.6, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(lx + 40, PATH_TOP + 40, 24, 2.2, 0, 0, TAU);
      ctx.fill();
    }
    // 车辙
    ctx.strokeStyle = "rgba(150,95,45,0.22)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (x = -10; x <= W + 10; x += 16) {
      y = PATH_TOP + 26 + Math.sin((x + this.scroll) / 70) * 2;
      if (x === -10) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // 碎石
    for (var i = 0; i < PATH_PEBBLES.length; i++) {
      var p = PATH_PEBBLES[i];
      var px = ((p.wx - this.scroll) % PATH_PERIOD + PATH_PERIOD) % PATH_PERIOD - 40;
      if (px < -20 || px > W + 20) continue;
      ctx.fillStyle = "rgba(130,80,40,0.3)";
      ctx.beginPath();
      ctx.ellipse(px + 0.8, p.y + 1.2, p.s * 2.2, p.s * 1.1, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = p.kind ? "#f6d7a8" : "#c98f52";
      ctx.beginPath();
      ctx.ellipse(px, p.y, p.s * 2, p.s * 1.1, 0, 0, TAU);
      ctx.fill();
      if (p.kind) {
        ctx.fillStyle = "rgba(255,255,255,0.6)";
        ctx.beginPath();
        ctx.ellipse(px - 0.6, p.y - 0.5, p.s * 0.8, p.s * 0.4, 0, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();

    // 路沿描边
    ctx.beginPath();
    for (x = -10; x <= W + 10; x += 12) {
      y = topY(x);
      if (x === -10) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "#8a5a2c";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    for (x = -10; x <= W + 10; x += 12) {
      y = botY(x);
      if (x === -10) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // 上沿高光
    ctx.beginPath();
    for (x = -10; x <= W + 10; x += 12) {
      y = topY(x) + 2.2;
      if (x === -10) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "rgba(255,232,190,0.8)";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 路沿草叶（上沿）
    ctx.lineCap = "round";
    for (var j = 0; j < 26; j++) {
      var gx = ((j * 53 - this.scroll) % 1380 + 1380) % 1380 - 40;
      if (gx < -10 || gx > W + 10) continue;
      var gy = topY(gx);
      ctx.beginPath();
      ctx.moveTo(gx - 3, gy + 1.5);
      ctx.quadraticCurveTo(gx - 4, gy - 4, gx - 5, gy - 6.5);
      ctx.moveTo(gx, gy + 1.5);
      ctx.quadraticCurveTo(gx + 0.5, gy - 4, gx + 2, gy - 7);
      ctx.moveTo(gx + 3, gy + 1.5);
      ctx.quadraticCurveTo(gx + 4.5, gy - 3, gx + 6, gy - 5);
      ctx.strokeStyle = j % 2 ? "#3f9a45" : "#55b850";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    // 下沿草叶
    for (var m = 0; m < 22; m++) {
      var gx2 = ((m * 61 - this.scroll) % 1380 + 1380) % 1380 - 40;
      if (gx2 < -10 || gx2 > W + 10) continue;
      var gy2 = botY(gx2);
      ctx.beginPath();
      ctx.moveTo(gx2 - 2, gy2 - 1);
      ctx.quadraticCurveTo(gx2 - 3, gy2 + 4, gx2 - 4.5, gy2 + 6);
      ctx.moveTo(gx2 + 2, gy2 - 1);
      ctx.quadraticCurveTo(gx2 + 2.5, gy2 + 4, gx2 + 4, gy2 + 6.5);
      ctx.strokeStyle = "#3f9a45";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  };

  /* ============================ 路牌 ============================ */
  World.prototype._drawSigns = function (ctx) {
    for (var i = 0; i < SIGNS.length; i++) {
      var x = ((SIGNS[i].wx - this.scroll * 0.95) % SIGN_PERIOD + SIGN_PERIOD) % SIGN_PERIOD - 60;
      if (x < -50 || x > W + 50) continue;
      this._signpost(ctx, Math.round(x), 207);
    }
  };

  World.prototype._signpost = function (ctx, x, baseY) {
    ctx.save();
    ctx.translate(x, baseY);
    ctx.lineJoin = "round";
    ctx.fillStyle = "rgba(50,35,20,0.28)";
    ctx.beginPath();
    ctx.ellipse(0, 1, 15, 4.5, 0, 0, TAU);
    ctx.fill();
    // 木桩
    var pg = ctx.createLinearGradient(-5, 0, 5, 0);
    pg.addColorStop(0, "#b98245");
    pg.addColorStop(0.5, "#a26a33");
    pg.addColorStop(1, "#7c4c22");
    ctx.beginPath();
    rr(ctx, -4.5, -50, 9, 51, 2.5);
    fs(ctx, pg, 1.5);
    // 木纹
    ctx.beginPath();
    ctx.moveTo(-1.5, -44); ctx.lineTo(-1.2, -30);
    ctx.moveTo(1.8, -36); ctx.lineTo(2, -18);
    ctx.moveTo(-1, -22); ctx.lineTo(-0.8, -8);
    ctx.strokeStyle = "rgba(70,40,15,0.35)";
    ctx.lineWidth = 1;
    ctx.stroke();
    // 上牌
    var b1 = ctx.createLinearGradient(0, -70, 0, -54);
    b1.addColorStop(0, "#ffbe5c");
    b1.addColorStop(1, "#f09a34");
    ctx.beginPath();
    ctx.moveTo(-24, -70);
    ctx.lineTo(20, -70);
    ctx.lineTo(27, -62);
    ctx.lineTo(20, -54);
    ctx.lineTo(-24, -54);
    ctx.closePath();
    fs(ctx, b1, 1.5);
    ctx.beginPath();
    ctx.moveTo(-20, -67.5); ctx.lineTo(17, -67.5);
    ctx.strokeStyle = "rgba(255,240,200,0.8)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // 牌上符号
    ctx.fillStyle = "rgba(90,50,15,0.55)";
    rr(ctx, -16, -64, 14, 2.6, 1.3); ctx.fill();
    rr(ctx, -16, -60, 20, 2.6, 1.3); ctx.fill();
    // 下牌
    var b2 = ctx.createLinearGradient(0, -52, 0, -39);
    b2.addColorStop(0, "#f2a23c");
    b2.addColorStop(1, "#dd8626");
    ctx.beginPath();
    ctx.moveTo(-17, -52);
    ctx.lineTo(21, -52);
    ctx.lineTo(21, -39);
    ctx.lineTo(-17, -39);
    ctx.lineTo(-23, -45.5);
    ctx.closePath();
    fs(ctx, b2, 1.5);
    ctx.fillStyle = "rgba(90,50,15,0.5)";
    rr(ctx, -12, -48.5, 22, 2.4, 1.2); ctx.fill();
    rr(ctx, -12, -44.5, 14, 2.4, 1.2); ctx.fill();
    // 钉子
    ctx.fillStyle = "#5a3a1c";
    ctx.beginPath(); ctx.arc(-1, -62, 1.3, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(-1, -45.5, 1.3, 0, TAU); ctx.fill();
    // 桩脚草
    this._tuft(ctx, -7, 0, 0.9, 1);
    this._tuft(ctx, 7, 0, 0.8, 2);
    ctx.restore();
  };

  /* ============================ 蝴蝶与光点 ============================ */
  World.prototype._drawButterflies = function (ctx) {
    var cols = ["#ffe066", "#ffb3d1", "#9fdcff"];
    for (var i = 0; i < 3; i++) {
      var bx = ((this.t * 15 + i * 260 + 120) % 820) - 70;
      var by = 158 + i * 14 + Math.sin(this.t * 1.4 + i * 1.3) * 9;
      var flap = Math.abs(Math.sin(this.t * 16 + i * 2));
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(Math.sin(this.t * 2 + i) * 0.25);
      ctx.fillStyle = cols[i];
      ctx.strokeStyle = "rgba(42,36,64,0.45)";
      ctx.lineWidth = 0.9;
      // 上翅
      ctx.beginPath();
      ctx.ellipse(-3.4, -1.4, 4.2 * (0.4 + flap * 0.6), 3.4, -0.5, 0, TAU);
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(3.4, -1.4, 4.2 * (0.4 + flap * 0.6), 3.4, 0.5, 0, TAU);
      ctx.fill(); ctx.stroke();
      // 下翅
      ctx.beginPath();
      ctx.ellipse(-2.6, 2.2, 2.6 * (0.4 + flap * 0.6), 2.2, -0.3, 0, TAU);
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(2.6, 2.2, 2.6 * (0.4 + flap * 0.6), 2.2, 0.3, 0, TAU);
      ctx.fill(); ctx.stroke();
      // 身体
      ctx.beginPath();
      ctx.ellipse(0, 0.4, 1, 3.4, 0, 0, TAU);
      ctx.fillStyle = "#3b3350";
      ctx.fill();
      ctx.restore();
    }
  };

  World.prototype._drawMotes = function (ctx) {
    for (var i = 0; i < 14; i++) {
      var mx = ((i * 137 + Math.sin(this.t * 0.3 + i) * 34) % 640 + 640) % 640;
      var my = 118 + ((i * 53) % 196) + Math.sin(this.t * 0.8 + i * 1.7) * 10;
      var a = 0.2 + 0.22 * Math.sin(this.t * 1.5 + i * 2.1);
      if (a <= 0.02) continue;
      ctx.beginPath();
      ctx.arc(mx, my, 1.1 + (i % 3) * 0.4, 0, TAU);
      ctx.fillStyle = i % 3 === 0 ? "rgba(255,250,200," + a.toFixed(3) + ")" : "rgba(255,255,255," + a.toFixed(3) + ")";
      ctx.fill();
    }
  };

  /* ============================ 前景草带 ============================ */
  World.prototype._drawForeground = function (ctx) {
    var x;
    var g = ctx.createLinearGradient(0, 252, 0, 360);
    g.addColorStop(0, "#57b84a");
    g.addColorStop(0.4, "#4aa843");
    g.addColorStop(1, "#37903a");
    ctx.beginPath();
    ctx.moveTo(0, 254);
    for (x = 0; x <= W; x += 12) {
      ctx.lineTo(x, 253 + Math.sin((x + this.scroll * 1.25) / 38) * 2.2);
    }
    ctx.lineTo(W, 360);
    ctx.lineTo(0, 360);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = "#2b7a37";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // 顶部受光
    ctx.beginPath();
    for (x = 0; x <= W; x += 12) {
      var y = 255.5 + Math.sin((x + this.scroll * 1.25) / 38) * 2.2;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "rgba(150,225,120,0.5)";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    var off = this.scroll * 1.25;
    for (var i = 0; i < FG_BLADES.length; i++) {
      var b = FG_BLADES[i];
      var bx = ((b.wx - off) % FG_PERIOD + FG_PERIOD) % FG_PERIOD - 50;
      if (bx < -20 || bx > W + 20) continue;
      if (b.c === 0) this._tuft(ctx, Math.round(bx), Math.round(b.y), b.s * 1.3, b.ph);
      else if (b.c === 1) this._flower(ctx, Math.round(bx), Math.round(b.y), 0, b.s * 1.15, b.ph);
      else this._flower(ctx, Math.round(bx), Math.round(b.y), 2, b.s * 1.15, b.ph);
    }
  };

  /* ============================ 角色：凌风 / 绯月 ============================ */
  World.prototype._drawPlayer = function (ctx) {
    var p = this.player;
    var atk = p.atk;
    var atkT = atk ? atk.t / atk.dur : 0;
    var isMage = p.char === "mage";
    var x = PLAYER_X;
    var y = PLAYER_Y;
    var running = !atk || atkT > 0.72;
    var bob = running ? Math.sin(this.t * 15) * 1.7 : 0;

    if (atk && !isMage) {
      var dash = Math.sin(Math.min(1, atkT * 1.42) * Math.PI);
      x += dash * 112;
    } else if (atk && isMage) {
      x += Math.sin(Math.min(1, atkT * 2) * Math.PI) * 10;
    }
    if (p.hurtT > 0) x -= Math.sin((p.hurtT / 0.35) * Math.PI) * 16;

    // 影子
    ctx.fillStyle = "rgba(30,25,20,0.26)";
    ctx.beginPath();
    ctx.ellipse(PLAYER_X + (x - PLAYER_X) * 0.55, y + 2.5, 18, 5.2, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(30,25,20,0.16)";
    ctx.beginPath();
    ctx.ellipse(PLAYER_X + (x - PLAYER_X) * 0.55, y + 2.5, 11, 3, 0, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.translate(Math.round(x), Math.round(y + bob));
    if (p.flash > 0 && Math.floor(p.flash * 30) % 2 === 0) ctx.globalAlpha = 0.55;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    if (isMage) this._drawMage(ctx, atk, atkT, running);
    else this._drawYaochuan(ctx, atk, atkT, running);
    ctx.restore();
  };

  World.prototype._drawYaochuan = function (ctx, atk, atkT, running) {
    var t = this.t;
    var step = Math.sin(t * 15);
    var la = running ? step : 0.4, lb = running ? -step : -0.4;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;

    // 飘动的围巾飘带（两条）
    var wave = Math.sin(t * 10);
    var wave2 = Math.sin(t * 10 + 1.3);
    ctx.beginPath();
    ctx.moveTo(-6, -40);
    ctx.quadraticCurveTo(-13, -42 + wave * 1.6, -22, -37 + wave * 3);
    ctx.quadraticCurveTo(-17, -36 + wave * 2, -12, -35);
    ctx.closePath();
    var cg = ctx.createLinearGradient(-24, -42, -6, -34);
    cg.addColorStop(0, "#fffdf5");
    cg.addColorStop(1, "#e9dcc0");
    fs(ctx, cg, 1.1);
    ctx.beginPath();
    ctx.moveTo(-6, -36.5);
    ctx.quadraticCurveTo(-13, -34 + wave2 * 1.4, -20, -27.5 + wave2 * 2.6);
    ctx.quadraticCurveTo(-15, -28 + wave2 * 2, -9, -32.5);
    ctx.closePath();
    fs(ctx, "#f4ecd8", 1.1);

    // 后腿
    ctx.save();
    ctx.translate(-4, -15);
    ctx.rotate(lb * 0.38);
    ctx.beginPath(); rr(ctx, -4.5, -2, 9, 16, 3.5); fs(ctx, "#2c386c");
    ctx.beginPath(); rr(ctx, -5.5, 9, 11, 7, 3); fs(ctx, "#7a4a22");
    ctx.beginPath(); rr(ctx, -5.5, 13.4, 11, 2.6, 1.2); ctx.fillStyle = "#4e2f16"; ctx.fill();
    ctx.restore();
    // 前腿
    ctx.save();
    ctx.translate(3.5, -15);
    ctx.rotate(la * 0.38);
    ctx.beginPath(); rr(ctx, -4.5, -2, 9, 16, 3.5); fs(ctx, "#36447f");
    ctx.beginPath(); rr(ctx, -5.5, 9, 11.5, 7, 3); fs(ctx, "#8a5a2e");
    ctx.beginPath(); rr(ctx, -5.5, 13.4, 11.5, 2.6, 1.2); ctx.fillStyle = "#573518"; ctx.fill();
    ctx.restore();

    // 后臂
    ctx.save();
    ctx.translate(-7, -37);
    ctx.rotate(0.5 + (running ? step * 0.35 : 0));
    ctx.beginPath(); rr(ctx, -4.5, -2, 9, 15, 4); fs(ctx, "#2f8f56");
    ctx.beginPath(); ctx.arc(0, 15, 3.8, 0, TAU); fs(ctx, "#ffd9b3");
    ctx.restore();

    // 身体
    var bg = ctx.createLinearGradient(0, -42, 0, -16);
    bg.addColorStop(0, "#5ecf86");
    bg.addColorStop(1, "#2f9158");
    ctx.beginPath(); rr(ctx, -10, -40, 21, 25, 7); fs(ctx, bg);
    ctx.beginPath();
    ctx.moveTo(1, -39); ctx.lineTo(3, -18);
    ctx.strokeStyle = "rgba(20,80,45,0.4)";
    ctx.lineWidth = 1.1;
    ctx.stroke();
    // 领口
    ctx.beginPath();
    ctx.moveTo(-5, -40); ctx.lineTo(1, -34); ctx.lineTo(6, -40); ctx.lineTo(2.5, -40); ctx.lineTo(1, -37.5); ctx.lineTo(-0.5, -40);
    ctx.closePath();
    fs(ctx, "#fffaf0", 1);
    // 围巾绕颈
    ctx.beginPath(); rr(ctx, -8.5, -42.5, 16.5, 4.6, 2.3); fs(ctx, "#fffaf0", 1.1);
    // 腰带
    ctx.beginPath(); rr(ctx, -10.5, -21, 22, 5, 2); fs(ctx, "#ffd166");
    ctx.beginPath(); rr(ctx, -0.5, -21.6, 6.5, 6.2, 1.6); fs(ctx, "#fff3c4", 1);

    // 头
    var hy = -50;
    ctx.beginPath(); ctx.arc(1, hy - 1, 10.8, 0, TAU); fs(ctx, "#e8761c");
    ctx.beginPath(); ctx.arc(2.5, hy, 9.2, 0, TAU); fs(ctx, "#ffd9b3");
    ctx.save();
    ctx.beginPath(); ctx.arc(2.5, hy, 9.2, 0, TAU); ctx.clip();
    ctx.fillStyle = "rgba(240,170,120,0.4)";
    ctx.beginPath(); ctx.ellipse(6, hy + 6.5, 10, 4.2, 0, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.beginPath(); ctx.arc(-5, hy + 1, 2.6, 0, TAU); fs(ctx, "#ffd9b3", 1.1);
    // 刘海
    ctx.beginPath();
    ctx.moveTo(-8, hy - 1);
    ctx.quadraticCurveTo(-11, hy - 9, -4, hy - 10.5);
    ctx.lineTo(-6, hy - 15.5);
    ctx.lineTo(0, hy - 11.5);
    ctx.lineTo(2.5, hy - 16.5);
    ctx.lineTo(6, hy - 11.5);
    ctx.lineTo(11.5, hy - 14);
    ctx.lineTo(10.5, hy - 8);
    ctx.quadraticCurveTo(10, hy - 4.5, 8, hy - 4.5);
    ctx.lineTo(6, hy - 7);
    ctx.lineTo(3, hy - 5);
    ctx.lineTo(0, hy - 8);
    ctx.lineTo(-3, hy - 5);
    ctx.lineTo(-5.5, hy - 7);
    ctx.closePath();
    var hg = ctx.createLinearGradient(0, hy - 17, 0, hy - 4);
    hg.addColorStop(0, "#ffb650");
    hg.addColorStop(1, "#ef8922");
    fs(ctx, hg);
    // 发丝高光
    ctx.beginPath();
    ctx.moveTo(-3, hy - 12.5);
    ctx.quadraticCurveTo(1, hy - 14, 4.5, hy - 11.5);
    ctx.strokeStyle = "rgba(255,222,150,0.85)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // 白色头带
    ctx.beginPath(); rr(ctx, -8.6, hy - 8.2, 17.8, 3.2, 1.4); fs(ctx, "#fffaf0", 1);
    var waveH = Math.sin(t * 10 + 0.6);
    ctx.beginPath();
    ctx.moveTo(-8, hy - 6.8);
    ctx.quadraticCurveTo(-13, hy - 8 + waveH * 1.6, -17, hy - 4.5 + waveH * 2.2);
    ctx.lineTo(-15, hy - 3.4 + waveH * 1.8);
    ctx.quadraticCurveTo(-12, hy - 6 + waveH, -8, hy - 4.6);
    ctx.closePath();
    fs(ctx, "#fffaf0", 1);
    // 眼睛
    ctx.fillStyle = "#2a2440";
    ctx.beginPath(); ctx.ellipse(6.6, hy + 1, 1.5, 2.5, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0.6, hy + 1, 1.5, 2.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(7.1, hy, 0.72, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(1.1, hy, 0.72, 0, TAU); ctx.fill();
    // 腮红
    ctx.fillStyle = "rgba(255,130,110,0.35)";
    ctx.beginPath(); ctx.ellipse(-1.5, hy + 5.2, 2.4, 1.4, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(8.8, hy + 5.2, 2.4, 1.4, 0, 0, TAU); ctx.fill();
    // 嘴
    ctx.beginPath();
    ctx.moveTo(2.6, hy + 5.4);
    ctx.quadraticCurveTo(4.5, hy + 7.2, 6.4, hy + 5.2);
    ctx.strokeStyle = "#7a3b2a";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;

    // 持剑手臂
    var rot = 0.92 + (running ? Math.sin(t * 15) * 0.06 : 0);
    if (atk) {
      var sw = Math.min(1, atkT * 1.5);
      rot = -1.35 + sw * 2.15;
    }
    ctx.save();
    ctx.translate(8, -36);
    ctx.rotate(rot);
    ctx.beginPath(); rr(ctx, -3, -4.5, 12, 9, 4.5); fs(ctx, "#4cbe77");
    ctx.beginPath(); ctx.arc(10, 0, 3.8, 0, TAU); fs(ctx, "#ffd9b3");
    ctx.translate(10, 0);
    ctx.beginPath(); rr(ctx, -6, -2.2, 9, 4.4, 2); fs(ctx, "#7a4a22", 1.1);
    ctx.beginPath(); rr(ctx, 2, -5.5, 3.4, 11, 1.6); fs(ctx, "#ffb347", 1.1);
    var sgrad = ctx.createLinearGradient(5, 0, 48, 0);
    sgrad.addColorStop(0, "#ffffff");
    sgrad.addColorStop(0.55, "#eef4fc");
    sgrad.addColorStop(1, "#b6c7e0");
    ctx.beginPath();
    ctx.moveTo(5.4, -3.6);
    ctx.lineTo(40, -2.8);
    ctx.lineTo(47, 0);
    ctx.lineTo(40, 2.8);
    ctx.lineTo(5.4, 3.6);
    ctx.closePath();
    fs(ctx, sgrad, 1.2);
    ctx.beginPath();
    ctx.moveTo(8, -1.7); ctx.lineTo(39, -1.1);
    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
  };

  World.prototype._drawMage = function (ctx, atk, atkT, running) {
    var t = this.t;
    var step = Math.sin(t * 15);
    var la = running ? step : 0.4, lb = running ? -step : -0.4;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;

    // 长发（后）
    var wave = Math.sin(t * 9);
    ctx.beginPath();
    ctx.moveTo(-6, -56);
    ctx.quadraticCurveTo(-21, -52 + wave * 2, -23, -31 + wave * 3);
    ctx.quadraticCurveTo(-19, -22 + wave * 3, -13, -15 + wave * 2);
    ctx.quadraticCurveTo(-12, -26, -8, -34);
    ctx.closePath();
    var hg = ctx.createLinearGradient(-23, -56, -8, -15);
    hg.addColorStop(0, "#ffc6de");
    hg.addColorStop(1, "#ff8fbb");
    fs(ctx, hg, 1.2);
    // 发丝
    ctx.beginPath();
    ctx.moveTo(-12, -40); ctx.quadraticCurveTo(-18, -32 + wave * 2, -17, -22 + wave * 2);
    ctx.strokeStyle = "rgba(200,90,140,0.4)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // 鞋子
    ctx.save();
    ctx.translate(-4, -14);
    ctx.rotate(lb * 0.25);
    ctx.beginPath(); rr(ctx, -4.5, 6, 10, 6.5, 2.5); fs(ctx, "#5a3f9c");
    ctx.restore();
    ctx.save();
    ctx.translate(4, -14);
    ctx.rotate(la * 0.25);
    ctx.beginPath(); rr(ctx, -4.5, 6, 10, 6.5, 2.5); fs(ctx, "#6c4bd6");
    ctx.restore();

    // 长袍
    var rg = ctx.createLinearGradient(0, -44, 0, -6);
    rg.addColorStop(0, "#d3bcff");
    rg.addColorStop(1, "#8f6be8");
    ctx.beginPath();
    ctx.moveTo(-10, -43);
    ctx.lineTo(10, -43);
    ctx.quadraticCurveTo(14, -24, 16.5, -7);
    ctx.quadraticCurveTo(5, -3.5, 0, -5.5);
    ctx.quadraticCurveTo(-5, -3.5, -16.5, -7);
    ctx.quadraticCurveTo(-14, -24, -10, -43);
    ctx.closePath();
    fs(ctx, rg);
    // 袍摆金边
    ctx.beginPath();
    ctx.moveTo(-16, -10);
    ctx.quadraticCurveTo(-4, -6.5, 0, -8.5);
    ctx.quadraticCurveTo(4, -6.5, 16, -10);
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    // 衣褶
    ctx.beginPath();
    ctx.moveTo(-2, -30); ctx.quadraticCurveTo(-4, -18, -6, -10);
    ctx.moveTo(4, -30); ctx.quadraticCurveTo(6, -18, 8, -10);
    ctx.strokeStyle = "rgba(80,50,160,0.35)";
    ctx.lineWidth = 1;
    ctx.stroke();
    // 腰带蝴蝶结
    ctx.beginPath(); rr(ctx, -10.5, -30, 21, 4, 2); fs(ctx, "#ffd166");
    ctx.beginPath(); ctx.moveTo(1, -28); ctx.lineTo(9, -32.5); ctx.lineTo(9, -23.5); ctx.closePath(); fs(ctx, "#ffb347", 1);
    ctx.beginPath(); ctx.moveTo(1, -28); ctx.lineTo(-7, -32.5); ctx.lineTo(-7, -23.5); ctx.closePath(); fs(ctx, "#ffb347", 1);
    ctx.beginPath(); ctx.arc(1.5, -28, 2.2, 0, TAU); fs(ctx, "#fff3c4", 1);

    // 头
    var hy = -53;
    ctx.beginPath(); ctx.arc(1, hy, 9.4, 0, TAU); fs(ctx, "#ffe2c6");
    ctx.save();
    ctx.beginPath(); ctx.arc(1, hy, 9.4, 0, TAU); ctx.clip();
    ctx.fillStyle = "rgba(240,170,130,0.38)";
    ctx.beginPath(); ctx.ellipse(4, hy + 6.5, 10, 4.2, 0, 0, TAU); ctx.fill();
    ctx.restore();
    // 刘海
    ctx.beginPath();
    ctx.moveTo(-9, hy - 1);
    ctx.quadraticCurveTo(-10, hy - 9, -1, hy - 10.5);
    ctx.quadraticCurveTo(8, hy - 11, 10, hy - 2);
    ctx.lineTo(7, hy - 6);
    ctx.lineTo(4, hy - 3.5);
    ctx.lineTo(1, hy - 7);
    ctx.lineTo(-2, hy - 4);
    ctx.lineTo(-5, hy - 7);
    ctx.closePath();
    var bgh = ctx.createLinearGradient(0, hy - 11, 0, hy - 3);
    bgh.addColorStop(0, "#ffc6de");
    bgh.addColorStop(1, "#ff9ac4");
    fs(ctx, bgh, 1.1);
    // 眼睛
    ctx.fillStyle = "#2a2440";
    ctx.beginPath(); ctx.ellipse(5.8, hy + 1.5, 1.5, 2.6, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-0.6, hy + 1.5, 1.5, 2.6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(6.3, hy + 0.5, 0.72, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(-0.1, hy + 0.5, 0.72, 0, TAU); ctx.fill();
    // 腮红 & 嘴
    ctx.fillStyle = "rgba(255,130,150,0.35)";
    ctx.beginPath(); ctx.ellipse(-2.6, hy + 5.4, 2.2, 1.3, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(8, hy + 5.4, 2.2, 1.3, 0, 0, TAU); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(2.2, hy + 5.6); ctx.quadraticCurveTo(3.4, hy + 7.1, 4.6, hy + 5.5);
    ctx.strokeStyle = "#a04a5a";
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // 尖顶帽
    var hat = ctx.createLinearGradient(-14, -74, 14, -54);
    hat.addColorStop(0, "#8f6cf2");
    hat.addColorStop(1, "#5536b8");
    ctx.beginPath();
    ctx.moveTo(-11, -61);
    ctx.quadraticCurveTo(-4, -73, 6, -77);
    ctx.quadraticCurveTo(10.5, -78.5, 9.5, -74.5);
    ctx.quadraticCurveTo(4, -71, 2, -61);
    ctx.closePath();
    fs(ctx, hat);
    ctx.beginPath(); ctx.ellipse(0, -60.5, 19.5, 5.2, 0, 0, TAU); fs(ctx, "#6c4bd6");
    ctx.beginPath(); ctx.ellipse(0, -61.5, 19.5, 5.2, 0, Math.PI, TAU); ctx.fillStyle = "#8f6cf2"; ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-11.5, -63); ctx.quadraticCurveTo(0, -67.5, 11.5, -63);
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    this._star(ctx, 12.5, -63, 3.6, "#ffe066", 1);
    this._star(ctx, -4, -68, 2.4, "#fff3c4", 0.9 + Math.sin(t * 3) * 0.1);

    // 持笔手臂
    var rot = 0.75 + (running ? Math.sin(t * 15) * 0.05 : 0);
    if (atk) rot = -1.2 + Math.min(1, atkT * 2) * 1.25;
    ctx.save();
    ctx.translate(8, -36);
    ctx.rotate(rot);
    ctx.beginPath(); rr(ctx, -3, -4.5, 12, 9, 4.5); fs(ctx, "#b79cff");
    ctx.beginPath(); ctx.arc(10, 0, 3.6, 0, TAU); fs(ctx, "#ffe2c6");
    ctx.translate(10, 0);
    ctx.beginPath(); rr(ctx, -6, -2, 32, 4, 2); fs(ctx, "#c98a4b", 1.1);
    ctx.beginPath(); rr(ctx, 24, -3.2, 4.5, 6.4, 1.5); fs(ctx, "#ffd166", 1);
    ctx.beginPath();
    ctx.moveTo(28.5, -3.8);
    ctx.quadraticCurveTo(42, -4.6, 46.5, 0);
    ctx.quadraticCurveTo(42, 4.6, 28.5, 3.8);
    ctx.closePath();
    fs(ctx, "#3b3350", 1.1);
    var pulse = 0.7 + Math.sin(t * 6) * 0.3;
    var gg = ctx.createRadialGradient(45, 0, 0, 45, 0, 8);
    gg.addColorStop(0, "rgba(255,190,240," + (0.9 * pulse).toFixed(2) + ")");
    gg.addColorStop(1, "rgba(255,123,213,0)");
    ctx.fillStyle = gg;
    ctx.beginPath(); ctx.arc(45, 0, 8, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(44, 0, 2.2, 0, TAU); ctx.fillStyle = "#ff9ee0"; ctx.fill();
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
  };

  /* ============================ 怪物 ============================ */
  World.prototype._drawTarget = function (ctx, tg) {
    var bob = tg.state === "idle" ? Math.sin(this.t * 3.6 + tg.bob) * 2.8 : 0;
    var x = Math.round(tg.x);
    var y = Math.round(tg.y);
    var lunge = 0, hurt = 0;
    if (tg.state === "attack") {
      var k = 1 - tg.timer / 0.45;
      lunge = Math.sin(k * Math.PI) * 92;
    }
    if (tg.state === "dead") hurt = 2;
    x -= lunge;
    // 影子
    var sw = tg.type === "imp" ? 18 : 23;
    ctx.fillStyle = "rgba(30,25,20,0.25)";
    ctx.beginPath();
    ctx.ellipse(x, y + 2.5, sw, 5.4, 0, 0, TAU);
    ctx.fill();
    if (tg.type === "imp") this._drawImp(ctx, x, y - 40 + bob, tg, hurt);
    else this._drawCubeSlime(ctx, x, y + bob * 0.4, tg.variant, tg.mark, hurt, tg.state === "dead" ? 1 - tg.timer / 0.3 : 0);
  };

  World.prototype._drawCubeSlime = function (ctx, x, y, variant, mark, hurt, dieK) {
    var palette = [
      { top: "#c6bcff", front: "#9286ee", side: "#6c5ec8", hi: "#e8e3ff", line: "#3a2f78" },
      { top: "#bcd6ff", front: "#7fa8ef", side: "#5c82cc", hi: "#e6f1ff", line: "#2f4a86" },
      { top: "#ffcbe5", front: "#ec8fc2", side: "#c46aa0", hi: "#ffe9f4", line: "#7a3058" },
      { top: "#ccf3d8", front: "#8fd4a8", side: "#68a888", hi: "#eafff2", line: "#2f6a4c" }
    ];
    var c = palette[variant % palette.length];
    var w = 46, h = 40, d = 9;
    var squash = dieK ? 1 - dieK * 0.45 : 1 + Math.sin(this.t * 3 + x) * 0.018;
    ctx.save();
    ctx.translate(x, y);
    if (hurt === 1) ctx.translate(Math.sin(this.t * 65) * 3.5, 0);
    if (dieK) {
      ctx.globalAlpha = 1 - dieK;
      ctx.scale(1 + dieK * 0.35, squash);
    } else {
      ctx.scale(1 / squash, squash);
    }
    ctx.lineJoin = "round";
    // 脚
    ctx.beginPath(); rr(ctx, -17, -6, 13, 7.5, 3); fs(ctx, c.side, 1.4, c.line);
    ctx.beginPath(); rr(ctx, 4, -6, 13, 7.5, 3); fs(ctx, c.side, 1.4, c.line);
    // 顶面
    var tg = ctx.createLinearGradient(0, -h - d, 0, -h);
    tg.addColorStop(0, c.hi);
    tg.addColorStop(1, c.top);
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h);
    ctx.lineTo(-w / 2 + d, -h - d);
    ctx.lineTo(w / 2 + d, -h - d);
    ctx.lineTo(w / 2, -h);
    ctx.closePath();
    fs(ctx, tg, 1.5, c.line);
    // 侧面
    ctx.beginPath();
    ctx.moveTo(w / 2, -h);
    ctx.lineTo(w / 2 + d, -h - d);
    ctx.lineTo(w / 2 + d, -8 - d);
    ctx.lineTo(w / 2, -7);
    ctx.closePath();
    fs(ctx, c.side, 1.5, c.line);
    // 正面
    var fg = ctx.createLinearGradient(0, -h, 0, -4);
    fg.addColorStop(0, c.front);
    fg.addColorStop(1, c.side);
    ctx.beginPath(); rr(ctx, -w / 2, -h, w, h - 2, 8); fs(ctx, fg, 1.6, c.line);
    // 高光
    ctx.save();
    ctx.beginPath(); rr(ctx, -w / 2, -h, w, h - 2, 8); ctx.clip();
    ctx.fillStyle = "rgba(255,255,255,0.26)";
    ctx.beginPath(); ctx.ellipse(-12, -h + 7, 12, 4.6, -0.2, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-17.5, -h + 15, 2.8, 5.6, 0.1, 0, TAU); ctx.fill();
    ctx.restore();
    // 侧面印记
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.font = "bold 15px " + FONT;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(mark, w / 2 + 4.6, -h / 2 - 4);
    ctx.restore();
    // 脸
    var ey = -h + 18;
    if (hurt) {
      ctx.strokeStyle = c.line;
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      [-9, 9].forEach(function (ex) {
        ctx.beginPath();
        ctx.moveTo(ex - 4, ey - 4); ctx.lineTo(ex + 4, ey + 4);
        ctx.moveTo(ex + 4, ey - 4); ctx.lineTo(ex - 4, ey + 4);
        ctx.stroke();
      });
      ctx.beginPath(); ctx.arc(0, ey + 11, 3.2, 0, TAU); ctx.fillStyle = "#2a2440"; ctx.fill();
    } else {
      var blink = Math.sin(this.t * 1.6 + variant * 2.1 + x * 0.01) > 0.965;
      [-9, 9].forEach(function (ex) {
        ctx.beginPath();
        ctx.ellipse(ex, ey, 5.6, blink ? 1 : 6.6, 0, 0, TAU);
        fs(ctx, "#ffffff", 1.5, c.line);
        if (!blink) {
          ctx.fillStyle = "#2a2440";
          ctx.beginPath(); ctx.ellipse(ex + 1, ey + 1, 2.6, 3.5, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.beginPath(); ctx.arc(ex + 2, ey - 1.2, 1.15, 0, TAU); ctx.fill();
        }
      });
      // 嘴
      ctx.beginPath();
      ctx.moveTo(-6, ey + 10.5);
      ctx.quadraticCurveTo(0, ey + 15, 6, ey + 10.5);
      ctx.quadraticCurveTo(0, ey + 12.2, -6, ey + 10.5);
      ctx.fillStyle = "#2a2440";
      ctx.fill();
      // 腮红
      ctx.fillStyle = "rgba(255,255,255,0.32)";
      ctx.beginPath(); ctx.ellipse(-18, ey + 8, 3, 1.8, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(18, ey + 8, 3, 1.8, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
  };

  World.prototype._drawImp = function (ctx, x, y, tg, hurt) {
    var t = this.t;
    var flap = Math.sin(t * 16);
    ctx.save();
    ctx.translate(x, y);
    if (hurt === 1) ctx.translate(Math.sin(t * 65) * 3.5, 0);
    if (tg.state === "dead") ctx.globalAlpha = 1 - (1 - tg.timer / 0.3);
    ctx.lineJoin = "round";
    // 光晕
    var glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 36);
    glow.addColorStop(0, "rgba(255,200,110,0.3)");
    glow.addColorStop(1, "rgba(255,200,110,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 36, 0, TAU); ctx.fill();
    // 尾巴
    ctx.beginPath();
    ctx.moveTo(-8, 9);
    ctx.quadraticCurveTo(-20, 15 + flap * 2, -25, 7 + flap * 3);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.7;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-25, 7 + flap * 3); ctx.lineTo(-30, 4 + flap * 3); ctx.lineTo(-24, 1.6 + flap * 3);
    ctx.closePath();
    fs(ctx, "#ffd166", 1.1);
    // 翅膀
    var wg = ctx.createLinearGradient(-26, -14, 0, 6);
    wg.addColorStop(0, "#fffdf0");
    wg.addColorStop(1, "#ffe2b8");
    ctx.save();
    ctx.translate(-10, -4);
    ctx.rotate(-0.18 + flap * 0.5);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-18, -17, -27, -6);
    ctx.quadraticCurveTo(-22, 2, -16, 4);
    ctx.quadraticCurveTo(-10, 8, 0, 6);
    ctx.closePath();
    fs(ctx, wg, 1.3);
    ctx.beginPath();
    ctx.moveTo(-4, 1); ctx.quadraticCurveTo(-14, -7, -23, -5);
    ctx.strokeStyle = "rgba(180,120,60,0.5)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.translate(10, -4);
    ctx.rotate(0.18 - flap * 0.5);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(18, -17, 27, -6);
    ctx.quadraticCurveTo(22, 2, 16, 4);
    ctx.quadraticCurveTo(10, 8, 0, 6);
    ctx.closePath();
    fs(ctx, wg, 1.3);
    ctx.beginPath();
    ctx.moveTo(4, 1); ctx.quadraticCurveTo(14, -7, 23, -5);
    ctx.strokeStyle = "rgba(180,120,60,0.5)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    // 身体
    var bg = ctx.createRadialGradient(-5, -7, 3, 0, 0, 19);
    bg.addColorStop(0, "#ffc970");
    bg.addColorStop(0.6, "#ff9a3d");
    bg.addColorStop(1, "#e8761c");
    ctx.beginPath(); ctx.arc(0, 0, 18, 0, TAU); fs(ctx, bg, 1.6);
    // 肚皮
    ctx.beginPath(); ctx.ellipse(0, 7, 10, 8, 0, 0, TAU); ctx.fillStyle = "#ffe0a8"; ctx.fill();
    // 角
    ctx.beginPath();
    ctx.moveTo(-10, -13); ctx.quadraticCurveTo(-14, -22, -10, -25); ctx.quadraticCurveTo(-8, -20, -4, -16);
    ctx.closePath(); fs(ctx, "#ffd166", 1.2);
    ctx.beginPath();
    ctx.moveTo(10, -13); ctx.quadraticCurveTo(14, -22, 10, -25); ctx.quadraticCurveTo(8, -20, 4, -16);
    ctx.closePath(); fs(ctx, "#ffd166", 1.2);
    // 眼睛
    var blink = Math.sin(t * 1.5 + x * 0.02) > 0.965;
    [-6.5, 6.5].forEach(function (ex) {
      ctx.beginPath();
      ctx.ellipse(ex, -3, 6, blink ? 1 : 6.6, 0, 0, TAU);
      fs(ctx, "#ffffff", 1.5);
      if (!blink) {
        ctx.fillStyle = "#2a2440";
        ctx.beginPath(); ctx.arc(ex + 0.8, -2.5, 2.8, 0, TAU); ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.arc(ex + 1.8, -4, 1.1, 0, TAU); ctx.fill();
      }
    });
    // 嘴
    ctx.beginPath();
    ctx.arc(0, 6, 5, 0.15, Math.PI - 0.15);
    ctx.closePath();
    ctx.fillStyle = "#2a2440";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-2.6, 8.6); ctx.lineTo(-1.6, 12); ctx.lineTo(-0.6, 8.8);
    ctx.closePath();
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    // 腮红
    ctx.fillStyle = "rgba(255,120,80,0.35)";
    ctx.beginPath(); ctx.ellipse(-13, 4, 2.8, 1.8, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(13, 4, 2.8, 1.8, 0, 0, TAU); ctx.fill();
    ctx.restore();
  };

  /* ============================ Boss ============================ */
  World.prototype._drawBoss = function (ctx, b) {
    if (b.state === "gone") return;
    var x = Math.round(b.x), y = Math.round(b.y);
    var bob = b.state === "idle" ? Math.sin(this.t * 2.4) * 3 : 0;
    var lunge = 0;
    if (b.attackT > 0) {
      var k = 1 - b.attackT / 0.55;
      lunge = Math.sin(k * Math.PI) * 112;
    }
    x -= lunge;
    var dieK = b.state === "dying" ? Math.min(1, b.deadT / 0.95) : 0;

    // 护盾光环（画在 Boss 身后）
    if (b.shields > 0 && dieK === 0) {
      ctx.save();
      ctx.translate(x, y - 50 + bob);
      // 护盾泡
      var bubble = ctx.createRadialGradient(0, 0, 30, 0, 0, 98);
      bubble.addColorStop(0, "rgba(150,235,255,0)");
      bubble.addColorStop(0.78, "rgba(150,235,255,0.06)");
      bubble.addColorStop(1, "rgba(150,235,255,0.2)");
      ctx.fillStyle = bubble;
      ctx.beginPath(); ctx.arc(0, 0, 98, 0, TAU); ctx.fill();
      var ringCount = Math.min(b.shields, 5);
      for (var i = 0; i < ringCount; i++) {
        var rad = 60 + i * 8;
        var pulse = 0.62 + Math.sin(this.t * 4 + i * 0.8) * 0.22;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, TAU);
        ctx.strokeStyle = "rgba(143,232,255," + (pulse * 0.9).toFixed(2) + ")";
        ctx.lineWidth = 2;
        ctx.setLineDash([9, 7]);
        ctx.lineDashOffset = -this.t * 24 * (i % 2 ? -1 : 1);
        ctx.stroke();
        ctx.setLineDash([]);
        for (var n = 0; n < 4; n++) {
          var a = this.t * (0.5 + i * 0.12) + n * Math.PI / 2 + i;
          var nx = Math.cos(a) * rad, ny = Math.sin(a) * rad;
          ctx.save();
          ctx.translate(nx, ny);
          ctx.rotate(a + Math.PI / 4);
          ctx.beginPath();
          ctx.rect(-2.6, -2.6, 5.2, 5.2);
          fs(ctx, "#e6fbff", 1.2, "#3aa8c9");
          ctx.restore();
        }
      }
      ctx.restore();
    }

    // 影子
    ctx.fillStyle = "rgba(30,25,20,0.28)";
    ctx.beginPath();
    ctx.ellipse(x, y + 4, 50, 9.5, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(30,25,20,0.18)";
    ctx.beginPath();
    ctx.ellipse(x, y + 4, 32, 5.5, 0, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.translate(x, y + bob);
    if (b.hurt > 0 && b.state !== "dying") ctx.translate(Math.sin(this.t * 70) * 4, 0);
    if (dieK > 0) {
      ctx.globalAlpha = 1 - dieK * 0.75;
      ctx.translate(0, dieK * 12);
    }
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    if (b.type === "sumo") this._drawSumo(ctx, b);
    else this._drawPotKing(ctx, b);
    ctx.restore();
  };

  World.prototype._drawPotKing = function (ctx, b) {
    var t = this.t;
    var hurt = b.hurt > 0;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    // 脚
    ctx.beginPath(); rr(ctx, -32, -12, 24, 13, 5); fs(ctx, "#3b3b56");
    ctx.beginPath(); rr(ctx, 8, -12, 24, 13, 5); fs(ctx, "#3b3b56");
    ctx.beginPath(); rr(ctx, -32, -3, 24, 3.5, 1.6); ctx.fillStyle = "#26263c"; ctx.fill();
    ctx.beginPath(); rr(ctx, 8, -3, 24, 3.5, 1.6); ctx.fill();

    // 锅耳
    ctx.beginPath(); rr(ctx, -62, -58, 16, 10, 5); fs(ctx, "#3f3f5a");
    ctx.beginPath(); rr(ctx, 46, -58, 16, 10, 5); fs(ctx, "#3f3f5a");

    // 锅身
    var pg = ctx.createLinearGradient(-46, -70, 46, -10);
    pg.addColorStop(0, "#5e5e84");
    pg.addColorStop(0.45, "#4a4a68");
    pg.addColorStop(1, "#35354e");
    ctx.beginPath();
    ctx.moveTo(-45, -70);
    ctx.quadraticCurveTo(-49, -18, -26, -10);
    ctx.lineTo(26, -10);
    ctx.quadraticCurveTo(49, -18, 45, -70);
    ctx.closePath();
    fs(ctx, pg, 1.8);
    // 锅身高光
    ctx.beginPath();
    ctx.moveTo(-36, -64);
    ctx.quadraticCurveTo(-38, -26, -25, -17);
    ctx.lineTo(-18, -17);
    ctx.quadraticCurveTo(-29, -28, -27, -64);
    ctx.closePath();
    ctx.fillStyle = "rgba(160,160,205,0.4)";
    ctx.fill();
    // 铆钉
    ctx.fillStyle = "#8b8bb3";
    for (var r = 0; r < 4; r++) {
      ctx.beginPath(); ctx.arc(-34 + r * 22, -63, 1.8, 0, TAU); ctx.fill();
    }
    // 锅沿
    var rg = ctx.createLinearGradient(0, -80, 0, -66);
    rg.addColorStop(0, "#74749c");
    rg.addColorStop(1, "#4c4c6c");
    ctx.beginPath(); rr(ctx, -49, -80, 98, 13, 6); fs(ctx, rg, 1.8);
    // 汤
    var sg = ctx.createLinearGradient(0, -84, 0, -74);
    sg.addColorStop(0, "#ffd27a");
    sg.addColorStop(1, "#ff9a3d");
    ctx.beginPath(); ctx.ellipse(0, -79, 41, 6.5, 0, 0, TAU); fs(ctx, sg, 1.4, "#b5621a");
    // 食材
    ctx.save();
    ctx.beginPath(); ctx.ellipse(0, -79, 41, 6.5, 0, 0, TAU); ctx.clip();
    ctx.beginPath(); ctx.arc(-16, -79, 6, 0, TAU); fs(ctx, "#fff5e8", 1.2, "#d98a6a");
    ctx.beginPath(); ctx.arc(-16, -79, 2.4, 0, TAU); ctx.strokeStyle = "#ff8fa3"; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(6, -78, 7, 4.2, -0.2, 0, TAU); fs(ctx, "#a8794f", 1.2);
    ctx.beginPath(); ctx.ellipse(6, -79.5, 4, 2, -0.2, 0, TAU); ctx.fillStyle = "#c99a6e"; ctx.fill();
    ctx.beginPath(); ctx.ellipse(22, -79, 7, 3.8, -0.4, 0, TAU); fs(ctx, "#6fd36a", 1.1, "#2f8a40");
    ctx.beginPath(); ctx.ellipse(34, -80, 4, 2.4, 0.3, 0, TAU); fs(ctx, "#8fe08a", 1, "#2f8a40");
    ctx.restore();
    // 冒泡与蒸汽
    for (var i = 0; i < 4; i++) {
      var bx = -24 + i * 16 + Math.sin(t * 2 + i * 1.7) * 4;
      var by = -83 - Math.abs(Math.sin(t * 3 + i)) * 5;
      var br = 2.2 + Math.sin(t * 5 + i) * 1.1;
      ctx.beginPath(); ctx.arc(bx, by, Math.max(1, br), 0, TAU); fs(ctx, "#ffe9a8", 1, "#c9701f");
    }
    for (var s = 0; s < 3; s++) {
      var st = (t * 0.5 + s * 0.33) % 1;
      var sx = -22 + s * 22 + Math.sin(t * 1.4 + s * 2) * 5;
      var sy = -92 - st * 26;
      ctx.globalAlpha = (1 - st) * 0.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 4 + st * 4, 0, TAU);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 王冠
    var cg = ctx.createLinearGradient(0, -110, 0, -86);
    cg.addColorStop(0, "#ffe066");
    cg.addColorStop(1, "#f2a91e");
    ctx.beginPath();
    ctx.moveTo(-22, -88);
    ctx.lineTo(-26, -108);
    ctx.lineTo(-13, -97);
    ctx.lineTo(0, -112);
    ctx.lineTo(13, -97);
    ctx.lineTo(26, -108);
    ctx.lineTo(22, -88);
    ctx.closePath();
    fs(ctx, cg, 1.8);
    ctx.beginPath(); ctx.arc(0, -96, 3.4, 0, TAU); fs(ctx, "#e5484d", 1.2);
    ctx.beginPath(); ctx.arc(-12, -93, 2.4, 0, TAU); fs(ctx, "#3b82f6", 1);
    ctx.beginPath(); ctx.arc(12, -93, 2.4, 0, TAU); fs(ctx, "#3b82f6", 1);
    ctx.beginPath(); ctx.arc(0, -96, 1.2, 0, TAU); ctx.fillStyle = "#ffd7d9"; ctx.fill();

    // 脸
    var ey = -60;
    ctx.beginPath(); rr(ctx, -29, ey - 2, 22, 17, 7); fs(ctx, "#ffffff", 1.7);
    ctx.beginPath(); rr(ctx, 7, ey - 2, 22, 17, 7); fs(ctx, "#ffffff", 1.7);
    if (hurt) {
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = INK;
      ctx.beginPath();
      ctx.moveTo(-24, ey + 2); ctx.lineTo(-13, ey + 11);
      ctx.moveTo(-13, ey + 2); ctx.lineTo(-24, ey + 11);
      ctx.moveTo(12, ey + 2); ctx.lineTo(23, ey + 11);
      ctx.moveTo(23, ey + 2); ctx.lineTo(12, ey + 11);
      ctx.stroke();
      // 汗滴
      ctx.beginPath();
      ctx.moveTo(36, ey - 12);
      ctx.quadraticCurveTo(41, ey - 4, 36, ey - 2);
      ctx.quadraticCurveTo(31, ey - 4, 36, ey - 12);
      ctx.closePath();
      fs(ctx, "#9fdcff", 1.1, "#3a8ab0");
    } else {
      ctx.fillStyle = "#2a2440";
      ctx.beginPath(); ctx.arc(-18, ey + 6.5, 5, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(18, ey + 6.5, 5, 0, TAU); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(-16.4, ey + 4.6, 1.7, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(19.6, ey + 4.6, 1.7, 0, TAU); ctx.fill();
    }
    // 怒眉
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-31, ey - 7); ctx.lineTo(-9, ey - 1); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(31, ey - 7); ctx.lineTo(9, ey - 1); ctx.stroke();
    // 嘴
    ctx.beginPath(); rr(ctx, -18, -38, 36, 13, 6); fs(ctx, "#2b2233", 1.5);
    ctx.fillStyle = "#ffffff";
    for (var k = 0; k < 5; k++) ctx.fillRect(-15 + k * 6.6, -37.4, 4.6, 4.4);
    ctx.fillStyle = "#ff8fa3";
    ctx.beginPath(); rr(ctx, -5, -30, 10, 5, 2.5); ctx.fill();
    // 腮红
    ctx.fillStyle = "rgba(255,120,120,0.45)";
    ctx.beginPath(); ctx.arc(-34, -38, 5, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(34, -38, 5, 0, TAU); ctx.fill();
  };

  World.prototype._drawSumo = function (ctx, b) {
    var t = this.t;
    var hurt = b.hurt > 0;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    // 腿
    ctx.beginPath(); rr(ctx, -36, -18, 26, 20, 8); fs(ctx, "#8fc87e");
    ctx.beginPath(); rr(ctx, 10, -18, 26, 20, 8); fs(ctx, "#8fc87e");
    // 脚
    ctx.beginPath(); rr(ctx, -39, -7, 30, 9, 4.5); fs(ctx, "#e8c38a");
    ctx.beginPath(); rr(ctx, 9, -7, 30, 9, 4.5); fs(ctx, "#e8c38a");
    ctx.beginPath(); rr(ctx, -39, -2, 30, 3, 1.5); ctx.fillStyle = "#b98f5c"; ctx.fill();
    ctx.beginPath(); rr(ctx, 9, -2, 30, 3, 1.5); ctx.fill();

    // 手臂
    var swing = b.attackT > 0 ? Math.sin((1 - b.attackT / 0.55) * Math.PI) * 24 : 0;
    ctx.beginPath(); ctx.ellipse(-55, -56 - swing * 0.35, 16, 11.5, 0.45, 0, TAU); fs(ctx, "#8fc87e");
    ctx.beginPath(); ctx.ellipse(55, -56 - swing * 0.35, 16, 11.5, -0.45, 0, TAU); fs(ctx, "#8fc87e");
    ctx.beginPath(); ctx.arc(-66, -62 - swing * 0.45, 8.5, 0, TAU); fs(ctx, "#b4e2a2");
    ctx.beginPath(); ctx.arc(66, -62 - swing * 0.45, 8.5, 0, TAU); fs(ctx, "#b4e2a2");
    // 手指线
    ctx.beginPath();
    ctx.moveTo(-70, -64 - swing * 0.45); ctx.lineTo(-66, -63 - swing * 0.45);
    ctx.moveTo(-69, -59 - swing * 0.45); ctx.lineTo(-65, -59.5 - swing * 0.45);
    ctx.moveTo(70, -64 - swing * 0.45); ctx.lineTo(66, -63 - swing * 0.45);
    ctx.moveTo(69, -59 - swing * 0.45); ctx.lineTo(65, -59.5 - swing * 0.45);
    ctx.strokeStyle = "rgba(42,36,64,0.55)"; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.8;

    // 身体
    var bg = ctx.createRadialGradient(-12, -58, 8, 0, -46, 52);
    bg.addColorStop(0, "#b4e2a2");
    bg.addColorStop(0.6, "#96cd84");
    bg.addColorStop(1, "#78b168");
    ctx.beginPath(); ctx.ellipse(0, -46, 46, 39, 0, 0, TAU); fs(ctx, bg, 1.8);
    // 肚皮
    var belly = ctx.createRadialGradient(-6, -40, 4, 0, -36, 30);
    belly.addColorStop(0, "#d4f0c4");
    belly.addColorStop(1, "#b2dfa0");
    ctx.beginPath(); ctx.ellipse(0, -38, 29, 23, 0, 0, TAU); ctx.fillStyle = belly; ctx.fill();
    // 肚脐
    ctx.beginPath(); ctx.arc(0, -27, 4.2, 0.15, Math.PI - 0.15);
    ctx.strokeStyle = "#4f8a52"; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.8;

    // 兜裆布
    var mg = ctx.createLinearGradient(0, -44, 0, -22);
    mg.addColorStop(0, "#7c5be0");
    mg.addColorStop(1, "#5a3cb8");
    ctx.beginPath();
    ctx.moveTo(-45, -42);
    ctx.quadraticCurveTo(0, -32, 45, -42);
    ctx.lineTo(45, -27);
    ctx.quadraticCurveTo(0, -17, -45, -27);
    ctx.closePath();
    fs(ctx, mg, 1.8);
    // 金边
    ctx.beginPath(); ctx.moveTo(-44, -40); ctx.quadraticCurveTo(0, -30, 44, -40);
    ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
    // 前垂布
    ctx.beginPath(); rr(ctx, -9, -36, 18, 14, 3); fs(ctx, "#8f72e8", 1.5);
    ctx.beginPath(); ctx.arc(0, -31, 4.6, 0, TAU); fs(ctx, "#ffd166", 1.4);
    // 腰带结
    ctx.beginPath(); ctx.moveTo(-4, -29); ctx.lineTo(-13, -22); ctx.lineTo(-8, -20); ctx.closePath(); fs(ctx, "#ffb347", 1.2);
    ctx.beginPath(); ctx.moveTo(4, -29); ctx.lineTo(13, -22); ctx.lineTo(8, -20); ctx.closePath(); fs(ctx, "#ffb347", 1.2);

    // 头
    var hy = -96;
    var hg = ctx.createRadialGradient(-5, hy - 6, 3, 0, hy, 24);
    hg.addColorStop(0, "#bce8aa");
    hg.addColorStop(1, "#8fc87e");
    ctx.beginPath(); ctx.arc(0, hy, 21.5, 0, TAU); fs(ctx, hg, 1.8);
    // 耳朵
    ctx.beginPath(); ctx.arc(-21, hy + 2, 5, 0, TAU); fs(ctx, "#9bd18a", 1.5);
    ctx.beginPath(); ctx.arc(21, hy + 2, 5, 0, TAU); fs(ctx, "#9bd18a", 1.5);
    // 发髻
    ctx.beginPath(); ctx.ellipse(0, hy - 26, 8.5, 7.5, 0, 0, TAU); fs(ctx, "#2b2233", 1.5);
    ctx.beginPath(); ctx.moveTo(-7, hy - 21); ctx.lineTo(7, hy - 21); ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
    // 眼睛
    ctx.beginPath(); ctx.arc(-8.5, hy + 1, 7, 0, TAU); fs(ctx, "#ffffff", 1.6);
    ctx.beginPath(); ctx.arc(8.5, hy + 1, 7, 0, TAU); fs(ctx, "#ffffff", 1.6);
    if (hurt) {
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-13, hy - 3); ctx.lineTo(-4, hy + 5); ctx.moveTo(-4, hy - 3); ctx.lineTo(-13, hy + 5);
      ctx.moveTo(4, hy - 3); ctx.lineTo(13, hy + 5); ctx.moveTo(13, hy - 3); ctx.lineTo(4, hy + 5);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#e5484d";
      ctx.beginPath(); ctx.arc(-9.5, hy + 1.5, 3.4, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(9.5, hy + 1.5, 3.4, 0, TAU); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(-8.4, hy + 0.4, 1.1, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(10.6, hy + 0.4, 1.1, 0, TAU); ctx.fill();
    }
    // 黑眼圈
    ctx.strokeStyle = "rgba(60,90,60,0.5)";
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(-8.5, hy + 1, 8.6, 0.4, Math.PI - 0.4); ctx.stroke();
    ctx.beginPath(); ctx.arc(8.5, hy + 1, 8.6, 0.4, Math.PI - 0.4); ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    // 嘴 + 舌头
    ctx.beginPath(); rr(ctx, -13, hy + 11, 26, 10, 4.5); fs(ctx, "#2b2233", 1.5);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-10, hy + 11.6, 5, 3.4);
    ctx.fillRect(4, hy + 11.6, 5, 3.4);
    var tw = Math.sin(t * 5) * 1.5;
    ctx.beginPath();
    rr(ctx, -4 + tw * 0.3, hy + 16, 9, 11, 4.5);
    fs(ctx, "#ff8fa3", 1.4);
    ctx.beginPath(); ctx.moveTo(0.5 + tw * 0.3, hy + 18); ctx.lineTo(0.5 + tw * 0.3, hy + 24);
    ctx.strokeStyle = "rgba(160,60,80,0.5)"; ctx.lineWidth = 1; ctx.stroke();
    // 伤疤
    ctx.beginPath(); ctx.moveTo(-17, hy - 12); ctx.lineTo(-9, hy - 8);
    ctx.moveTo(-16, hy - 9); ctx.lineTo(-10, hy - 12);
    ctx.strokeStyle = "#4f8a52"; ctx.lineWidth = 1.8; ctx.stroke();
    // 缝合线
    ctx.beginPath(); ctx.moveTo(11, hy - 13); ctx.lineTo(18, hy - 9);
    ctx.strokeStyle = "#4f8a52"; ctx.lineWidth = 1.4; ctx.stroke();
    for (var i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(12.5 + i * 2.2, hy - 13.4 + i * 0.6); ctx.lineTo(12.5 + i * 2.2, hy - 9.4 + i * 0.6);
      ctx.stroke();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    // 腮红
    ctx.fillStyle = "rgba(255,120,120,0.4)";
    ctx.beginPath(); ctx.arc(-16, hy + 10, 4, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(16, hy + 10, 4, 0, TAU); ctx.fill();
  };

  /* ============================ 特效 ============================ */
  World.prototype._star = function (ctx, x, y, r, color, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4 - Math.PI / 2;
      var rad = i % 2 === 0 ? r : r * 0.36;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  World.prototype._drawFx = function (ctx) {
    for (var i = 0; i < this.fx.length; i++) {
      var f = this.fx[i];
      var k = f.t / f.dur;
      if (f.type === "p") {
        ctx.globalAlpha = Math.max(0, 1 - k);
        ctx.fillStyle = f.color;
        var sz = f.size * (1 - k * 0.5);
        ctx.beginPath();
        ctx.arc(f.x, f.y, Math.max(0.5, sz), 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      } else if (f.type === "slash") {
        this._drawSlash(ctx, f, k);
      } else if (f.type === "ring") {
        var r = lerp(f.r0, f.r1, 1 - Math.pow(1 - k, 2));
        ctx.beginPath();
        ctx.arc(f.x, f.y, r, 0, TAU);
        ctx.strokeStyle = f.color;
        ctx.globalAlpha = (1 - k) * 0.9;
        ctx.lineWidth = 5 * (1 - k) + 1;
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (f.type === "star") {
        this._star(ctx, f.x, f.y, (f.size || 22) * (1 - k * 0.35) * (k < 0.2 ? k / 0.2 + 0.3 : 1), f.color, 1 - k * k);
        // 十字光
        ctx.save();
        ctx.globalAlpha = (1 - k) * 0.8;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(f.x - 26 * (1 - k * 0.4), f.y); ctx.lineTo(f.x + 26 * (1 - k * 0.4), f.y);
        ctx.moveTo(f.x, f.y - 22 * (1 - k * 0.4)); ctx.lineTo(f.x, f.y + 22 * (1 - k * 0.4));
        ctx.stroke();
        ctx.restore();
      } else if (f.type === "coin") {
        var cx = f.x, cy = f.y;
        ctx.save();
        ctx.globalAlpha = k > 0.78 ? (1 - k) / 0.22 : 1;
        var wob = Math.abs(Math.cos(f.t * 16));
        var cw = 6.5 * wob + 1.2;
        var cg = ctx.createLinearGradient(cx - cw, cy - 8, cx + cw, cy + 8);
        cg.addColorStop(0, "#fff0a8");
        cg.addColorStop(0.5, "#ffd23f");
        cg.addColorStop(1, "#e8a51e");
        ctx.beginPath();
        ctx.ellipse(Math.round(cx), Math.round(cy), cw, 7.6, 0, 0, TAU);
        fs(ctx, cg, 1.6, "#a86a14");
        if (wob > 0.45) {
          ctx.beginPath();
          ctx.ellipse(Math.round(cx), Math.round(cy), cw * 0.55, 4.6, 0, 0, TAU);
          ctx.strokeStyle = "rgba(180,110,20,0.65)";
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = "rgba(255,255,255,0.85)";
          ctx.beginPath();
          ctx.ellipse(Math.round(cx - cw * 0.3), Math.round(cy - 2.4), 1.4, 2.2, 0, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      } else if (f.type === "text") {
        var pop = 1 + 0.35 * Math.max(0, 1 - k * 6);
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.scale(pop, pop);
        ctx.globalAlpha = k > 0.68 ? (1 - k) / 0.32 : 1;
        ctx.font = "900 " + (f.size || 16) + "px " + FONT;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineJoin = "round";
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = INK;
        ctx.strokeText(f.text, 0, 0);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, 0, 0);
        ctx.restore();
      } else if (f.type === "wave") {
        this._drawWave(ctx, f, k);
      } else if (f.type === "magicCircle") {
        this._drawMagicCircle(ctx, f, k);
      } else if (f.type === "dashDust") {
        for (var d = 0; d < 5; d++) {
          var dk = Math.max(0, k - d * 0.1);
          ctx.globalAlpha = Math.max(0, 1 - dk) * 0.55;
          ctx.fillStyle = "#fff4dc";
          ctx.beginPath();
          ctx.arc(f.x - dk * 30 - d * 5, f.y - 2 - d * 1.5 - dk * 5, 6 * (1 - dk * 0.55), 0, TAU);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else if (f.type === "dust") {
        ctx.globalAlpha = Math.max(0, 1 - k) * 0.4;
        ctx.fillStyle = "#fff2d6";
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.size * (0.6 + k * 1.2), 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  };

  World.prototype._drawSlash = function (ctx, f, k) {
    var isMage = !!f.mage;
    var alpha = k < 0.18 ? k / 0.18 : 1 - (k - 0.18) / 0.82;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.lineCap = "round";
    var R = (isMage ? 36 : (f.big ? 54 : 48)) + k * 12;
    var a0 = -2.4 + k * 0.55;
    var a1 = 0.65 + k * 0.55;
    // 外发光
    ctx.strokeStyle = isMage ? "rgba(255,123,213,0.5)" : "rgba(255,157,46,0.5)";
    ctx.lineWidth = 28 * (1 - k * 0.5);
    ctx.beginPath();
    ctx.arc(0, 0, R, a0, a1);
    ctx.stroke();
    // 月牙主体
    var inner = R - 18 * (1 - k * 0.35);
    ctx.beginPath();
    ctx.arc(0, 0, R, a0, a1);
    ctx.arc(0, 0, inner, a1, a0, true);
    ctx.closePath();
    var g = ctx.createLinearGradient(-R, -R, R, R);
    if (isMage) {
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.5, "#ffc6ef");
      g.addColorStop(1, "#b58cff");
    } else {
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.45, "#ffe28a");
      g.addColorStop(1, "#ff8a1e");
    }
    ctx.fillStyle = g;
    ctx.fill();
    // 白色刃芯
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 4.5 * (1 - k * 0.5);
    ctx.beginPath();
    ctx.arc(0, 0, R - 4.5, a0 + 0.14, a1 - 0.1);
    ctx.stroke();
    // 外侧细亮弧
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, R + 9, a0 + 0.3, a1 - 0.25);
    ctx.stroke();
    // 速度线
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 1.4;
    for (var i = 0; i < 4; i++) {
      var a = a0 + 0.35 + i * 0.42;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (R + 10), Math.sin(a) * (R + 10));
      ctx.lineTo(Math.cos(a) * (R + 22 + k * 8), Math.sin(a) * (R + 22 + k * 8));
      ctx.stroke();
    }
    ctx.restore();
  };

  World.prototype._drawWave = function (ctx, f, k) {
    var x = lerp(f.x0, f.x1, Math.min(1, k * 1.25));
    var y = f.y;
    ctx.save();
    ctx.globalAlpha = k > 0.82 ? (1 - k) / 0.18 : 1;
    // 拖尾
    for (var i = 5; i >= 0; i--) {
      var tx = x - i * 11;
      var rad = (f.big ? 13 : 9) - i * 1.5;
      if (rad <= 0.5) continue;
      ctx.fillStyle = i === 0 ? "#ff9ee0" : "rgba(199,166,255," + (0.55 - i * 0.08).toFixed(2) + ")";
      ctx.beginPath();
      ctx.arc(tx, y + Math.sin(tx * 0.14 + this.t * 12) * 4, rad, 0, TAU);
      ctx.fill();
    }
    // 高光
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(x - 2, y - 2.5, f.big ? 4 : 2.8, 0, TAU);
    ctx.fill();
    // 墨点
    for (var j = 0; j < 5; j++) {
      ctx.fillStyle = j % 2 ? "#ffd1f0" : "#c7a6ff";
      ctx.beginPath();
      ctx.arc(x - 10 - j * 9, y - 8 + Math.sin(j * 2 + k * 9) * 8, 2.2 - j * 0.25, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  };

  World.prototype._drawMagicCircle = function (ctx, f, k) {
    ctx.save();
    ctx.translate(f.x, f.y + 2);
    ctx.scale(1, 0.36);
    var r = 46;
    ctx.globalAlpha = 0.9 * (1 - k * 0.75);
    ctx.strokeStyle = f.color;
    ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.68, 0, TAU); ctx.stroke();
    // 刻度
    for (var i = 0; i < 12; i++) {
      var a = i * TAU / 12 + k * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82);
      ctx.lineTo(Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.94);
      ctx.stroke();
    }
    // 五芒星
    ctx.beginPath();
    for (var j = 0; j < 5; j++) {
      var ang = -Math.PI / 2 + j * Math.PI * 4 / 5 + k * 1.5;
      var px = Math.cos(ang) * r * 0.68, py = Math.sin(ang) * r * 0.68;
      if (j === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  };

  window.WRWorld = { World: World, W: W, H: H };
})();
