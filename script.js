(() => {
  'use strict';

  const { world, audio, draw } = window.RC;
  const { CONFIG } = world;
  const BEST_KEY = 'rooftopCourier.bestDistance';
  const STEP = 1 / 120;
  const RESTART_GUARD = 0.25;
  const GAME_KEYS = ['Space', 'ArrowUp', 'Enter'];

  const $ = (id) => document.getElementById(id);
  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  const ui = {
    distance: $('distance'), score: $('score'), best: $('best'), sound: $('sound'),
    wind: $('wind-arrows'), combo: $('combo'), intro: $('intro'), over: $('over'),
    result: $('result'), record: $('record')
  };

  const view = { width: 960, height: 540, offsetY: 0, pixelScale: 1 };
  const input = { source: null, pressedAt: 0, bufferedAt: -1, bufferedCharge: 0 };
  let game = null;
  let best = loadBest();
  let clock = 0;
  let lastFrame = null;
  let accumulator = 0;

  // Storage
  function loadBest() {
    try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; }
  }

  function saveBest(value) {
    try { localStorage.setItem(BEST_KEY, String(value)); } catch { /* storage diblokir */ }
  }

  // State
  function newGame(mode) {
    const first = world.firstRoof();
    game = {
      mode,
      roofs: [first],
      current: first,
      player: { x: 0, y: first.top, vx: 0, vy: 0, grounded: true, charging: false, coyote: 0 },
      camera: { x: -view.width * 0.25, y: 0 },
      charge: 0,
      chargeTimer: 0,
      wind: first.wind,
      score: 0,
      distance: 0,
      combo: 0,
      popups: [],
      overAt: 0,
      recordBefore: best
    };
    input.bufferedAt = -1;
    accumulator = 0;
    extendRoofs();
    audio.stopCharge();
    ui.intro.hidden = mode !== 'ready';
    ui.over.hidden = true;
    ui.combo.hidden = true;
    updateHud();
  }

  function extendRoofs() {
    const limit = game.player.x + view.width * 2;
    let last = game.roofs[game.roofs.length - 1];
    while (last.x < limit) {
      last = world.nextRoof(last);
      game.roofs.push(last);
    }
    while (game.roofs[0].x + game.roofs[0].width < game.camera.x - 100) game.roofs.shift();
  }

  // Jump
  const canJump = () => game.player.grounded || game.player.coyote > 0;

  function startCharge() {
    game.player.charging = true;
    game.chargeTimer = 0;
    game.charge = 0;
    audio.startCharge(CONFIG.chargeTime);
  }

  function cancelCharge() {
    game.player.charging = false;
    game.charge = 0;
    audio.stopCharge();
  }

  function jump(charge) {
    const { player } = game;
    cancelCharge();
    world.launch(player, charge);
    player.grounded = false;
    player.coyote = 0;
    input.bufferedAt = -1;
    audio.jump();
  }

  // Input
  function press(source) {
    if (input.source) return;
    input.source = source;
    input.pressedAt = clock;
    audio.unlock();

    if (game.mode === 'over') {
      if (clock - game.overAt >= RESTART_GUARD) newGame('play');
      return;
    }
    if (game.mode === 'ready') {
      game.mode = 'play';
      ui.intro.hidden = true;
      return;
    }
    if (canJump()) startCharge();
  }

  function release(source) {
    if (input.source !== source) return;
    input.source = null;
    if (game.mode !== 'play') return;

    if (game.player.charging) {
      jump(game.charge);
    } else if (!canJump()) {
      input.bufferedAt = clock;
      input.bufferedCharge = Math.min((clock - input.pressedAt) / CONFIG.chargeTime, 1);
    }
  }

  function cancelInput() {
    input.source = null;
    input.bufferedAt = -1;
    cancelCharge();
  }

  // Landing
  function land(roof) {
    const { player } = game;
    player.y = roof.top;
    player.vx = 0;
    player.vy = 0;
    player.grounded = true;
    player.coyote = 0;
    audio.land();

    if (roof.index > game.current.index) scoreLanding(roof);
    game.current = roof;
    game.wind = roof.wind;

    if (input.source) {
      startCharge();
    } else if (input.bufferedAt >= 0 && clock - input.bufferedAt <= CONFIG.bufferTime) {
      jump(input.bufferedCharge);
    }
    updateHud();
  }

  function scoreLanding(roof) {
    const { player } = game;
    const edge = player.x - roof.x <= CONFIG.edgeZone || roof.x + roof.width - player.x <= CONFIG.edgeZone;
    game.combo = edge ? game.combo + 1 : 0;
    const bonus = edge ? 25 * game.combo : 0;
    const gained = 10 * (roof.index - game.current.index) + bonus;
    game.score += gained;
    game.popups.push({ x: player.x, y: roof.top - 62, text: edge ? `Presisi! +${gained}` : `+${gained}`, edge, life: 1 });

    ui.combo.hidden = game.combo < 2;
    if (game.combo >= 2) {
      ui.combo.textContent = `Combo x${game.combo}`;
      ui.combo.classList.remove('pop');
      void ui.combo.offsetWidth;
      ui.combo.classList.add('pop');
    }
    if (edge) audio.perfect(game.combo);
  }

  function gameOver() {
    game.mode = 'over';
    game.overAt = clock;
    cancelCharge();
    input.bufferedAt = -1;
    const isRecord = game.distance > game.recordBefore;
    ui.result.textContent = `Jarak ${game.distance} m · Skor ${game.score}`;
    ui.record.hidden = !isRecord;
    ui.over.hidden = false;
    ui.combo.hidden = true;
    audio.fail();
  }

  // Update
  function updatePlayer(dt) {
    const { player, current } = game;

    if (player.charging) {
      game.chargeTimer += dt;
      game.charge = Math.min(game.chargeTimer / CONFIG.chargeTime, 1);
    }

    if (player.grounded) {
      player.x += (player.charging ? CONFIG.chargeRunSpeed : CONFIG.runSpeed) * dt;
      if (player.x - CONFIG.footHalf > current.x + current.width) {
        player.grounded = false;
        player.coyote = CONFIG.coyoteTime;
        player.vx = CONFIG.runSpeed;
      }
      return;
    }

    if (player.coyote > 0) {
      player.coyote -= dt;
      if (player.coyote <= 0 && player.charging) cancelCharge();
    }

    const prevX = player.x;
    const prevY = player.y;
    world.stepAir(player, game.wind, dt);

    for (const roof of game.roofs) {
      const right = roof.x + roof.width;
      const overlaps = player.x + CONFIG.footHalf >= roof.x && player.x - CONFIG.footHalf <= right;
      if (!overlaps) continue;
      if (player.vy > 0 && prevY <= roof.top && player.y >= roof.top) {
        land(roof);
        return;
      }
      if (player.y > roof.top && prevX + CONFIG.footHalf <= roof.x) {
        player.x = roof.x - CONFIG.footHalf;
        player.vx = 0;
        player.coyote = 0;
        cancelCharge();
      }
    }

    if (player.y > Math.max(600, view.height - view.offsetY + game.camera.y + 50)) gameOver();
  }

  function update(dt) {
    clock += dt;
    if (game.mode !== 'play') return;
    updatePlayer(dt);
    game.popups.forEach((popup) => { popup.life -= dt; popup.y -= 30 * dt; });
    game.popups = game.popups.filter((popup) => popup.life > 0);

    const meters = Math.floor(game.player.x / CONFIG.pxPerMeter);
    if (game.player.grounded && meters > game.distance) {
      game.distance = meters;
      if (meters > best) {
        best = meters;
        saveBest(best);
      }
      updateHud();
    }
    extendRoofs();
  }

  function updateCamera(dt) {
    const { camera, player, current } = game;
    const targetX = player.x - view.width * 0.25;
    const targetY = (current.top - 370) * 0.5;
    const ease = 1 - Math.exp(-6 * dt);
    if (game.mode !== 'over') camera.x += (targetX - camera.x) * ease;
    camera.y += (targetY - camera.y) * ease * 0.6;
  }

  // HUD
  function updateHud() {
    ui.distance.textContent = `${game.distance} m`;
    ui.score.textContent = game.score;
    ui.best.textContent = `${best} m`;
    const level = Math.ceil(Math.abs(game.wind) / 40);
    ui.wind.textContent = level ? (game.wind > 0 ? '›' : '‹').repeat(level) : '·';
    ui.wind.setAttribute('aria-label', level ? `${game.wind > 0 ? 'searah' : 'berlawanan'}, level ${level}` : 'tenang');
  }

  function updateSoundButton() {
    const on = audio.isEnabled();
    ui.sound.textContent = `Suara: ${on ? 'on' : 'off'}`;
    ui.sound.setAttribute('aria-pressed', String(on));
  }

  // Layout
  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = Math.min(height / CONFIG.viewHeight, width / CONFIG.minViewWidth);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    view.width = width / scale;
    view.height = height / scale;
    view.offsetY = (view.height - CONFIG.viewHeight) * 0.6;
    view.pixelScale = scale * dpr;
  }

  // Loop
  function frame(now) {
    const dt = lastFrame === null ? 0 : Math.min((now - lastFrame) / 1000, 0.05);
    lastFrame = now;
    accumulator += dt;
    while (accumulator >= STEP) {
      update(STEP);
      accumulator -= STEP;
    }
    updateCamera(dt);
    draw(ctx, view, game, now / 1000);
    requestAnimationFrame(frame);
  }

  // Events
  window.addEventListener('pointerdown', (event) => {
    if (event.target.closest('button') || event.button !== 0) return;
    press(`pointer-${event.pointerId}`);
  });

  window.addEventListener('pointerup', (event) => release(`pointer-${event.pointerId}`));

  window.addEventListener('pointercancel', cancelInput);

  window.addEventListener('keydown', (event) => {
    if (!GAME_KEYS.includes(event.code) || event.target.closest('button')) return;
    event.preventDefault();
    if (!event.repeat) press(event.code);
  });

  window.addEventListener('keyup', (event) => release(event.code));

  window.addEventListener('blur', cancelInput);

  window.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('resize', resize);

  document.addEventListener('visibilitychange', () => {
    lastFrame = null;
    if (document.hidden) cancelInput();
  });

  ui.sound.addEventListener('click', () => {
    audio.toggle();
    updateSoundButton();
    ui.sound.blur();
  });

  resize();
  newGame('ready');
  updateSoundButton();
  requestAnimationFrame(frame);
})();
