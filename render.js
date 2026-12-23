(() => {
  'use strict';

  const RC = window.RC = window.RC || {};
  const { CONFIG } = RC.world;

  const LAYERS = [
    { factor: 0.12, color: '#35305f', base: 250, spread: 130, step: 70, lit: 0 },
    { factor: 0.28, color: '#2a2750', base: 340, spread: 120, step: 96, lit: 0.08 },
    { factor: 0.52, color: '#1f1e3f', base: 430, spread: 100, step: 128, lit: 0.1 }
  ];

  const hash = (n) => {
    const s = Math.sin(n * 127.1) * 43758.5453;
    return s - Math.floor(s);
  };

  // Background
  function drawSky(ctx, view) {
    const sky = ctx.createLinearGradient(0, 0, 0, view.height);
    sky.addColorStop(0, '#141633');
    sky.addColorStop(0.6, '#4a356d');
    sky.addColorStop(1, '#d9736a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, view.width, view.height);
    ctx.fillStyle = '#ffe9c4';
    ctx.beginPath();
    ctx.arc(view.width * 0.78, view.offsetY * 0.6 + 120, 30, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawLayer(ctx, view, camera, layer, n) {
    const scroll = camera.x * layer.factor;
    const first = Math.floor(scroll / layer.step) - 1;
    const last = first + Math.ceil(view.width / layer.step) + 2;
    for (let i = first; i <= last; i++) {
      const x = i * layer.step - scroll;
      const top = layer.base - hash(i + n * 999) * layer.spread + view.offsetY - camera.y * layer.factor;
      const width = layer.step * (0.72 + hash(i * 3 + n) * 0.34);
      ctx.fillStyle = layer.color;
      ctx.fillRect(x, top, width, view.height - top);
      if (hash(i * 7 + n) > 0.7) ctx.fillRect(x + width / 2, top - 22, 3, 22);
      if (!layer.lit) continue;
      ctx.fillStyle = 'rgba(255, 209, 102, 0.35)';
      for (let col = 8; col < width - 10; col += 16) {
        for (let row = 12; row < 130; row += 20) {
          if (hash(i * 31 + col * 7 + row + n) < layer.lit) ctx.fillRect(x + col, top + row, 5, 7);
        }
      }
    }
  }

  function drawStreaks(ctx, view, wind, time) {
    if (!wind) return;
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.06 + Math.abs(wind) / 900})`;
    ctx.lineWidth = 1.5;
    const span = view.width + 120;
    const length = 14 + Math.abs(wind) * 0.3;
    ctx.beginPath();
    for (let i = 0; i < 22; i++) {
      const travel = hash(i) * span + time * wind * (2 + hash(i + 50) * 2);
      const x = ((travel % span) + span) % span - 60;
      const y = hash(i + 100) * view.height * 0.75;
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.sign(wind) * length, y);
    }
    ctx.stroke();
  }

  // Roofs
  function drawRoof(ctx, roof, bottom) {
    ctx.fillStyle = '#10102a';
    ctx.fillRect(roof.x, roof.top, roof.width, bottom - roof.top);
    ctx.fillStyle = '#6b649c';
    ctx.fillRect(roof.x, roof.top, roof.width, 7);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(roof.x, roof.top, CONFIG.edgeZone, 7);
    ctx.fillRect(roof.x + roof.width - CONFIG.edgeZone, roof.top, CONFIG.edgeZone, 7);
    for (let col = 16; col < roof.width - 20; col += 28) {
      for (let row = 28; row < bottom - roof.top; row += 34) {
        ctx.fillStyle = hash(roof.seed + col * 13 + row) < 0.2 ? '#e8a75a' : '#1d1d40';
        ctx.fillRect(roof.x + col, roof.top + row, 10, 16);
      }
    }
  }

  // Courier
  function drawCourier(ctx, game, time) {
    const { player, charge, wind } = game;
    const crouch = player.charging ? charge * 9 : 0;
    const running = player.grounded && game.mode === 'play';
    const swing = running ? Math.sin(time * 14) * 6 : 4;
    ctx.save();
    ctx.translate(player.x, player.y);

    ctx.strokeStyle = '#f6f1ff';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -13 + crouch * 0.5);
    ctx.lineTo(swing, -2);
    ctx.moveTo(0, -13 + crouch * 0.5);
    ctx.lineTo(-swing, -2);
    ctx.stroke();

    ctx.fillStyle = '#c98b4b';
    ctx.fillRect(-16, -33 + crouch, 11, 14);
    ctx.fillStyle = '#ef6a5b';
    ctx.fillRect(-7, -32 + crouch, 14, 20 - crouch * 0.4);
    ctx.fillStyle = '#ffd9b3';
    ctx.beginPath();
    ctx.arc(1, -39 + crouch, 7, 0, Math.PI * 2);
    ctx.fill();

    const flutter = Math.sin(time * 11) * 3;
    ctx.strokeStyle = '#7ee0d2';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-3, -32 + crouch);
    ctx.quadraticCurveTo(-14, -34 + crouch + flutter, -22 + wind * 0.12, -30 + crouch - flutter);
    ctx.stroke();

    if (player.charging) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fillRect(-22, -60, 44, 6);
      ctx.fillStyle = charge >= 1 ? '#ef6a5b' : '#ffd166';
      ctx.fillRect(-22, -60, 44 * charge, 6);
    }
    ctx.restore();
  }

  function draw(ctx, view, game, time) {
    ctx.setTransform(view.pixelScale, 0, 0, view.pixelScale, 0, 0);
    drawSky(ctx, view);
    LAYERS.forEach((layer, n) => drawLayer(ctx, view, game.camera, layer, n));
    drawStreaks(ctx, view, game.wind, time);

    ctx.save();
    ctx.translate(-game.camera.x, view.offsetY - game.camera.y);
    const bottom = view.height - view.offsetY + game.camera.y + 10;
    game.roofs.forEach((roof) => drawRoof(ctx, roof, bottom));
    drawCourier(ctx, game, time);
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    game.popups.forEach((popup) => {
      ctx.globalAlpha = Math.min(popup.life * 2, 1);
      ctx.fillStyle = popup.edge ? '#ffd166' : '#f6f1ff';
      ctx.fillText(popup.text, popup.x, popup.y);
    });
    ctx.restore();
  }

  RC.draw = draw;
})();
