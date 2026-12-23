(() => {
  'use strict';

  const RC = window.RC = window.RC || {};
  const KEY = 'rooftopCourier.sound';
  let ctx = null;
  let chargeNode = null;
  let enabled = true;

  try { enabled = localStorage.getItem(KEY) !== 'off'; } catch { /* storage diblokir */ }

  // Context
  function unlock() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!enabled || !Ctx) return;
    if (!ctx) ctx = new Ctx();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(from, to, duration, type = 'square', volume = 0.08, delay = 0) {
    if (!enabled || !ctx) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + duration);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration);
  }

  // Charge
  function startCharge(maxSeconds) {
    stopCharge();
    if (!enabled || !ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(620, ctx.currentTime + maxSeconds);
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    chargeNode = osc;
  }

  function stopCharge() {
    if (!chargeNode) return;
    chargeNode.stop();
    chargeNode = null;
  }

  function toggle() {
    enabled = !enabled;
    try { localStorage.setItem(KEY, enabled ? 'on' : 'off'); } catch { /* storage diblokir */ }
    if (enabled) unlock();
    else stopCharge();
    return enabled;
  }

  RC.audio = {
    unlock,
    toggle,
    startCharge,
    stopCharge,
    isEnabled: () => enabled,
    jump: () => tone(260, 640, 0.16),
    land: () => tone(160, 70, 0.1, 'sine', 0.16),
    fail: () => tone(320, 50, 0.6, 'sawtooth', 0.1),
    perfect(combo) {
      const base = 520 * 2 ** (Math.min(combo - 1, 8) / 12);
      [1, 1.25, 1.5].forEach((ratio, i) => tone(base * ratio, base * ratio, 0.12, 'square', 0.06, i * 0.06));
    }
  };
})();
