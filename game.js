(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const ui = {
    score: document.getElementById("scoreValue"),
    wave: document.getElementById("waveValue"),
    hull: document.getElementById("hullValue"),
    polarity: document.getElementById("polarityValue"),
    objectives: document.getElementById("objectivesValue"),
    objectivesHudItem: document.getElementById("objectivesHudItem"),
    tutorialBanner: document.getElementById("tutorialBanner"),
    timer: document.getElementById("timerValue"),
    chargeFill: document.getElementById("chargeFill"),
    startScreen: document.getElementById("startScreen"),
    howToPlayScreen: document.getElementById("howToPlayScreen"),
    settingsScreen: document.getElementById("settingsScreen"),
    pauseScreen: document.getElementById("pauseScreen"),
    gameOverScreen: document.getElementById("gameOverScreen"),
    victoryScreen: document.getElementById("victoryScreen"),
    finalScore: document.getElementById("finalScoreValue"),
    finalWave: document.getElementById("finalWaveValue"),
    failureReason: document.getElementById("failureReason"),
    victoryScore: document.getElementById("victoryScoreValue"),
    victoryWave: document.getElementById("victoryWaveValue"),
    startBtn: document.getElementById("startBtn"),
    howToPlayBtn: document.getElementById("howToPlayBtn"),
    howToPlayBackBtn: document.getElementById("howToPlayBackBtn"),
    settingsBtn: document.getElementById("settingsBtn"),
    pauseSettingsBtn: document.getElementById("pauseSettingsBtn"),
    settingsBackBtn: document.getElementById("settingsBackBtn"),
    toggleTouchBtn: document.getElementById("toggleTouchBtn"),
    toggleShakeBtn: document.getElementById("toggleShakeBtn"),
    toggleObjectivesBtn: document.getElementById("toggleObjectivesBtn"),
    toggleMuteBtn: document.getElementById("toggleMuteBtn"),
    volumeSlider: document.getElementById("volumeSlider"),
    levelBtns: document.querySelectorAll(".btn-level"),
    touchControls: document.querySelector(".touch-controls"),
    resumeBtn: document.getElementById("resumeBtn"),
    restartPauseBtn: document.getElementById("restartPauseBtn"),
    restartBtn: document.getElementById("restartBtn"),
    victoryRestartBtn: document.getElementById("victoryRestartBtn"),
    btnLeft: document.getElementById("btnLeft"),
    btnRight: document.getElementById("btnRight"),
    btnFire: document.getElementById("btnFire"),
    btnSwitch: document.getElementById("btnSwitch"),
    btnSurge: document.getElementById("btnSurge"),
    btnPause: document.getElementById("btnPause"),
    btnTouchRestart: document.getElementById("btnTouchRestart"),
  };

  const LOGICAL_WIDTH = 960;
  const LOGICAL_HEIGHT = 600;

  const POLARITY = {
    CYAN: "CYAN",
    AMBER: "AMBER",
  };

  const COLORS = {
    CYAN: "#38bdf8",
    AMBER: "#f59e0b",
    DANGER: "#fb7185",
  };

  const GAME_STATE = {
    MENU: "MENU",
    HOW_TO_PLAY: "HOW_TO_PLAY",
    SETTINGS: "SETTINGS",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    GAME_OVER: "GAME_OVER",
    VICTORY: "VICTORY",
  };

  const VICTORY_SCORE = 2400;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  class SoundManager {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.volume = 0.6;
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        try {
          this.ctx = new AudioCtx();
        } catch {
          return null;
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    playTone(freq, duration = 0.12, type = "sine", endFreq = null) {
      try {
        const ctx = this.ensureContext();
        if (!ctx || this.volume <= 0) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (endFreq !== null) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
        }
        gain.gain.setValueAtTime(this.volume * 0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration);
      } catch {
        // Ignore audio errors so gameplay always continues smoothly
      }
    }

    playFire() {
      this.playTone(520, 0.1, "triangle", 240);
    }

    playHit(matched) {
      this.playTone(matched ? 660 : 420, 0.12, "sine", matched ? 880 : 320);
    }

    playLink() {
      this.playTone(523.25, 0.14, "sine", 783.99);
    }

    playError() {
      this.playTone(170, 0.18, "sawtooth", 110);
    }

    playSurge() {
      this.playTone(330, 0.28, "triangle", 880);
    }
  }

  function validateConnection(endpointA, endpointB, harpoonPolarity, existingConnections, requiredPairs) {
    if (!endpointA || !endpointB || endpointA === endpointB) {
      return { valid: false, reason: "INVALID ENDPOINTS!" };
    }
    if (endpointA.polarity !== harpoonPolarity || endpointB.polarity !== harpoonPolarity) {
      return { valid: false, reason: "POLARITY MISMATCH!" };
    }
    const pairKey = [endpointA.id, endpointB.id].sort().join("-");
    const duplicate = existingConnections.some(
      (c) => [c.a.id, c.b.id].sort().join("-") === pairKey
    );
    if (duplicate) {
      return { valid: false, reason: "ALREADY CONNECTED!" };
    }
    const isRequired = requiredPairs.some((p) => p.slice().sort().join("-") === pairKey);
    return { valid: true, pairKey, isRequired };
  }

  const PREVENT_SCROLL_KEYS = new Set([
    "Space",
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "PageUp",
    "PageDown",
  ]);

  class InputHandler {
    constructor(targetCanvas) {
      this.keys = new Set();
      this.touchLeft = false;
      this.touchRight = false;
      this.mouse = { x: LOGICAL_WIDTH / 2, y: LOGICAL_HEIGHT / 2 };
      this.onFire = null;
      this.onSwitchPolarity = null;
      this.onSurge = null;
      this.onTogglePause = null;

      window.addEventListener("keydown", (e) => {
        if (PREVENT_SCROLL_KEYS.has(e.code)) {
          e.preventDefault();
        }
        this.keys.add(e.code);

        if (e.repeat) return;
        if (e.code === "Space" && this.onFire) this.onFire();
        if (e.code === "KeyE" && this.onSwitchPolarity) this.onSwitchPolarity();
        if (e.code === "KeyQ" && this.onSurge) this.onSurge();
        if ((e.code === "KeyP" || e.code === "Escape") && this.onTogglePause) {
          this.onTogglePause();
        }
      });

      window.addEventListener("keyup", (e) => {
        this.keys.delete(e.code);
      });

      window.addEventListener("blur", () => {
        this.clearAll();
      });

      document.addEventListener("visibilitychange", () => {
        if (document.hidden) this.clearAll();
      });

      targetCanvas.addEventListener("mousemove", (e) => {
        const rect = targetCanvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const scaleX = LOGICAL_WIDTH / rect.width;
        const scaleY = LOGICAL_HEIGHT / rect.height;
        const mx = (e.clientX - rect.left) * scaleX;
        const my = (e.clientY - rect.top) * scaleY;
        if (Number.isFinite(mx) && Number.isFinite(my)) {
          this.mouse.x = clamp(mx, 0, LOGICAL_WIDTH);
          this.mouse.y = clamp(my, 0, LOGICAL_HEIGHT);
        }
      });

      targetCanvas.addEventListener("mousedown", (e) => {
        if (e.button === 0 && this.onFire) this.onFire();
        if (e.button === 2 && this.onSwitchPolarity) this.onSwitchPolarity();
      });

      targetCanvas.addEventListener("contextmenu", (e) => e.preventDefault());
    }

    clearAll() {
      this.keys.clear();
      this.touchLeft = false;
      this.touchRight = false;
    }

    getMoveAxis() {
      const left = this.keys.has("KeyA") || this.keys.has("ArrowLeft") || this.touchLeft ? 1 : 0;
      const right = this.keys.has("KeyD") || this.keys.has("ArrowRight") || this.touchRight ? 1 : 0;
      return right - left;
    }
  }

  class Player {
    constructor(width, height) {
      this.width = 46;
      this.height = 26;
      this.x = width / 2;
      this.y = height - 44;
      this.speed = 360;
      this.polarity = POLARITY.CYAN;
      this.angle = -Math.PI / 2;
    }

    update(dt, input, boundsWidth) {
      const move = input.getMoveAxis();

      this.x += move * this.speed * dt;
      const half = this.width / 2 + 12;
      this.x = Math.max(half, Math.min(boundsWidth - half, this.x));

      this.angle = Math.atan2(input.mouse.y - this.y, input.mouse.x - this.x);
      if (this.angle > -0.15) this.angle = -0.15;
      if (this.angle < -Math.PI + 0.15) this.angle = -Math.PI + 0.15;
    }

    togglePolarity() {
      this.polarity = this.polarity === POLARITY.CYAN ? POLARITY.AMBER : POLARITY.CYAN;
    }

    draw(ctx) {
      const color = COLORS[this.polarity];
      ctx.save();
      ctx.translate(this.x, this.y);

      // Hull
      ctx.fillStyle = "#102840";
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-this.width / 2, 10);
      ctx.lineTo(this.width / 2, 10);
      ctx.lineTo(this.width / 3, -10);
      ctx.lineTo(-this.width / 3, -10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Turret barrel
      ctx.rotate(this.angle);
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(28, 0);
      ctx.stroke();

      ctx.restore();
    }
  }

  class Harpoon {
    constructor(x, y, angle, polarity) {
      this.originX = x;
      this.originY = y;
      this.x = x;
      this.y = y;
      this.vx = Math.cos(angle) * 760;
      this.vy = Math.sin(angle) * 760;
      this.polarity = polarity;
      this.returning = false;
      this.active = true;
      this.radius = 6;
    }

    update(dt, player, boundsWidth, boundsHeight, padding = 16) {
      this.originX = player.x;
      this.originY = player.y;

      if (!this.returning) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        if (
          this.x < padding ||
          this.x > boundsWidth - padding ||
          this.y < padding ||
          this.y > boundsHeight - padding
        ) {
          this.returning = true;
        }
      } else {
        const dx = this.originX - this.x;
        const dy = this.originY - this.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 22) {
          this.active = false;
          return;
        }
        const returnSpeed = 920;
        this.x += (dx / dist) * returnSpeed * dt;
        this.y += (dy / dist) * returnSpeed * dt;
      }
    }

    draw(ctx) {
      const color = COLORS[this.polarity];
      ctx.save();
      ctx.strokeStyle = "rgba(226, 242, 255, 0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(this.originX, this.originY);
      ctx.lineTo(this.x, this.y);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  class Target {
    constructor(width, baseSpeed = 55) {
      this.radius = 18 + Math.random() * 8;
      this.x = this.radius + Math.random() * (width - this.radius * 2);
      this.y = -this.radius;
      this.vy = baseSpeed + Math.random() * 35;
      this.vx = (Math.random() - 0.5) * 45;
      this.polarity = Math.random() < 0.5 ? POLARITY.CYAN : POLARITY.AMBER;
      this.alive = true;
    }

    update(dt, boundsWidth, padding = 16) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      const minX = padding + this.radius;
      const maxX = boundsWidth - padding - this.radius;
      if (this.x < minX || this.x > maxX) {
        this.vx *= -1;
        this.x = clamp(this.x, minX, maxX);
      }
    }

    draw(ctx) {
      const color = COLORS[this.polarity];
      ctx.save();
      ctx.fillStyle = "rgba(10, 22, 38, 0.85)";
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  class Station {
    constructor(id, x, y, polarity) {
      this.id = id;
      this.x = x;
      this.y = y;
      this.radius = 22;
      this.polarity = polarity;
      this.pulse = 0;
    }

    update(dt) {
      this.pulse += dt * 3;
    }

    draw(ctx, isSelected) {
      const color = COLORS[this.polarity];
      ctx.save();
      ctx.translate(this.x, this.y);

      if (isSelected) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, this.radius + 7 + Math.sin(this.pulse) * 2.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = "rgba(8, 20, 36, 0.92)";
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  class Connection {
    constructor(stationA, stationB, polarity) {
      this.a = stationA;
      this.b = stationB;
      this.polarity = polarity;
      this.life = 10;
      this.maxLife = 10;
    }

    update(dt) {
      this.life -= dt;
    }

    intersectsCircle(cx, cy, r) {
      const dx = this.b.x - this.a.x;
      const dy = this.b.y - this.a.y;
      const lenSq = dx * dx + dy * dy;
      if (lenSq === 0) return false;
      const t = Math.max(0, Math.min(1, ((cx - this.a.x) * dx + (cy - this.a.y) * dy) / lenSq));
      const projX = this.a.x + t * dx;
      const projY = this.a.y + t * dy;
      return Math.hypot(cx - projX, cy - projY) <= r + 6;
    }

    draw(ctx, time = 0) {
      const alpha = Math.max(0.2, this.life / this.maxLife);
      const color = COLORS[this.polarity];
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(this.a.x, this.a.y);
      ctx.lineTo(this.b.x, this.b.y);
      ctx.stroke();

      // Moving energy pulse along the cable
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 14]);
      ctx.lineDashOffset = -time * 90;
      ctx.beginPath();
      ctx.moveTo(this.a.x, this.a.y);
      ctx.lineTo(this.b.x, this.b.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  class RelayNode {
    constructor(id, x, y, polarity) {
      this.id = id;
      this.x = x;
      this.y = y;
      this.radius = 14;
      this.polarity = polarity;
      this.pulse = 0;
    }

    update(dt) {
      this.pulse += dt * 4;
    }

    draw(ctx, isSelected) {
      const color = COLORS[this.polarity];
      ctx.save();
      ctx.translate(this.x, this.y);

      if (isSelected) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, this.radius + 6 + Math.sin(this.pulse) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = "rgba(10, 25, 44, 0.9)";
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.rect(-this.radius * 0.75, -this.radius * 0.75, this.radius * 1.5, this.radius * 1.5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  class CableHazard {
    constructor(width, baseSpeed = 75) {
      this.radius = 15;
      const fromLeft = Math.random() < 0.5;
      this.x = fromLeft ? -this.radius : width + this.radius;
      this.y = 140 + Math.random() * 210;
      const speed = baseSpeed + Math.random() * 30;
      this.vx = fromLeft ? speed : -speed;
      this.bobPhase = Math.random() * Math.PI * 2;
      this.baseY = this.y;
      this.alive = true;
    }

    update(dt, boundsWidth) {
      this.bobPhase += dt * 3;
      this.x += this.vx * dt;
      this.y = this.baseY + Math.sin(this.bobPhase) * 18;
      if (this.x < -this.radius * 2 || this.x > boundsWidth + this.radius * 2) {
        this.alive = false;
      }
    }

    draw(ctx) {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.bobPhase * 0.8);

      ctx.fillStyle = "rgba(40, 10, 20, 0.9)";
      ctx.strokeStyle = COLORS.DANGER;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const angle = (i / 8) * Math.PI * 2;
        const r = i % 2 === 0 ? this.radius : this.radius * 0.58;
        const px = Math.cos(angle) * r;
        const py = Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = COLORS.DANGER;
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  class SpotlightHazard {
    constructor(x, boundsWidth, speed = 0.9, mode = "sweep") {
      this.originX = x;
      this.originY = mode === "rotate" ? 180 : 16;
      this.boundsWidth = boundsWidth;
      this.mode = mode;
      this.phase = Math.random() * Math.PI * 2;
      this.speed = speed;
      this.beamHalfWidth = 38;
      this.targetX = x;
      this.targetY = boundsWidth;
      this.cooldown = 0;
      this.interferenceCooldown = 0;
    }

    update(dt) {
      this.phase += dt * this.speed;
      if (this.mode === "rotate") {
        const reach = 340;
        this.targetX = this.originX + Math.cos(this.phase) * reach;
        this.targetY = this.originY + Math.sin(this.phase) * reach;
      } else {
        this.targetX = this.boundsWidth * 0.5 + Math.sin(this.phase) * (this.boundsWidth * 0.38);
      }
      if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);
      if (this.interferenceCooldown > 0) {
        this.interferenceCooldown = Math.max(0, this.interferenceCooldown - dt);
      }
    }

    hitsPlayer(player) {
      if (this.cooldown > 0) return false;
      if (this.mode === "rotate") {
        const dx = this.targetX - this.originX;
        const dy = this.targetY - this.originY;
        const lenSq = dx * dx + dy * dy;
        if (lenSq === 0) return false;
        const t = clamp(((player.x - this.originX) * dx + (player.y - this.originY) * dy) / lenSq, 0, 1);
        const px = this.originX + t * dx;
        const py = this.originY + t * dy;
        return Math.hypot(player.x - px, player.y - py) < 28;
      }
      return Math.abs(player.x - this.targetX) < this.beamHalfWidth;
    }

    interferesWithCable(conn) {
      if (this.interferenceCooldown > 0) return false;
      const midX = (conn.a.x + conn.b.x) * 0.5;
      const midY = (conn.a.y + conn.b.y) * 0.5;
      const dx = this.targetX - this.originX;
      const dy = this.targetY - this.originY;
      const lenSq = dx * dx + dy * dy;
      if (lenSq === 0) return false;
      const t = clamp(((midX - this.originX) * dx + (midY - this.originY) * dy) / lenSq, 0, 1);
      const px = this.originX + t * dx;
      const py = this.originY + t * dy;
      return Math.hypot(midX - px, midY - py) < 30;
    }

    draw(ctx, floorY) {
      ctx.save();
      const endY = this.mode === "rotate" ? this.targetY : floorY;
      const grad = ctx.createLinearGradient(this.originX, this.originY, this.targetX, endY);
      grad.addColorStop(0, "rgba(251, 113, 133, 0.24)");
      grad.addColorStop(1, "rgba(251, 113, 133, 0.04)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(this.originX - 8, this.originY);
      ctx.lineTo(this.originX + 8, this.originY);
      ctx.lineTo(this.targetX + this.beamHalfWidth, endY);
      ctx.lineTo(this.targetX - this.beamHalfWidth, endY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  class ShockwaveRing {
    constructor(x, y, color, maxRadius = 60) {
      this.x = x;
      this.y = y;
      this.color = color;
      this.radius = 10;
      this.maxRadius = maxRadius;
      this.life = 0.45;
      this.maxLife = 0.45;
    }

    update(dt) {
      this.life -= dt;
      const progress = 1 - Math.max(0, this.life / this.maxLife);
      this.radius = 10 + (this.maxRadius - 10) * progress;
    }

    draw(ctx) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, this.life / this.maxLife);
      ctx.strokeStyle = this.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  class FloatingText {
    constructor(x, y, text, color) {
      this.x = x;
      this.y = y;
      this.text = text;
      this.color = color;
      this.life = 0.85;
      this.maxLife = 0.85;
    }

    update(dt) {
      this.y -= 36 * dt;
      this.life -= dt;
    }

    draw(ctx) {
      ctx.save();
      ctx.globalAlpha = clamp(this.life / this.maxLife, 0, 1);
      ctx.fillStyle = this.color;
      ctx.font = "bold 14px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(this.text, this.x, this.y);
      ctx.restore();
    }
  }

  class Particle {
    constructor(x, y, color) {
      this.x = x;
      this.y = y;
      const angle = Math.random() * Math.PI * 2;
      const speed = 50 + Math.random() * 140;
      this.vx = Math.cos(angle) * speed;
      this.vy = Math.sin(angle) * speed;
      this.life = 0.45 + Math.random() * 0.25;
      this.maxLife = this.life;
      this.color = color;
    }

    update(dt) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.life -= dt;
    }

    draw(ctx) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, this.life / this.maxLife);
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.arc(this.x, this.y, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  class Game {
    constructor() {
      this.state = GAME_STATE.MENU;
      this.previousState = GAME_STATE.MENU;
      this.arena = {
        width: LOGICAL_WIDTH,
        height: LOGICAL_HEIGHT,
        padding: 16,
        floorY: LOGICAL_HEIGHT - 22,
      };
      this.dpr = 1;
      this.sound = new SoundManager();
      this.input = new InputHandler(canvas);
      this.levels = window.HARPOON_LEVELS || [];
      this.selectedLevelIndex = 0;
      this.levelIndex = 0;
      this.shakeEnabled = true;
      this.touchEnabled = true;
      this.objectivesVisible = true;
      this.currentLevel = this.levels[0];
      this.player = new Player(this.arena.width, this.arena.height);
      this.harpoon = null;
      this.targets = [];
      this.stations = [];
      this.nodes = [];
      this.connections = [];
      this.hazards = [];
      this.spotlights = [];
      this.requiredPairs = [];
      this.completedPairs = new Set();
      this.selectedStation = null;
      this.particles = [];
      this.rings = [];
      this.floatingTexts = [];
      this.shakeTime = 0;
      this.failureReason = "Hull integrity lost.";
      this.score = 0;
      this.wave = 1;
      this.hull = 3;
      this.charge = 0;
      this.spawnTimer = 0;
      this.hazardTimer = 3.5;
      this.levelTimer = 45;
      this.lastTime = 0;
      this.envTime = 0;
      this.ambientMotes = Array.from({ length: 36 }, () => ({
        x: Math.random() * this.arena.width,
        y: Math.random() * this.arena.height,
        r: 1 + Math.random() * 2.2,
        speedY: 8 + Math.random() * 16,
        drift: (Math.random() - 0.5) * 10,
        alpha: 0.15 + Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
      }));

      this.resizeCanvas();
      this.bindEvents();
      this.syncUI();
      requestAnimationFrame((ts) => this.loop(ts));
    }

    resizeCanvas() {
      const rect = canvas.getBoundingClientRect();
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.round(rect.width * this.dpr));
      const targetH = Math.max(1, Math.round(rect.height * this.dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    }

    bindEvents() {
      this.input.onFire = () => {
        if (this.state !== GAME_STATE.PLAYING) return;
        if (!this.harpoon) {
          this.harpoon = new Harpoon(
            this.player.x,
            this.player.y,
            this.player.angle,
            this.player.polarity
          );
          this.sound.playFire();
        }
      };
      if (this.levelTimer <= 0) {
        this.levelTimer = 0;
        this.failureReason = "Time expired before completing objectives!";
        this.syncUI();
        this.setState(GAME_STATE.GAME_OVER);
        return;
      }
      this.syncUI();
        if (!this.harpoon) {
          this.harpoon = new Harpoon(
            this.player.x,
            this.player.y,
            this.player.angle,
            this.player.polarity
          );
        }
      };

      this.input.onSwitchPolarity = () => {
        if (this.state !== GAME_STATE.PLAYING) return;

      this.levelTimer -= dt;
      if (this.levelTimer <= 0) {
        this.levelTimer = 0;
        this.failureReason = "Time expired before completing objectives!";
        this.syncUI();
        this.setState(GAME_STATE.GAME_OVER);
        return;
      }
      this.syncUI();
        this.player.togglePolarity();
        this.addFloatingText(this.player.x, this.player.y - 26, this.player.polarity, COLORS[this.player.polarity]);
        this.syncUI();
      };

      this.input.onSurge = () => {
        if (this.state !== GAME_STATE.PLAYING) return;

      this.levelTimer -= dt;
      if (this.levelTimer <= 0) {
        this.levelTimer = 0;
        this.failureReason = "Time expired before completing objectives!";
        this.syncUI();
        this.setState(GAME_STATE.GAME_OVER);
        return;
      }
      this.syncUI();
        if (this.charge < 100) {
          this.addFloatingText(this.player.x, this.player.y - 26, "NEED 100% CHARGE", "#94a3b8");
          return;
        }
        this.triggerSurge();
      };

      this.input.onTogglePause = () => {
        if (this.state === GAME_STATE.PLAYING) {
          this.setState(GAME_STATE.PAUSED);
        } else if (this.state === GAME_STATE.PAUSED) {
          this.setState(GAME_STATE.PLAYING);
        }
      };

      ui.startBtn.addEventListener("click", () => this.startNewGame(this.selectedLevelIndex));
      ui.howToPlayBtn.addEventListener("click", () => this.setState(GAME_STATE.HOW_TO_PLAY));
      ui.howToPlayBackBtn.addEventListener("click", () => this.setState(GAME_STATE.MENU));
      ui.settingsBtn.addEventListener("click", () => {
        this.previousState = GAME_STATE.MENU;
        this.setState(GAME_STATE.SETTINGS);
      });
      if (ui.pauseSettingsBtn) {
        ui.pauseSettingsBtn.addEventListener("click", () => {
          this.previousState = GAME_STATE.PAUSED;
          this.setState(GAME_STATE.SETTINGS);
        });
      }
      ui.settingsBackBtn.addEventListener("click", () => this.setState(this.previousState));

      ui.levelBtns.forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.level);
          if (Number.isInteger(idx)) {
            this.selectedLevelIndex = clamp(idx, 0, Math.max(0, this.levels.length - 1));
            ui.levelBtns.forEach((b) => b.classList.toggle("active", b === btn));
          }
        });
      });

      ui.toggleTouchBtn.addEventListener("click", () => {
        this.touchEnabled = !this.touchEnabled;
        ui.toggleTouchBtn.textContent = this.touchEnabled ? "ON" : "OFF";
        if (ui.touchControls) ui.touchControls.classList.toggle("hidden", !this.touchEnabled);
      });

      ui.toggleShakeBtn.addEventListener("click", () => {
        this.shakeEnabled = !this.shakeEnabled;
        ui.toggleShakeBtn.textContent = this.shakeEnabled ? "ON" : "OFF";
      });

      ui.toggleObjectivesBtn.addEventListener("click", () => {
        this.objectivesVisible = !this.objectivesVisible;
        ui.toggleObjectivesBtn.textContent = this.objectivesVisible ? "ON" : "OFF";
        if (ui.objectivesHudItem) {
          ui.objectivesHudItem.classList.toggle("hidden", !this.objectivesVisible);
        }
      });

      ui.toggleMuteBtn.addEventListener("click", () => {
        this.sound.muted = !this.sound.muted;
        ui.toggleMuteBtn.textContent = this.sound.muted ? "MUTED" : "ON";
      });

      ui.volumeSlider.addEventListener("input", (e) => {
        const val = clamp(Number(e.target.value) / 100, 0, 1);
        this.sound.volume = Number.isFinite(val) ? val : 0.6;
      });

      ui.resumeBtn.addEventListener("click", () => this.setState(GAME_STATE.PLAYING));
      ui.restartPauseBtn.addEventListener("click", () => this.startNewGame(this.selectedLevelIndex));
      ui.restartBtn.addEventListener("click", () => this.retryLevel());
      ui.victoryRestartBtn.addEventListener("click", () => this.startNewGame(0));
      window.addEventListener("resize", () => this.resizeCanvas());

      const bindHold = (el, onDown, onUp) => {
        el.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          onDown();
        });
        el.addEventListener("pointerup", onUp);
        el.addEventListener("pointercancel", onUp);
        el.addEventListener("pointerleave", onUp);
      };

      bindHold(ui.btnLeft, () => { this.input.touchLeft = true; }, () => { this.input.touchLeft = false; });
      bindHold(ui.btnRight, () => { this.input.touchRight = true; }, () => { this.input.touchRight = false; });

      ui.btnFire.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        if (this.input.onFire) this.input.onFire();
      });
      ui.btnSwitch.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        if (this.input.onSwitchPolarity) this.input.onSwitchPolarity();
      });
      ui.btnSurge.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        if (this.input.onSurge) this.input.onSurge();
      });
      ui.btnPause.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        if (this.input.onTogglePause) this.input.onTogglePause();
      });
      ui.btnTouchRestart.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.startNewGame();
      });
    }

    loadLevel(index) {
      this.levelIndex = clamp(index, 0, Math.max(0, this.levels.length - 1));
      const cfg = this.levels[this.levelIndex];
      this.currentLevel = cfg;
      this.wave = cfg.level;
      this.stations = cfg.stations.map(
        (s) => new Station(s.id, this.arena.width * s.xRatio, s.y, s.polarity)
      );
      this.nodes = cfg.nodes.map(
        (n) => new RelayNode(n.id, this.arena.width * n.xRatio, n.y, n.polarity)
      );
      this.spotlights = cfg.spotlights.map(
        (sp) => new SpotlightHazard(this.arena.width * sp.xRatio, this.arena.width, sp.speed, sp.mode || "sweep")
      );
      this.requiredPairs = cfg.requiredPairs;
      this.completedPairs = new Set();
      this.connections = [];
      this.hazards = [];
      this.targets = [];
      this.harpoon = null;
      this.selectedStation = null;
      this.spawnTimer = 0.6;
      this.hazardTimer = cfg.hazardInterval;
      this.levelTimer = cfg.timeLimit || 45;
    }

    startNewGame(startIndex = 0) {
      this.player = new Player(this.arena.width, this.arena.height);
      this.particles = [];
      this.rings = [];
      this.floatingTexts = [];
      this.shakeTime = 0;
      this.failureReason = "Hull integrity lost.";
      this.score = 0;
      this.hull = 3;
      this.charge = 0;
      this.loadLevel(startIndex);
      this.setState(GAME_STATE.PLAYING);
      this.syncUI();
    }

    retryLevel() {
      this.player = new Player(this.arena.width, this.arena.height);
      this.particles = [];
      this.rings = [];
      this.floatingTexts = [];
      this.shakeTime = 0;
      this.failureReason = "Hull integrity lost.";
      this.hull = 3;
      this.charge = 0;
      this.loadLevel(this.levelIndex);
      this.setState(GAME_STATE.PLAYING);
      this.syncUI();
    }

    setState(nextState) {
      this.state = nextState;
      this.input.clearAll();
      if (nextState === GAME_STATE.PLAYING && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      ui.startScreen.classList.toggle("active", nextState === GAME_STATE.MENU);
      if (ui.howToPlayScreen) {
        ui.howToPlayScreen.classList.toggle("active", nextState === GAME_STATE.HOW_TO_PLAY);
      }
      if (ui.settingsScreen) {
        ui.settingsScreen.classList.toggle("active", nextState === GAME_STATE.SETTINGS);
      }
      ui.pauseScreen.classList.toggle("active", nextState === GAME_STATE.PAUSED);
      ui.gameOverScreen.classList.toggle("active", nextState === GAME_STATE.GAME_OVER);
      ui.victoryScreen.classList.toggle("active", nextState === GAME_STATE.VICTORY);
    }

    createStations() {
      const w = this.arena.width;
      return [
        new Station("S1", w * 0.16, 250, POLARITY.CYAN),
        new Station("S2", w * 0.5, 145, POLARITY.AMBER),
        new Station("S3", w * 0.84, 250, POLARITY.CYAN),
      ];
    }

    createNodes() {
      const w = this.arena.width;
      return [
        new RelayNode("N1", w * 0.34, 210, POLARITY.CYAN),
        new RelayNode("N2", w * 0.66, 210, POLARITY.AMBER),
      ];
    }

    triggerSurge() {
      this.charge = 0;
      this.shakeTime = 0.28;
      this.sound.playSurge();
      this.addFloatingText(this.arena.width / 2, this.arena.height / 2, "COMMUTATOR SURGE!", "#ffffff");
      for (const t of this.targets) {
        this.score += 150;
        this.spawnBurst(t.x, t.y, COLORS[t.polarity], 14);
      }
      this.targets = [];
      this.wave = Math.floor(this.score / 800) + 1;
      this.syncUI();
    }

    addFloatingText(x, y, text, color) {
      this.floatingTexts.push(new FloatingText(x, y, text, color));
    }

    addShockwave(x, y, color, maxRadius = 60) {
      this.rings.push(new ShockwaveRing(x, y, color, maxRadius));
    }

    spawnBurst(x, y, color, count = 10) {
      for (let i = 0; i < count; i += 1) {
        this.particles.push(new Particle(x, y, color));
      }
    }

    syncUI() {
      ui.score.textContent = String(this.score);
      ui.wave.textContent = String(this.wave);
      ui.hull.textContent = this.hull === 1 ? "1 (CRITICAL!)" : String(this.hull);
      ui.hull.style.color = this.hull === 1 ? COLORS.DANGER : "";
      ui.polarity.textContent = this.player.polarity;
      ui.polarity.className = `hud-value ${
        this.player.polarity === POLARITY.CYAN ? "polarity-cyan" : "polarity-amber"
      }`;
      ui.objectives.textContent = `${this.completedPairs.size} / ${this.requiredPairs.length}`;
      if (ui.timer) {
        const secs = Math.max(0, Math.ceil(this.levelTimer));
        ui.timer.textContent = `${secs}s`;
        ui.timer.style.color = secs <= 10 ? COLORS.DANGER : "";
      }
      if (ui.tutorialBanner) {
        const showTut = this.state === GAME_STATE.PLAYING && this.levelIndex === 0;
        ui.tutorialBanner.classList.toggle("active", showTut);
        if (showTut) {
          if (this.completedPairs.size > 0) {
            ui.tutorialBanner.textContent = "Step 3: Complete the remaining link before time runs out—avoid the spotlight!";
          } else if (this.selectedStation) {
            ui.tutorialBanner.textContent = "Step 2: Match polarity (E / Right-Click) and hit the next station to link!";
          } else {
            ui.tutorialBanner.textContent = "Step 1: Aim & fire your harpoon at Station S1 or S2 to set a Cable Origin.";
          }
        }
      }
      ui.chargeFill.style.width = `${Math.min(100, this.charge)}%`;
      ui.finalScore.textContent = String(this.score);
      ui.finalWave.textContent = String(this.wave);
      if (ui.failureReason) ui.failureReason.textContent = this.failureReason;
      ui.victoryScore.textContent = String(this.score);
      ui.victoryWave.textContent = String(this.wave);
    }

    update(dt) {
      this.envTime += dt;
      for (const m of this.ambientMotes) {
        m.y -= m.speedY * dt;
        m.x += (m.drift + Math.sin(this.envTime + m.phase) * 6) * dt;
        if (m.y < -10) {
          m.y = this.arena.height + 10;
          m.x = Math.random() * this.arena.width;
        }
      }

      if (this.state !== GAME_STATE.PLAYING) return;

      this.levelTimer -= dt;
      if (this.levelTimer <= 0) {
        this.levelTimer = 0;
        this.failureReason = "Time expired before completing objectives!";
        this.syncUI();
        this.setState(GAME_STATE.GAME_OVER);
        return;
      }
      this.syncUI();

      this.player.update(dt, this.input, this.arena.width);

      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.targets.push(new Target(this.arena.width, this.currentLevel.targetSpeed));
        this.spawnTimer = this.currentLevel.spawnInterval;
      }

      this.hazardTimer -= dt;
      if (this.hazardTimer <= 0) {
        this.hazards.push(new CableHazard(this.arena.width, this.currentLevel.hazardSpeed));
        this.hazardTimer = this.currentLevel.hazardInterval;
      }

      if (this.harpoon) {
        this.harpoon.update(dt, this.player, this.arena.width, this.arena.height);
        if (!this.harpoon.active) {
          this.harpoon = null;
        }
      }

      for (const station of this.stations) station.update(dt);
      for (const node of this.nodes) node.update(dt);
      for (const conn of this.connections) conn.update(dt);
      for (const hazard of this.hazards) hazard.update(dt, this.arena.width);
      for (const spotlight of this.spotlights) spotlight.update(dt);
      for (const target of this.targets) target.update(dt, this.arena.width);

      this.checkInteractions();

      this.hazards = this.hazards.filter((h) => h.alive);
      this.connections = this.connections.filter((c) => c.life > 0);
      this.targets = this.targets.filter((t) => t.alive);
      for (const p of this.particles) p.update(dt);
      this.particles = this.particles.filter((p) => p.life > 0);
      for (const r of this.rings) r.update(dt);
      this.rings = this.rings.filter((r) => r.life > 0);
      for (const ft of this.floatingTexts) ft.update(dt);
      this.floatingTexts = this.floatingTexts.filter((ft) => ft.life > 0);
      if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
    }

    checkInteractions() {
      // 1. Harpoon vs Endpoints, Hazards, and Targets
      if (this.harpoon && !this.harpoon.returning) {
        const endpoints = [...this.stations, ...this.nodes];
        for (const endpoint of endpoints) {
          const dist = Math.hypot(this.harpoon.x - endpoint.x, this.harpoon.y - endpoint.y);
          if (dist <= this.harpoon.radius + endpoint.radius) {
            this.harpoon.returning = true;
            if (!this.selectedStation) {
              this.selectedStation = endpoint;
              this.addFloatingText(endpoint.x, endpoint.y - 28, "CABLE ORIGIN", "#ffffff");
            } else if (this.selectedStation === endpoint) {
              endpoint.polarity = endpoint.polarity === POLARITY.CYAN ? POLARITY.AMBER : POLARITY.CYAN;
              this.addFloatingText(endpoint.x, endpoint.y - 28, endpoint.polarity, COLORS[endpoint.polarity]);
              this.selectedStation = null;
            } else {
              const validation = validateConnection(
                this.selectedStation,
                endpoint,
                this.harpoon.polarity,
                this.connections,
                this.requiredPairs
              );
              if (!validation.valid) {
                this.shakeTime = 0.12;
                this.sound.playError();
                this.spawnBurst(endpoint.x, endpoint.y, COLORS.DANGER, 8);
                this.addShockwave(endpoint.x, endpoint.y, COLORS.DANGER, 48);
                this.addFloatingText(endpoint.x, endpoint.y - 28, validation.reason, COLORS.DANGER);
                this.selectedStation = null;
                break;
              }

              this.connections.push(new Connection(this.selectedStation, endpoint, this.harpoon.polarity));
              const bonus = validation.isRequired && !this.completedPairs.has(validation.pairKey) ? 200 : 80;
              if (validation.isRequired) this.completedPairs.add(validation.pairKey);

              this.score += bonus;
              this.charge = Math.min(100, this.charge + (validation.isRequired ? 25 : 15));
              this.sound.playLink();
              this.spawnBurst(endpoint.x, endpoint.y, COLORS[this.harpoon.polarity], 12);
              this.addShockwave(
                endpoint.x,
                endpoint.y,
                COLORS[this.harpoon.polarity],
                validation.isRequired ? 85 : 55
              );
              this.addFloatingText(
                endpoint.x,
                endpoint.y - 28,
                validation.isRequired ? `+${bonus} REQUIRED LINK!` : `+${bonus} CABLED!`,
                COLORS[this.harpoon.polarity]
              );
              this.selectedStation = null;

              if (this.completedPairs.size >= this.requiredPairs.length) {
                this.score += 300;
                const nextIndex = this.levelIndex + 1;
                if (nextIndex >= this.levels.length) {
                  this.syncUI();
                  this.setState(GAME_STATE.VICTORY);
                  break;
                }
                this.loadLevel(nextIndex);
                this.addFloatingText(
                  this.arena.width / 2,
                  this.arena.height / 2 - 40,
                  `LEVEL ${this.wave}: ${this.currentLevel.name.toUpperCase()}`,
                  "#ffffff"
                );
              }

              this.syncUI();
              if (this.score >= VICTORY_SCORE) {
                this.setState(GAME_STATE.VICTORY);
              }
            }
            break;
          }
        }
      }

      if (this.harpoon && !this.harpoon.returning) {
        for (const hazard of this.hazards) {
          if (!hazard.alive) continue;
          const dist = Math.hypot(this.harpoon.x - hazard.x, this.harpoon.y - hazard.y);
          if (dist <= this.harpoon.radius + hazard.radius) {
            hazard.alive = false;
            this.harpoon.returning = true;
            this.score += 100;
            this.spawnBurst(hazard.x, hazard.y, COLORS.DANGER, 12);
            this.addFloatingText(hazard.x, hazard.y - 16, "+100 HAZARD!", COLORS.DANGER);
            this.syncUI();
            break;
          }
        }
      }

      // 2. Cables vs Hazards
      for (const hazard of this.hazards) {
        if (!hazard.alive) continue;
        for (const conn of this.connections) {
          if (conn.life > 0 && conn.intersectsCircle(hazard.x, hazard.y, hazard.radius)) {
            conn.life = 0;
            this.shakeTime = 0.16;
            this.spawnBurst(hazard.x, hazard.y, COLORS.DANGER, 10);
            this.addFloatingText(hazard.x, hazard.y - 18, "CABLE SEVERED!", COLORS.DANGER);
          }
        }
      }

      // 3. Spotlights vs Player and Cable Interference
      for (const spotlight of this.spotlights) {
        if (spotlight.hitsPlayer(this.player)) {
          spotlight.cooldown = 1.6;
          this.hull -= 1;
          this.shakeTime = 0.25;
          this.spawnBurst(this.player.x, this.player.y, COLORS.DANGER, 10);
          this.addFloatingText(this.player.x, this.player.y - 28, "SPOTLIGHT HIT!", COLORS.DANGER);
          this.syncUI();
          if (this.hull <= 0) {
            this.failureReason = "Caught in sweeping spotlight!";
            this.syncUI();
            this.setState(GAME_STATE.GAME_OVER);
          }
        }

        for (const conn of this.connections) {
          if (conn.life > 0 && spotlight.interferesWithCable(conn)) {
            spotlight.interferenceCooldown = 1.0;
            conn.life = Math.max(0, conn.life - 3.0);
            const midX = (conn.a.x + conn.b.x) * 0.5;
            const midY = (conn.a.y + conn.b.y) * 0.5;
            this.spawnBurst(midX, midY, COLORS.DANGER, 6);
            this.addFloatingText(midX, midY - 12, "SPOTLIGHT INTERFERENCE!", COLORS.DANGER);
            break;
          }
        }
      }

      // 4. Targets vs Harpoon, Cables, and Floor
      for (const target of this.targets) {
        if (!target.alive) continue;

        if (this.harpoon && !this.harpoon.returning) {
          const dist = Math.hypot(this.harpoon.x - target.x, this.harpoon.y - target.y);
          if (dist <= this.harpoon.radius + target.radius) {
            target.alive = false;
            this.harpoon.returning = true;

            const matched = this.harpoon.polarity === target.polarity;
            const pts = matched ? 120 : 40;
            this.score += pts;
            this.charge = Math.min(100, this.charge + (matched ? 25 : 8));
            this.sound.playHit(matched);
            this.wave = Math.floor(this.score / 800) + 1;
            this.spawnBurst(target.x, target.y, COLORS[target.polarity], matched ? 14 : 6);
            this.addFloatingText(
              target.x,
              target.y - 14,
              matched ? `+${pts} MATCH!` : `+${pts}`,
              COLORS[target.polarity]
            );
            this.syncUI();
            if (this.score >= VICTORY_SCORE) {
              this.setState(GAME_STATE.VICTORY);
            }
            continue;
          }
        }

        for (const conn of this.connections) {
          if (conn.life > 0 && conn.intersectsCircle(target.x, target.y, target.radius)) {
            target.alive = false;
            this.score += 90;
            this.charge = Math.min(100, this.charge + 12);
            this.wave = Math.floor(this.score / 800) + 1;
            this.spawnBurst(target.x, target.y, COLORS[conn.polarity], 10);
            this.addFloatingText(target.x, target.y - 14, "+90 INTERCEPT!", COLORS[conn.polarity]);
            this.syncUI();
            if (this.score >= VICTORY_SCORE) {
              this.setState(GAME_STATE.VICTORY);
            }
            break;
          }
        }

        if (target.alive && target.y - target.radius > this.arena.floorY) {
          target.alive = false;
          this.hull -= 1;
          this.shakeTime = 0.22;
          this.spawnBurst(target.x, this.arena.floorY - 6, COLORS.DANGER, 10);
          this.addFloatingText(target.x, this.arena.floorY - 18, "HULL -1", COLORS.DANGER);
          this.syncUI();
          if (this.hull <= 0) {
            this.failureReason = "Abyssal floor breached by drifting cores!";
            this.syncUI();
            this.setState(GAME_STATE.GAME_OVER);
          }
        }
      }
    }

    renderArena() {
      const { width, height, padding, floorY } = this.arena;

      // Abyssal gradient backdrop
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, "#0a1e36");
      grad.addColorStop(0.55, "#05101e");
      grad.addColorStop(1, "#02060d");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Volumetric light shafts from the surface
      ctx.save();
      for (let i = 0; i < 4; i += 1) {
        const baseX = 140 + i * 220 + Math.sin(this.envTime * 0.35 + i) * 18;
        const beamGrad = ctx.createLinearGradient(baseX, 0, baseX + 90, height * 0.85);
        beamGrad.addColorStop(0, "rgba(56, 189, 248, 0.08)");
        beamGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(baseX - 45, 0);
        ctx.lineTo(baseX + 45, 0);
        ctx.lineTo(baseX + 150, height * 0.85);
        ctx.lineTo(baseX + 10, height * 0.85);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Subtle arena grid
      ctx.strokeStyle = "rgba(56, 189, 248, 0.05)";
      ctx.lineWidth = 1;
      for (let x = 0; x <= width; x += 60) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y <= height; y += 60) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Distant abyssal trench silhouette
      ctx.fillStyle = "rgba(4, 12, 24, 0.85)";
      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(0, height - 55);
      ctx.lineTo(110, height - 78);
      ctx.lineTo(240, height - 48);
      ctx.lineTo(390, height - 86);
      ctx.lineTo(540, height - 52);
      ctx.lineTo(700, height - 82);
      ctx.lineTo(840, height - 56);
      ctx.lineTo(width, height - 70);
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();

      // Ambient bioluminescent motes
      for (const m of this.ambientMotes) {
        ctx.fillStyle = `rgba(125, 211, 252, ${m.alpha})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Arena perimeter frame & corner brackets
      ctx.strokeStyle = "rgba(56, 189, 248, 0.22)";
      ctx.lineWidth = 2;
      ctx.strokeRect(padding, padding, width - padding * 2, height - padding * 2);

      const b = 18;
      ctx.strokeStyle = "rgba(56, 189, 248, 0.65)";
      ctx.lineWidth = 2.5;
      // Top-left, top-right, bottom-left, bottom-right brackets
      ctx.beginPath();
      ctx.moveTo(padding, padding + b);
      ctx.lineTo(padding, padding);
      ctx.lineTo(padding + b, padding);
      ctx.moveTo(width - padding - b, padding);
      ctx.lineTo(width - padding, padding);
      ctx.lineTo(width - padding, padding + b);
      ctx.moveTo(padding, height - padding - b);
      ctx.lineTo(padding, height - padding);
      ctx.lineTo(padding + b, height - padding);
      ctx.moveTo(width - padding - b, height - padding);
      ctx.lineTo(width - padding, height - padding);
      ctx.lineTo(width - padding, height - padding - b);
      ctx.stroke();

      // Breach / floor line
      ctx.strokeStyle = "rgba(251, 113, 133, 0.4)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(padding, floorY);
      ctx.lineTo(width - padding, floorY);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    render() {
      const scaleX = canvas.width / this.arena.width;
      const scaleY = canvas.height / this.arena.height;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const shakeX = this.shakeEnabled && this.shakeTime > 0 ? (Math.random() - 0.5) * 6 : 0;
      const shakeY = this.shakeEnabled && this.shakeTime > 0 ? (Math.random() - 0.5) * 6 : 0;
      ctx.setTransform(scaleX, 0, 0, scaleY, shakeX * scaleX, shakeY * scaleY);

      this.renderArena();

      for (const spotlight of this.spotlights) spotlight.draw(ctx, this.arena.floorY);
      for (const conn of this.connections) conn.draw(ctx, this.envTime);
      for (const station of this.stations) {
        station.draw(ctx, station === this.selectedStation);
      }
      for (const node of this.nodes) {
        node.draw(ctx, node === this.selectedStation);
      }
      for (const hazard of this.hazards) hazard.draw(ctx);
      for (const target of this.targets) target.draw(ctx);
      if (this.harpoon) this.harpoon.draw(ctx);
      this.player.draw(ctx);
      for (const p of this.particles) p.draw(ctx);
      for (const r of this.rings) r.draw(ctx);
      for (const ft of this.floatingTexts) ft.draw(ctx);
    }

    loop(timestamp) {
      if (this.lastTime === 0) {
        this.lastTime = timestamp;
      }
      const dt = Math.min(0.05, Math.max(0, (timestamp - this.lastTime) / 1000));
      this.lastTime = timestamp;
      this.update(dt);
      this.render();
      requestAnimationFrame((ts) => this.loop(ts));
    }
  }

  new Game();
})();
