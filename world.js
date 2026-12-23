(() => {
  'use strict';

  const RC = typeof window !== 'undefined' ? (window.RC = window.RC || {}) : globalThis.RC;

  const CONFIG = Object.freeze({
    viewHeight: 540,
    minViewWidth: 660,
    gravity: 1400,
    chargeTime: 0.8,
    coyoteTime: 0.12,
    bufferTime: 0.14,
    runSpeed: 55,
    chargeRunSpeed: 24,
    edgeZone: 30,
    footHalf: 7,
    pxPerMeter: 20
  });

  // Physics
  function launch(body, charge) {
    body.vx = 200 + 260 * charge;
    body.vy = -(330 + 330 * charge);
  }

  function stepAir(body, wind, dt) {
    body.vx += wind * dt;
    body.vy += CONFIG.gravity * dt;
    body.x += body.vx * dt;
    body.y += body.vy * dt;
  }

  // Jarak horizontal maksimum saat mendarat di ketinggian rise (positif = lebih tinggi)
  function maxReach(rise, wind) {
    const body = { x: 0, y: 0, vx: 0, vy: 0 };
    launch(body, 1);
    while (body.vy < 0 || body.y < -rise) stepAir(body, wind, 1 / 120);
    return body.x;
  }

  // Roofs
  const between = (min, max) => min + Math.random() * (max - min);

  function makeWind(index) {
    if (index < 2) return 0;
    const strength = Math.min(40 + index * 5, 120);
    return Math.round(between(-strength, strength));
  }

  function firstRoof() {
    return { index: 0, x: -80, width: 340, top: 390, wind: 0, seed: 1 };
  }

  function nextRoof(prev) {
    const index = prev.index + 1;
    const level = Math.min(index / 40, 1);
    const top = Math.round(Math.max(270, Math.min(440, prev.top + between(-80, 90))));
    const reach = maxReach(prev.top - top, prev.wind);
    const maxGap = Math.min(reach * (0.55 + 0.22 * level), 290);
    const gap = Math.round(between(Math.min(60 + 50 * level, maxGap), maxGap));
    const width = Math.round(between(190 - 75 * level, 280 - 110 * level));
    return { index, x: prev.x + prev.width + gap, width, top, wind: makeWind(index), seed: Math.floor(between(1, 1e6)) };
  }

  RC.world = { CONFIG, launch, stepAir, maxReach, firstRoof, nextRoof };
})();
