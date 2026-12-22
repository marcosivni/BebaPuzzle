/**
 * Efeitos sonoros leves via Web Audio API (estilo marimba da Turma da Beba)
 * + BGM perpétuo em loop do episódio enquanto monta o quebra-cabeça.
 */
window.BebaSound = (function () {
  const TARGET_BGM_VOL = 0.32;
  let ctx = null;
  let enabled = true;
  let musicEnabled = true;

  // Estado do BGM perpétuo
  let bgmAudio = null;
  let currentBgmSrc = null;
  let bgmShouldPlay = false;
  let fadeRaf = null;
  let duckTimer = null;
  let unlockAttached = false;

  try {
    const saved = localStorage.getItem("beba_puzzle_sound");
    if (saved !== null) enabled = saved === "1";
    const savedMusic = localStorage.getItem("beba_puzzle_music");
    if (savedMusic !== null) musicEnabled = savedMusic === "1";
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

  function ensureBgmElement() {
    if (!bgmAudio) {
      bgmAudio = new Audio();
      bgmAudio.loop = true;
      bgmAudio.preload = "auto";
      bgmAudio.volume = 0;
      bgmAudio.setAttribute("playsinline", "");
    }
    return bgmAudio;
  }

  function fadeBgmTo(targetVol, durationMs, onDone) {
    if (fadeRaf) {
      cancelAnimationFrame(fadeRaf);
      fadeRaf = null;
    }
    if (!bgmAudio) {
      if (onDone) onDone();
      return;
    }
    const startVol = bgmAudio.volume;
    const startTime = performance.now();
    const dur = Math.max(40, durationMs);

    const step = (now) => {
      const t = Math.min(1, (now - startTime) / dur);
      bgmAudio.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * t));
      if (t < 1) {
        fadeRaf = requestAnimationFrame(step);
      } else {
        fadeRaf = null;
        if (onDone) onDone();
      }
    };
    fadeRaf = requestAnimationFrame(step);
  }

  function attachUnlockFallback() {
    if (unlockAttached) return;
    unlockAttached = true;
    const resumeOnGesture = () => {
      unlockAttached = false;
      window.removeEventListener("pointerdown", resumeOnGesture, true);
      window.removeEventListener("keydown", resumeOnGesture, true);
      if (bgmShouldPlay && enabled && musicEnabled && bgmAudio && bgmAudio.paused) {
        tryPlayBgm();
      }
    };
    window.addEventListener("pointerdown", resumeOnGesture, true);
    window.addEventListener("keydown", resumeOnGesture, true);
  }

  function tryPlayBgm() {
    if (!bgmAudio || !bgmShouldPlay || !enabled || !musicEnabled) return;
    const p = bgmAudio.play();
    if (p && typeof p.then === "function") {
      p.then(() => {
        fadeBgmTo(TARGET_BGM_VOL, 550);
      }).catch(() => {
        attachUnlockFallback();
      });
    } else {
      fadeBgmTo(TARGET_BGM_VOL, 550);
    }
  }

  function syncBgmPlayback() {
    if (!bgmAudio) return;
    if (bgmShouldPlay && enabled && musicEnabled && !document.hidden) {
      if (bgmAudio.paused) {
        bgmAudio.volume = 0;
        tryPlayBgm();
      } else {
        fadeBgmTo(TARGET_BGM_VOL, 280);
      }
    } else if (!bgmAudio.paused) {
      fadeBgmTo(0, 260, () => {
        if ((!bgmShouldPlay || !enabled || !musicEnabled || document.hidden) && bgmAudio) {
          bgmAudio.pause();
        }
      });
    }
  }

  // Pausa automaticamente ao trocar de aba/minimizar no celular e retoma ao voltar
  document.addEventListener("visibilitychange", () => {
    if (!bgmAudio || !bgmShouldPlay) return;
    if (document.hidden) {
      if (!bgmAudio.paused) bgmAudio.pause();
    } else if (enabled && musicEnabled) {
      bgmAudio.volume = 0;
      tryPlayBgm();
    }
  });

  return {
    isEnabled() {
      return enabled;
    },
    isMusicEnabled() {
      return musicEnabled && enabled;
    },
    toggle() {
      enabled = !enabled;
      try {
        localStorage.setItem("beba_puzzle_sound", enabled ? "1" : "0");
      } catch (_) {}
      if (enabled) this.playClick();
      syncBgmPlayback();
      return enabled;
    },
    toggleMusic() {
      if (!enabled) {
        enabled = true;
        musicEnabled = true;
        try {
          localStorage.setItem("beba_puzzle_sound", "1");
          localStorage.setItem("beba_puzzle_music", "1");
        } catch (_) {}
      } else {
        musicEnabled = !musicEnabled;
        try {
          localStorage.setItem("beba_puzzle_music", musicEnabled ? "1" : "0");
        } catch (_) {}
      }
      if (enabled) this.playClick();
      syncBgmPlayback();
      return this.isMusicEnabled();
    },
    startBgm(src) {
      if (!src) return;
      bgmShouldPlay = true;
      const audio = ensureBgmElement();
      if (currentBgmSrc !== src) {
        currentBgmSrc = src;
        audio.pause();
        audio.src = src;
        audio.currentTime = 0;
        audio.volume = 0;
      }
      if (enabled && musicEnabled && !document.hidden) {
        if (audio.paused) {
          tryPlayBgm();
        } else {
          fadeBgmTo(TARGET_BGM_VOL, 350);
        }
      }
    },
    stopBgm() {
      bgmShouldPlay = false;
      if (duckTimer) {
        clearTimeout(duckTimer);
        duckTimer = null;
      }
      if (!bgmAudio || bgmAudio.paused) return;
      fadeBgmTo(0, 380, () => {
        if (!bgmShouldPlay && bgmAudio) {
          bgmAudio.pause();
        }
      });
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
      // Abaixa suavemente o BGM durante a fanfarra de vitória e depois restaura
      if (bgmAudio && !bgmAudio.paused && bgmShouldPlay && enabled && musicEnabled) {
        fadeBgmTo(0.11, 180);
        if (duckTimer) clearTimeout(duckTimer);
        duckTimer = setTimeout(() => {
          if (bgmShouldPlay && enabled && musicEnabled && !document.hidden) {
            fadeBgmTo(TARGET_BGM_VOL, 650);
          }
        }, 1250);
      }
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
