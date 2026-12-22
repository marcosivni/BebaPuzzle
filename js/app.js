/**
 * Controlador principal da interface, navegação, progresso e modais
 * Turma da Beba — Quebra-Cabeça (TSP Produções)
 */
(function () {
  const STORAGE_KEY = "turma_da_beba_puzzle_progress_v1";
  const { levels, stories } = window.BEBA_DATA;

  // Estado da aplicação
  let activeStoryId = 1;
  let selectedScene = null;
  let currentScene = null;
  let currentLevel = levels[0];
  let game = null;
  let timerInterval = null;
  let elapsedSec = 0;
  let progress = loadProgress();

  // Cache de imagens carregadas
  const imageCache = new Map();

  // Elementos DOM
  const els = {
    btnHomeLogo: document.getElementById("btnHomeLogo"),
    globalStarsText: document.getElementById("globalStarsText"),
    btnMusicGlobal: document.getElementById("btnMusicGlobal"),
    btnSoundGlobal: document.getElementById("btnSoundGlobal"),

    viewHome: document.getElementById("viewHome"),
    viewGame: document.getElementById("viewGame"),
    storyTabs: Array.from(document.querySelectorAll(".story-tab")),
    storyProgress1: document.getElementById("storyProgress1"),
    storyProgress2: document.getElementById("storyProgress2"),
    storyBanner: document.getElementById("storyBanner"),
    scenesGrid: document.getElementById("scenesGrid"),

    btnBackToHome: document.getElementById("btnBackToHome"),
    gameSceneTitle: document.getElementById("gameSceneTitle"),
    btnChangeLevel: document.getElementById("btnChangeLevel"),
    gameLevelLabel: document.getElementById("gameLevelLabel"),
    gamePiecesStat: document.getElementById("gamePiecesStat"),
    gameTimerStat: document.getElementById("gameTimerStat"),
    gameProgressFill: document.getElementById("gameProgressFill"),

    boardWrap: document.getElementById("boardWrap"),
    boardCanvas: document.getElementById("boardCanvas"),
    fxCanvas: document.getElementById("fxCanvas"),
    boardLoading: document.getElementById("boardLoading"),
    trayEl: document.getElementById("trayEl"),
    trayTip: document.getElementById("trayTip"),
    dragLayer: document.getElementById("dragLayer"),

    btnToggleGhost: document.getElementById("btnToggleGhost"),
    btnToggleEdges: document.getElementById("btnToggleEdges"),
    btnHint: document.getElementById("btnHint"),
    btnShuffle: document.getElementById("btnShuffle"),

    levelModal: document.getElementById("levelModal"),
    btnCloseLevelModal: document.getElementById("btnCloseLevelModal"),
    levelModalThumb: document.getElementById("levelModalThumb"),
    levelModalKicker: document.getElementById("levelModalKicker"),
    levelModalTitle: document.getElementById("levelModalTitle"),
    levelModalCaption: document.getElementById("levelModalCaption"),
    levelsGrid: document.getElementById("levelsGrid"),

    winModal: document.getElementById("winModal"),
    winSubtitle: document.getElementById("winSubtitle"),
    winPreviewImg: document.getElementById("winPreviewImg"),
    winCaption: document.getElementById("winCaption"),
    winTime: document.getElementById("winTime"),
    winLevel: document.getElementById("winLevel"),
    winMoves: document.getElementById("winMoves"),
    btnNextLevel: document.getElementById("btnNextLevel"),
    btnNextScene: document.getElementById("btnNextScene"),
    btnReplay: document.getElementById("btnReplay"),
    btnWinHome: document.getElementById("btnWinHome"),
  };

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return {};
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch (_) {}
  }

  function recordCompletion(sceneId, levelId, seconds) {
    if (!progress[sceneId]) progress[sceneId] = {};
    const prev = progress[sceneId][levelId];
    if (!prev || seconds < prev.bestSec) {
      progress[sceneId][levelId] = { bestSec: seconds, doneAt: Date.now() };
    }
    saveProgress();
    updateCounters();
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function getStoryCompletedCount(storyId) {
    const story = stories.find((s) => s.id === storyId);
    if (!story) return 0;
    let total = 0;
    for (const sc of story.scenes) {
      const rec = progress[sc.id] || {};
      total += Object.keys(rec).length;
    }
    return total;
  }

  function updateCounters() {
    const c1 = getStoryCompletedCount(1);
    const c2 = getStoryCompletedCount(2);
    const maxPerStory = 6 * levels.length;
    els.storyProgress1.textContent = `${c1}/${maxPerStory}`;
    els.storyProgress2.textContent = `${c2}/${maxPerStory}`;
    els.globalStarsText.textContent = `${c1 + c2} / ${maxPerStory * 2}`;
  }

  function updateSoundButton() {
    const on = window.BebaSound.isEnabled();
    els.btnSoundGlobal.textContent = on ? "🔊" : "🔇";
    els.btnSoundGlobal.classList.toggle("is-muted", !on);

    const musicOn = window.BebaSound.isMusicEnabled();
    els.btnMusicGlobal.classList.toggle("is-muted", !musicOn);
    els.btnMusicGlobal.setAttribute("aria-pressed", String(musicOn));
    els.btnMusicGlobal.title = musicOn ? "Música ligada (clique para pausar)" : "Música desligada (clique para ligar)";
  }

  function renderHome() {
    updateCounters();
    const story = stories.find((s) => s.id === activeStoryId) || stories[0];

    els.storyTabs.forEach((tab) => {
      const isAct = Number(tab.dataset.story) === story.id;
      tab.classList.toggle("is-active", isAct);
      tab.setAttribute("aria-selected", String(isAct));
    });

    els.storyBanner.style.setProperty("--story-accent", story.accent);
    els.storyBanner.style.setProperty("--story-soft", story.accentSoft);
    els.storyBanner.innerHTML = `
      <div class="story-banner-icon" aria-hidden="true">${story.emoji}</div>
      <div>
        <h2>${story.shortTitle}: ${story.title}</h2>
        <p>${story.subtitle}</p>
      </div>
    `;

    els.scenesGrid.innerHTML = "";
    const frag = document.createDocumentFragment();

    story.scenes.forEach((scene) => {
      const rec = progress[scene.id] || {};
      const doneLevels = Object.keys(rec).length;

      const card = document.createElement("article");
      card.className = "scene-card";
      card.setAttribute("tabindex", "0");
      card.setAttribute("role", "button");
      card.setAttribute("aria-label", `${scene.title}, ${doneLevels} de 6 níveis completos`);

      const starsHtml = levels
        .map((lv) => {
          const isDone = Boolean(rec[lv.id]);
          return `<span class="mini-star ${isDone ? "is-done" : ""}" title="${lv.badge} (${lv.pieces} peças)${isDone ? " — Completo!" : ""}">★</span>`;
        })
        .join("");

      card.innerHTML = `
        <div class="scene-thumb-wrap">
          <img src="${scene.thumb}" alt="${scene.title}" loading="lazy" decoding="async" />
          <span class="scene-chapter-badge" style="background:${story.accent}">${scene.chapter}</span>
          ${doneLevels === levels.length ? '<span class="scene-crown-badge" title="Todos os 6 níveis completos!">👑</span>' : ""}
        </div>
        <div class="scene-body">
          <h3>${scene.title}</h3>
          <p>${scene.caption}</p>
          <div class="scene-footer-row">
            <div class="mini-stars" aria-label="${doneLevels} de 6 níveis concluídos">${starsHtml}</div>
            <span class="play-pill">Montar ▸</span>
          </div>
        </div>
      `;

      const openHandler = () => {
        window.BebaSound.playClick();
        openLevelModal(scene);
      };
      card.addEventListener("click", openHandler);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openHandler();
        }
      });

      frag.appendChild(card);
    });

    els.scenesGrid.appendChild(frag);
  }

  function openLevelModal(scene) {
    selectedScene = scene;
    const story = stories.find((s) => s.id === scene.story);
    const rec = progress[scene.id] || {};

    els.levelModalThumb.src = scene.thumb;
    els.levelModalThumb.alt = scene.title;
    els.levelModalKicker.textContent = `${story.shortTitle} · ${scene.chapter}`;
    els.levelModalTitle.textContent = scene.title;
    els.levelModalCaption.textContent = scene.caption;

    els.levelsGrid.innerHTML = "";
    levels.forEach((lv) => {
      const done = rec[lv.id];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "level-card" + (done ? " is-done" : "");
      btn.style.setProperty("--lv-color", lv.color);

      btn.innerHTML = `
        <div class="lv-top">
          <span class="lv-emoji" aria-hidden="true">${lv.emoji}</span>
          <span class="lv-badge">${lv.badge}</span>
          ${done ? '<span class="lv-check" title="Completo">★</span>' : ""}
        </div>
        <strong class="lv-name">${lv.name}</strong>
        <span class="lv-pieces">${lv.pieces} peças (${lv.grid}×${lv.grid})</span>
        <span class="lv-best">${done ? `Melhor: ${formatTime(done.bestSec)}` : "Toque para jogar"}</span>
      `;

      btn.addEventListener("click", () => {
        window.BebaSound.playClick();
        closeLevelModal();
        startPuzzle(scene, lv);
      });

      els.levelsGrid.appendChild(btn);
    });

    els.levelModal.classList.remove("is-hidden");
  }

  function closeLevelModal() {
    els.levelModal.classList.add("is-hidden");
  }

  function loadImage(src) {
    if (imageCache.has(src)) {
      return Promise.resolve(imageCache.get(src));
    }
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        imageCache.set(src, img);
        resolve(img);
      };
      img.onerror = reject;
      img.src = src;
    });
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function startTimer() {
    stopTimer();
    elapsedSec = 0;
    els.gameTimerStat.textContent = "⏱️ 00:00";
    timerInterval = setInterval(() => {
      elapsedSec++;
      els.gameTimerStat.textContent = `⏱️ ${formatTime(elapsedSec)}`;
    }, 1000);
  }

  async function startPuzzle(scene, level) {
    currentScene = scene;
    currentLevel = level;

    // Inicia/mantém o BGM perpétuo do episódio enquanto a pessoa monta o quebra-cabeça
    const story = stories.find((s) => s.id === scene.story);
    if (story && story.bgm) {
      window.BebaSound.startBgm(story.bgm);
    }

    // Alterna para tela de jogo
    els.viewHome.classList.add("is-hidden");
    els.viewGame.classList.remove("is-hidden");
    els.winModal.classList.add("is-hidden");
    document.body.classList.add("is-playing");

    els.gameSceneTitle.textContent = scene.title;
    els.gameLevelLabel.textContent = `${level.badge} · ${level.pieces} peças`;
    els.gamePiecesStat.textContent = `🧩 0/${level.pieces}`;
    els.gameProgressFill.style.width = "0%";
    els.boardLoading.classList.remove("is-hidden");

    // Cria instância do motor se ainda não existir
    if (!game) {
      game = new window.JigsawGame({
        boardWrap: els.boardWrap,
        boardCanvas: els.boardCanvas,
        fxCanvas: els.fxCanvas,
        trayEl: els.trayEl,
        dragLayer: els.dragLayer,
        onProgress: (placed, total) => {
          els.gamePiecesStat.textContent = `🧩 ${placed}/${total}`;
          const pct = Math.round((placed / total) * 100);
          els.gameProgressFill.style.width = `${pct}%`;
          if (placed > 0 && placed < total) {
            els.trayTip.textContent =
              total - placed === 1
                ? "Falta só 1 pecinha para completar!"
                : `Muito bem! Faltam ${total - placed} peças.`;
          }
        },
        onEdgesChange: (active) => {
          els.btnToggleEdges.classList.toggle("is-active", active);
          if (!active) {
            els.trayTip.textContent = "Todas as bordas prontas! Agora vamos completar o meio ✨";
          }
        },
        onWin: (stats) => {
          stopTimer();
          recordCompletion(currentScene.id, currentLevel.id, elapsedSec);
          showWinModal(stats);
        },
      });
    }

    try {
      const img = await loadImage(scene.image);
      els.boardLoading.classList.add("is-hidden");

      const defaultGhost = level.defaultGhost;
      els.btnToggleGhost.classList.toggle("is-active", defaultGhost);
      els.btnToggleEdges.classList.remove("is-active");
      els.trayTip.textContent = "Arraste a peça para o tabuleiro — ou toque na peça e depois no lugar dela!";

      // Aguarda 1 frame para garantir dimensões finais do boardWrap
      requestAnimationFrame(() => {
        game.load(img, level.grid, { showGhost: defaultGhost });
        startTimer();
      });
    } catch (err) {
      els.boardLoading.innerHTML = `<span>Ops! Não conseguimos carregar esta imagem.</span>`;
      console.error(err);
    }
  }

  function showWinModal(stats) {
    const story = stories.find((s) => s.id === currentScene.story);
    els.winSubtitle.textContent = `${story.shortTitle} · ${currentScene.title}`;
    els.winPreviewImg.src = currentScene.image;
    els.winCaption.textContent = currentScene.caption;
    els.winTime.textContent = formatTime(elapsedSec);
    els.winLevel.textContent = `${currentLevel.badge} (${currentLevel.pieces}p)`;
    els.winMoves.textContent = String(stats.moves);

    const nextLv = levels.find((l) => l.id === currentLevel.id + 1);
    if (nextLv) {
      els.btnNextLevel.classList.remove("is-hidden");
      els.btnNextLevel.textContent = `Próximo: ${nextLv.badge} (${nextLv.pieces} peças) →`;
    } else {
      els.btnNextLevel.classList.add("is-hidden");
    }

    els.winModal.classList.remove("is-hidden");
  }

  function getNextScene(scene) {
    const allScenes = stories.flatMap((s) => s.scenes);
    const idx = allScenes.findIndex((s) => s.id === scene.id);
    return allScenes[(idx + 1) % allScenes.length];
  }

  function goHome() {
    stopTimer();
    window.BebaSound.stopBgm();
    els.winModal.classList.add("is-hidden");
    els.levelModal.classList.add("is-hidden");
    els.viewGame.classList.add("is-hidden");
    els.viewHome.classList.remove("is-hidden");
    document.body.classList.remove("is-playing");
    renderHome();
  }

  // ==================== EVENTOS ====================
  els.btnHomeLogo.addEventListener("click", () => {
    window.BebaSound.playClick();
    goHome();
  });

  els.btnBackToHome.addEventListener("click", () => {
    window.BebaSound.playClick();
    goHome();
  });

  els.btnMusicGlobal.addEventListener("click", () => {
    window.BebaSound.toggleMusic();
    updateSoundButton();
  });

  els.btnSoundGlobal.addEventListener("click", () => {
    window.BebaSound.toggle();
    updateSoundButton();
  });

  els.storyTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const id = Number(tab.dataset.story);
      if (id === activeStoryId) return;
      activeStoryId = id;
      window.BebaSound.playClick();
      renderHome();
    });
  });

  els.btnChangeLevel.addEventListener("click", () => {
    if (!currentScene) return;
    window.BebaSound.playClick();
    openLevelModal(currentScene);
  });

  els.btnToggleGhost.addEventListener("click", () => {
    if (!game) return;
    window.BebaSound.playClick();
    const next = !game.showGhost;
    game.setShowGhost(next);
    els.btnToggleGhost.classList.toggle("is-active", next);
  });

  els.btnToggleEdges.addEventListener("click", () => {
    if (!game) return;
    window.BebaSound.playClick();
    const active = game.setEdgesOnly(!game.edgesOnly);
    els.btnToggleEdges.classList.toggle("is-active", active);
    els.trayTip.textContent = active
      ? "Mostrando só as peças de borda!"
      : "Mostrando todas as peças restantes.";
  });

  els.btnHint.addEventListener("click", () => {
    if (!game) return;
    const ok = game.triggerHint();
    if (ok) {
      els.trayTip.textContent = "Dica! Veja a peça destacada e o brilho no tabuleiro ✨";
    }
  });

  els.btnShuffle.addEventListener("click", () => {
    if (!game) return;
    window.BebaSound.playClick();
    game.shuffleTray(true);
  });

  els.btnCloseLevelModal.addEventListener("click", () => {
    window.BebaSound.playClick();
    closeLevelModal();
  });

  els.levelModal.addEventListener("click", (e) => {
    if (e.target === els.levelModal) closeLevelModal();
  });

  els.btnNextLevel.addEventListener("click", () => {
    window.BebaSound.playClick();
    const nextLv = levels.find((l) => l.id === currentLevel.id + 1);
    if (nextLv && currentScene) startPuzzle(currentScene, nextLv);
  });

  els.btnNextScene.addEventListener("click", () => {
    window.BebaSound.playClick();
    if (!currentScene) return;
    const nextSc = getNextScene(currentScene);
    activeStoryId = nextSc.story;
    startPuzzle(nextSc, currentLevel);
  });

  els.btnReplay.addEventListener("click", () => {
    window.BebaSound.playClick();
    if (currentScene) startPuzzle(currentScene, currentLevel);
  });

  els.btnWinHome.addEventListener("click", () => {
    window.BebaSound.playClick();
    goHome();
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeLevelModal();
    }
  });

  // Inicialização
  updateSoundButton();
  renderHome();
})();
