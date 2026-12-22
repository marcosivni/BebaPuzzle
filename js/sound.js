/**
 * Efeitos sonoros leves via Web Audio API (estilo marimba da Turma da Beba)
 * Zero arquivos de áudio pesados para baixar!
 */
window.BebaSound = (function () {
  let ctx = null;
  let enabled = true;

  try {
    const saved = localStorage.getItem("beba_puzzle_sound");
    if (saved !== null) enabled = saved === "1";
  } catch (_) {}

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, startOffset, duration, type = "sine", peak = 0.16) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + startOffset;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  return {
    isEnabled() {
      return enabled;
    },
    toggle() {
      enabled = !enabled;
      try {
        localStorage.setItem("beba_puzzle_sound", enabled ? "1" : "0");
      } catch (_) {}
      if (enabled) this.playClick();
      return enabled;
    },
    playClick() {
      playTone(540, 0, 0.07, "triangle", 0.1);
    },
    playPickup() {
      playTone(440, 0, 0.06, "sine", 0.08);
      playTone(587.33, 0.03, 0.07, "sine", 0.07);
    },
    playSnap(combo = 1) {
      // Escala pentatônica alegre em marimba conforme sequência de acertos
      const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
      const base = scale[(combo - 1) % scale.length];
      playTone(base, 0, 0.16, "triangle", 0.18);
      playTone(base * 1.5, 0.055, 0.18, "sine", 0.12);
      if (navigator.vibrate) {
        try {
          navigator.vibrate(14);
        } catch (_) {}
      }
    },
    playOops() {
      playTone(290, 0, 0.09, "sine", 0.07);
      playTone(240, 0.06, 0.11, "sine", 0.06);
    },
    playHint() {
      playTone(659.25, 0, 0.1, "sine", 0.1);
      playTone(880.0, 0.09, 0.16, "sine", 0.11);
    },
    playWin() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
      const times = [0, 0.1, 0.2, 0.3, 0.44, 0.56];
      const durs = [0.16, 0.16, 0.16, 0.22, 0.14, 0.42];
      notes.forEach((n, i) => {
        playTone(n, times[i], durs[i], "triangle", 0.17);
        playTone(n * 2, times[i], durs[i] * 0.7, "sine", 0.05);
      });
      if (navigator.vibrate) {
        try {
          navigator.vibrate([25, 45, 25, 45, 60]);
        } catch (_) {}
      }
    },
  };
})();
