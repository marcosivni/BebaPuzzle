/**
 * Motor de Quebra-Cabeça Jigsaw Real (HTML5 Canvas + Pointer Events Touch-First)
 * Turma da Beba — TSP Produções
 */

window.JigsawGame = class JigsawGame {
  constructor(opts) {
    this.boardWrap = opts.boardWrap;
    this.boardCanvas = opts.boardCanvas;
    this.fxCanvas = opts.fxCanvas;
    this.trayEl = opts.trayEl;
    this.dragLayer = opts.dragLayer;

    this.onProgress = opts.onProgress || (() => {});
    this.onWin = opts.onWin || (() => {});
    this.onMove = opts.onMove || (() => {});
    this.onHintChange = opts.onHintChange || (() => {});
    this.onEdgesChange = opts.onEdgesChange || (() => {});

    this.image = null;
    this.grid = 3;
    this.pieces = [];
    this.placedCount = 0;
    this.moves = 0;
    this.combo = 0;
    this.hintsUsed = 0;
    this.showGhost = true;
    this.edgesOnly = false;
    this.selectedPieceId = null;
    this.hintPieceId = null;
    this.hintTimer = null;
    this.won = false;

    this.boardSize = 360;
    this.cellSize = 120;
    this.tabPad = 36;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.dragState = null;
    this.particles = [];
    this.fxAnimId = null;
    this.snapFlashes = [];

    this._bindGlobalEvents();
  }

  _bindGlobalEvents() {
    this._onPointerMove = (e) => this._handleGlobalPointerMove(e);
    this._onPointerUp = (e) => this._handleGlobalPointerUp(e, false);
    this._onPointerCancel = (e) => this._handleGlobalPointerUp(e, true);
    this._onTouchMove = (e) => {
      if (this.dragState && this.dragState.dragging) {
        e.preventDefault();
      }
    };
    this._onBoardPointerDown = (e) => this._handleBoardTap(e);
    this._onResize = () => {
      if (this.image && !this._destroyed) {
        this._resizeAndRender();
      }
    };

    window.addEventListener("pointermove", this._onPointerMove, { passive: false });
    window.addEventListener("pointerup", this._onPointerUp);
    window.addEventListener("pointercancel", this._onPointerCancel);
    window.addEventListener("touchmove", this._onTouchMove, { passive: false });
    this.boardCanvas.addEventListener("pointerdown", this._onBoardPointerDown);
    window.addEventListener("resize", this._onResize);

    if (typeof ResizeObserver !== "undefined") {
      this._ro = new ResizeObserver(() => {
        if (this.image && !this._destroyed) {
          this._resizeAndRender();
        }
      });
      this._ro.observe(this.boardWrap);
    }
  }

  destroy() {
    this._destroyed = true;
    window.removeEventListener("pointermove", this._onPointerMove);
    window.removeEventListener("pointerup", this._onPointerUp);
    window.removeEventListener("pointercancel", this._onPointerCancel);
    window.removeEventListener("touchmove", this._onTouchMove);
    this.boardCanvas.removeEventListener("pointerdown", this._onBoardPointerDown);
    window.removeEventListener("resize", this._onResize);
    if (this._ro) this._ro.disconnect();
    if (this.fxAnimId) cancelAnimationFrame(this.fxAnimId);
    if (this.hintTimer) clearTimeout(this.hintTimer);
    this._clearDragGhost();
  }

  load(img, grid, options = {}) {
    this.image = img;
    this.grid = grid;
    this.placedCount = 0;
    this.moves = 0;
    this.combo = 0;
    this.hintsUsed = 0;
    this.won = false;
    this.edgesOnly = false;
    this.selectedPieceId = null;
    this.hintPieceId = null;
    this.showGhost = options.showGhost !== undefined ? options.showGhost : grid <= 3;
    this.particles = [];
    this.snapFlashes = [];

    this._generatePieces();
    this._resizeAndRender(true);
    this.onProgress(0, this.pieces.length);
  }

  _generatePieces() {
    const N = this.grid;
    // Gera abas internas aleatórias (-1 ou +1), simétricas entre vizinhos
    const hTabs = Array.from({ length: N - 1 }, () =>
      Array.from({ length: N }, () => (Math.random() < 0.5 ? 1 : -1))
    );
    const vTabs = Array.from({ length: N }, () =>
      Array.from({ length: N - 1 }, () => (Math.random() < 0.5 ? 1 : -1))
    );

    const pieces = [];
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        // Sentido horário em volta da peça:
        // top: (0,0) -> (1,0) | right: (1,0) -> (1,1) | bottom: (1,1) -> (0,1) | left: (0,1) -> (0,0)
        // Normal positiva aponta para FORA da peça (para cima no top, direita no right, baixo no bottom, esquerda no left)
        const top = r === 0 ? 0 : -hTabs[r - 1][c];
        const bottom = r === N - 1 ? 0 : hTabs[r][c];
        const left = c === 0 ? 0 : -vTabs[r][c - 1];
        const right = c === N - 1 ? 0 : vTabs[r][c];
        const isEdge = r === 0 || r === N - 1 || c === 0 || c === N - 1;

        pieces.push({
          id: r * N + c,
          row: r,
          col: c,
          tabs: { top, right, bottom, left },
          isEdge,
          placed: false,
          canvas: null,
          trayOrder: Math.random(),
        });
      }
    }

    // Embaralha ordem na bandeja (evitando ordem trivial)
    this.pieces = pieces;
    this.shuffleTray(false);
  }

  shuffleTray(render = true) {
    const unplaced = this.pieces
      .filter((p) => !p.placed)
      .sort((a, b) => a.trayOrder - b.trayOrder);

    if (unplaced.length <= 1) {
      if (render) this._renderTray();
      return;
    }

    const prevIds = unplaced.map((p) => p.id).join(",");
    const sortedIds = [...unplaced]
      .sort((a, b) => a.id - b.id)
      .map((p) => p.id)
      .join(",");

    // Fisher-Yates real no array de peças — garantindo que não repita a ordem anterior nem a ordem sequencial
    for (let tries = 0; tries < 8; tries++) {
      for (let i = unplaced.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = unplaced[i];
        unplaced[i] = unplaced[j];
        unplaced[j] = tmp;
      }
      const nextIds = unplaced.map((p) => p.id).join(",");
      if (nextIds !== prevIds && nextIds !== sortedIds) break;
    }

    // Fallback determinístico caso ainda coincida (ex.: 2 peças restantes)
    if (unplaced.map((p) => p.id).join(",") === prevIds) {
      const first = unplaced.shift();
      unplaced.push(first);
    }

    unplaced.forEach((p, idx) => {
      p.trayOrder = idx;
    });

    if (render) {
      this._renderTray();
      this.trayEl.scrollLeft = 0;
      this.trayEl.scrollTop = 0;
    }
  }

  setShowGhost(flag) {
    this.showGhost = !!flag;
    this._renderBoard();
  }

  setEdgesOnly(flag) {
    const hasEdgesLeft = this.pieces.some((p) => !p.placed && p.isEdge);
    this.edgesOnly = !!flag && hasEdgesLeft;
    this._renderTray();
    return this.edgesOnly;
  }

  triggerHint() {
    if (this.won) return false;
    let target = null;
    if (this.selectedPieceId !== null) {
      target = this.pieces.find((p) => p.id === this.selectedPieceId && !p.placed);
    }
    if (!target) {
      const pool = this.pieces.filter((p) => !p.placed && (!this.edgesOnly || p.isEdge));
      const list = pool.length ? pool : this.pieces.filter((p) => !p.placed);
      if (!list.length) return false;
      // Prioriza peças de borda primeiro para ajudar quem está travado
      const edges = list.filter((p) => p.isEdge);
      const source = edges.length ? edges : list;
      target = source[Math.floor(Math.random() * source.length)];
    }

    this.hintsUsed++;
    this.selectedPieceId = target.id;
    this.hintPieceId = target.id;
    this._renderTray();

    // Rola a bandeja para mostrar a peça destacada
    const card = this.trayEl.querySelector(`[data-piece-id="${target.id}"]`);
    if (card && card.scrollIntoView) {
      card.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }

    this._startFxLoop();
    if (this.hintTimer) clearTimeout(this.hintTimer);
    this.hintTimer = setTimeout(() => {
      this.hintPieceId = null;
    }, 3200);

    if (window.BebaSound) window.BebaSound.playHint();
    this.onHintChange(target);
    return true;
  }

  _resizeAndRender(rebuildTray = false) {
    const rect = this.boardWrap.getBoundingClientRect();
    const side = Math.max(160, Math.floor(Math.min(rect.width, rect.height) - 6));
    if (side === this.boardSize && !rebuildTray && this.pieces[0]?.canvas) {
      return;
    }

    this.boardSize = side;
    this.cellSize = side / this.grid;
    this.tabPad = Math.ceil(this.cellSize * 0.30);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Configura os 2 canvases do tabuleiro
    for (const cv of [this.boardCanvas, this.fxCanvas]) {
      cv.width = Math.round(side * this.dpr);
      cv.height = Math.round(side * this.dpr);
      cv.style.width = `${side}px`;
      cv.style.height = `${side}px`;
    }

    this._buildPieceCanvases();
    this._renderBoard();
    this._renderTray();
  }

  /**
   * Desenha uma aresta jigsaw matematicamente simétrica entre (x1,y1) e (x2,y2).
   * tab = 0 (reta), +1 (aba para o lado externo/esquerda do vetor se sentido horário), -1 (reentrância).
   */
  _traceJigsawEdge(ctx, x1, y1, x2, y2, tab) {
    if (tab === 0) {
      ctx.lineTo(x2, y2);
      return;
    }
    const dx = x2 - x1;
    const dy = y2 - y1;
    // Em coordenadas de tela (y cresce para baixo), no sentido horário:
    // top (dx>0, dy=0) -> normal para FORA (cima) é (dy, -dx) = (0, -dx)
    // right (dx=0, dy>0) -> normal para FORA (direita) é (dy, -dx) = (dy, 0)
    // bottom (dx<0, dy=0) -> normal para FORA (baixo) é (dy, -dx) = (0, -dx) = (0, +|dx|)
    // left (dx=0, dy<0) -> normal para FORA (esquerda) é (dy, -dx) = (dy, 0) = (-|dy|, 0)
    const nx = dy * tab;
    const ny = -dx * tab;

    const pt = (t, n) => [x1 + dx * t + nx * n, y1 + dy * t + ny * n];

    const [c1x, c1y] = pt(0.20, 0.0);
    const [c2x, c2y] = pt(0.36, -0.045);
    const [p1x, p1y] = pt(0.37, 0.045);

    const [c3x, c3y] = pt(0.38, 0.14);
    const [c4x, c4y] = pt(0.29, 0.235);
    const [p2x, p2y] = pt(0.50, 0.235);

    const [c5x, c5y] = pt(0.71, 0.235);
    const [c6x, c6y] = pt(0.62, 0.14);
    const [p3x, p3y] = pt(0.63, 0.045);

    const [c7x, c7y] = pt(0.64, -0.045);
    const [c8x, c8y] = pt(0.80, 0.0);

    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, p1x, p1y);
    ctx.bezierCurveTo(c3x, c3y, c4x, c4y, p2x, p2y);
    ctx.bezierCurveTo(c5x, c5y, c6x, c6y, p3x, p3y);
    ctx.bezierCurveTo(c7x, c7y, c8x, c8y, x2, y2);
  }

  _tracePiecePath(ctx, ox, oy, size, tabs) {
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    this._traceJigsawEdge(ctx, ox, oy, ox + size, oy, tabs.top);
    this._traceJigsawEdge(ctx, ox + size, oy, ox + size, oy + size, tabs.right);
    this._traceJigsawEdge(ctx, ox + size, oy + size, ox, oy + size, tabs.bottom);
    this._traceJigsawEdge(ctx, ox, oy + size, ox, oy, tabs.left);
    ctx.closePath();
  }

  _buildPieceCanvases() {
    const cs = this.cellSize;
    const pad = this.tabPad;
    const dim = cs + pad * 2;
    const dpr = this.dpr;
    const imgW = this.image.naturalWidth || this.image.width;
    const imgH = this.image.naturalHeight || this.image.height;

    for (const p of this.pieces) {
      const cv = document.createElement("canvas");
      cv.width = Math.ceil(dim * dpr);
      cv.height = Math.ceil(dim * dpr);
      const ctx = cv.getContext("2d");
      ctx.scale(dpr, dpr);

      // Recorta com a silhueta exata do quebra-cabeça
      ctx.save();
      this._tracePiecePath(ctx, pad, pad, cs, p.tabs);
      ctx.clip();

      // Desenha a imagem posicionada exatamente para esta célula
      const drawX = pad - p.col * cs;
      const drawY = pad - p.row * cs;
      ctx.drawImage(this.image, 0, 0, imgW, imgH, drawX, drawY, this.boardSize, this.boardSize);

      // Brilho sutil interno (efeito peça física de papelão/madeira)
      ctx.strokeStyle = "rgba(255, 255, 255, 0.42)";
      ctx.lineWidth = Math.max(1.5, cs * 0.025);
      this._tracePiecePath(ctx, pad + 0.8, pad + 0.8, cs, p.tabs);
      ctx.stroke();
      ctx.restore();

      // Contorno nítido #231F20 da Turma da Beba
      ctx.save();
      this._tracePiecePath(ctx, pad, pad, cs, p.tabs);
      ctx.strokeStyle = "rgba(35, 31, 32, 0.55)";
      ctx.lineWidth = Math.max(1.15, cs * 0.015);
      ctx.lineJoin = "round";
      ctx.stroke();
      ctx.restore();

      p.canvas = cv;
      p.logicalDim = dim;
    }
  }

  _renderBoard() {
    const ctx = this.boardCanvas.getContext("2d");
    const size = this.boardSize;
    const cs = this.cellSize;
    const pad = this.tabPad;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    // Fundo creme claro aconchegante
    ctx.fillStyle = "#FDF7EE";
    ctx.fillRect(0, 0, size, size);

    // Se venceu, mostra a imagem 100% íntegra e brilhante sem linhas de corte!
    if (this.won) {
      ctx.drawImage(this.image, 0, 0, size, size);
      ctx.restore();
      return;
    }

    // Imagem guia translúcida (modo Espiar)
    if (this.showGhost) {
      ctx.save();
      ctx.globalAlpha = 0.24;
      ctx.drawImage(this.image, 0, 0, size, size);
      ctx.restore();
    }

    // Silhuetas sutis das casas vazias
    ctx.save();
    ctx.strokeStyle = this.showGhost ? "rgba(32, 91, 145, 0.22)" : "rgba(32, 91, 145, 0.16)";
    ctx.lineWidth = 1;
    for (const p of this.pieces) {
      if (p.placed) continue;
      this._tracePiecePath(ctx, p.col * cs, p.row * cs, cs, p.tabs);
      ctx.stroke();
    }
    ctx.restore();

    // Desenha todas as peças já encaixadas
    for (const p of this.pieces) {
      if (!p.placed || !p.canvas) continue;
      const x = p.col * cs - pad;
      const y = p.row * cs - pad;
      ctx.drawImage(p.canvas, 0, 0, p.canvas.width, p.canvas.height, x, y, p.logicalDim, p.logicalDim);
    }

    ctx.restore();
  }

  _renderTray() {
    const tray = this.trayEl;
    tray.innerHTML = "";

    const remaining = this.pieces
      .filter((p) => !p.placed && (!this.edgesOnly || p.isEdge))
      .sort((a, b) => a.trayOrder - b.trayOrder);

    if (remaining.length === 0) {
      if (this.edgesOnly && this.placedCount < this.pieces.length) {
        // Todas as bordas foram encaixadas! Volta a exibir o miolo
        this.edgesOnly = false;
        this.onEdgesChange(false);
        this._renderTray();
        return;
      }
      const doneMsg = document.createElement("div");
      doneMsg.className = "tray-empty";
      doneMsg.textContent = "Todas as peças no lugar! 🎉";
      tray.appendChild(doneMsg);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const p of remaining) {
      const btn = document.createElement("div");
      btn.className = "tray-piece";
      if (p.id === this.selectedPieceId) btn.classList.add("is-selected");
      if (p.isEdge) btn.classList.add("is-edge");
      btn.dataset.pieceId = String(p.id);
      btn.setAttribute("role", "button");
      btn.setAttribute("aria-label", `Peça ${p.row + 1}-${p.col + 1}`);

      const thumb = document.createElement("canvas");
      thumb.width = p.canvas.width;
      thumb.height = p.canvas.height;
      const tctx = thumb.getContext("2d");
      tctx.drawImage(p.canvas, 0, 0);

      btn.appendChild(thumb);
      btn.addEventListener("pointerdown", (e) => this._handleTrayPointerDown(e, p, btn));
      frag.appendChild(btn);
    }
    tray.appendChild(frag);
  }

  _handleTrayPointerDown(e, piece, cardEl) {
    if (this.won || piece.placed) return;
    // Ignora botão direito no mouse
    if (e.pointerType === "mouse" && e.button !== 0) return;

    const isTouch = e.pointerType === "touch";
    const canScrollX = this.trayEl.scrollWidth > this.trayEl.clientWidth + 6;
    const canScrollY = this.trayEl.scrollHeight > this.trayEl.clientHeight + 6;

    this.dragState = {
      piece,
      cardEl,
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      dragging: false,
      cancelledForScroll: false,
      isTouch,
      canScrollX,
      canScrollY,
      holdTimer: null,
      ghostEl: null,
    };

    if (!isTouch) {
      // No mouse, arraste imediato
      e.preventDefault();
    } else {
      // No touch, se segurar 85ms parado, já pega a peça mesmo sem puxar para o tabuleiro
      this.dragState.holdTimer = setTimeout(() => {
        if (this.dragState && !this.dragState.dragging && !this.dragState.cancelledForScroll) {
          this._startActualDrag(this.dragState.lastX, this.dragState.lastY);
        }
      }, 85);
    }
  }

  _startActualDrag(clientX, clientY) {
    const ds = this.dragState;
    if (!ds || ds.dragging) return;
    ds.dragging = true;
    if (ds.holdTimer) {
      clearTimeout(ds.holdTimer);
      ds.holdTimer = null;
    }

    this.selectedPieceId = ds.piece.id;
    ds.cardEl.classList.add("is-dragging-source");
    document.body.classList.add("is-dragging-piece");
    try {
      ds.cardEl.setPointerCapture(ds.pointerId);
    } catch (_) {}

    // Cria o fantasma no tamanho exato do tabuleiro
    const ghost = document.createElement("canvas");
    ghost.className = "drag-ghost";
    ghost.width = ds.piece.canvas.width;
    ghost.height = ds.piece.canvas.height;
    ghost.style.width = `${ds.piece.logicalDim}px`;
    ghost.style.height = `${ds.piece.logicalDim}px`;
    const gctx = ghost.getContext("2d");
    gctx.drawImage(ds.piece.canvas, 0, 0);

    this.dragLayer.innerHTML = "";
    this.dragLayer.appendChild(ghost);
    ds.ghostEl = ghost;

    this._positionGhost(clientX, clientY);
    if (window.BebaSound) window.BebaSound.playPickup();
  }

  _getDragVisualCenter(clientX, clientY, isTouch) {
    // No celular/tablet, sobe levemente a peça para o dedo não escondê-la!
    const offsetY = isTouch ? -Math.min(54, Math.max(30, this.cellSize * 0.45)) : 0;
    return { x: clientX, y: clientY + offsetY };
  }

  _positionGhost(clientX, clientY) {
    const ds = this.dragState;
    if (!ds || !ds.ghostEl) return;
    const center = this._getDragVisualCenter(clientX, clientY, ds.isTouch);
    const half = ds.piece.logicalDim / 2;
    ds.ghostEl.style.transform = `translate3d(${center.x - half}px, ${center.y - half}px, 0) scale(1.04)`;
  }

  _handleGlobalPointerMove(e) {
    const ds = this.dragState;
    if (!ds || e.pointerId !== ds.pointerId || ds.cancelledForScroll) return;

    ds.lastX = e.clientX;
    ds.lastY = e.clientY;
    const dx = e.clientX - ds.startX;
    const dy = e.clientY - ds.startY;
    const dist = Math.hypot(dx, dy);

    if (!ds.dragging) {
      if (!ds.isTouch && dist > 4) {
        this._startActualDrag(e.clientX, e.clientY);
      } else if (ds.isTouch && dist > 5) {
        // Decide inteligentemente entre rolar a bandeja vs arrastar a peça
        if (!ds.canScrollX && !ds.canScrollY) {
          // Bandeja não precisa rolar (ex.: Nível 1 com 4 peças) -> arrasta imediatamente!
          this._startActualDrag(e.clientX, e.clientY);
        } else if (ds.canScrollX) {
          // Bandeja horizontal (celular portrait): puxar para cima = pegar peça; lateral = rolar
          if (dy < -5 || Math.abs(dy) > Math.abs(dx) * 0.7) {
            this._startActualDrag(e.clientX, e.clientY);
          } else {
            ds.cancelledForScroll = true;
            if (ds.holdTimer) clearTimeout(ds.holdTimer);
            return;
          }
        } else {
          // Bandeja vertical (tablet/desktop): puxar para a esquerda = pegar peça; vertical = rolar
          if (dx < -5 || Math.abs(dx) > Math.abs(dy) * 0.7) {
            this._startActualDrag(e.clientX, e.clientY);
          } else {
            ds.cancelledForScroll = true;
            if (ds.holdTimer) clearTimeout(ds.holdTimer);
            return;
          }
        }
      }
    }

    if (ds.dragging) {
      e.preventDefault();
      this._positionGhost(e.clientX, e.clientY);
    }
  }

  _handleGlobalPointerUp(e, isCancel = false) {
    const ds = this.dragState;
    if (!ds || e.pointerId !== ds.pointerId) return;
    if (ds.holdTimer) clearTimeout(ds.holdTimer);

    const wasDragging = ds.dragging;
    const wasCancelled = ds.cancelledForScroll;
    const piece = ds.piece;
    const isTouch = ds.isTouch;
    const dropX = isCancel ? ds.lastX : e.clientX;
    const dropY = isCancel ? ds.lastY : e.clientY;

    ds.cardEl.classList.remove("is-dragging-source");
    document.body.classList.remove("is-dragging-piece");
    try {
      ds.cardEl.releasePointerCapture(ds.pointerId);
    } catch (_) {}
    this._clearDragGhost();
    this.dragState = null;

    if (wasCancelled) return;

    if (!wasDragging) {
      if (isCancel) return;
      // Toque curto = seleciona / alterna seleção para modo Tap-to-Place!
      if (this.selectedPieceId === piece.id) {
        this.selectedPieceId = null;
      } else {
        this.selectedPieceId = piece.id;
        if (window.BebaSound) window.BebaSound.playClick();
      }
      this._renderTray();
      return;
    }

    // Verifica se soltou perto da casa correta no tabuleiro
    const center = this._getDragVisualCenter(dropX, dropY, isTouch);
    this._tryPlacePieceAtViewportPoint(piece, center.x, center.y, true);
  }

  _handleBoardTap(e) {
    if (this.won || this.selectedPieceId === null) return;
    const piece = this.pieces.find((p) => p.id === this.selectedPieceId && !p.placed);
    if (!piece) return;

    this._tryPlacePieceAtViewportPoint(piece, e.clientX, e.clientY, false);
  }

  _tryPlacePieceAtViewportPoint(piece, vx, vy, isDragDrop) {
    const rect = this.boardCanvas.getBoundingClientRect();
    const bx = vx - rect.left;
    const by = vy - rect.top;

    // Fora do tabuleiro (com pequena margem) -> apenas devolve à bandeja sem penalidade
    const margin = this.cellSize * 0.45;
    if (bx < -margin || by < -margin || bx > rect.width + margin || by > rect.height + margin) {
      this._renderTray();
      return;
    }

    this.moves++;
    this.onMove(this.moves);

    const targetCx = (piece.col + 0.5) * this.cellSize;
    const targetCy = (piece.row + 0.5) * this.cellSize;
    const dist = Math.hypot(bx - targetCx, by - targetCy);

    // Tolerância magnética amigável para dedos pequenos
    const snapRadius = Math.max(30, this.cellSize * (isDragDrop ? 0.48 : 0.56));

    if (dist <= snapRadius) {
      this._snapPiece(piece);
    } else {
      this.combo = 0;
      if (window.BebaSound) window.BebaSound.playOops();
      this._pulseBoardError(bx, by);
      this._renderTray();
    }
  }

  _snapPiece(piece) {
    piece.placed = true;
    this.placedCount++;
    this.combo++;
    if (this.selectedPieceId === piece.id) this.selectedPieceId = null;
    if (this.hintPieceId === piece.id) this.hintPieceId = null;

    const cx = (piece.col + 0.5) * this.cellSize;
    const cy = (piece.row + 0.5) * this.cellSize;
    this._spawnSnapCelebration(cx, cy, piece);

    this._renderBoard();
    this._renderTray();
    this.onProgress(this.placedCount, this.pieces.length);

    if (this.placedCount >= this.pieces.length) {
      this.won = true;
      this._renderBoard();
      this._spawnVictoryConfetti();
      if (window.BebaSound) window.BebaSound.playWin();
      setTimeout(() => {
        this.onWin({
          moves: this.moves,
          hintsUsed: this.hintsUsed,
          pieces: this.pieces.length,
        });
      }, 450);
    } else {
      if (window.BebaSound) window.BebaSound.playSnap(this.combo);
    }
  }

  _clearDragGhost() {
    if (this.dragLayer) this.dragLayer.innerHTML = "";
  }

  _pulseBoardError(bx, by) {
    this.snapFlashes.push({
      type: "oops",
      x: bx,
      y: by,
      start: performance.now(),
      duration: 320,
    });
    this._startFxLoop();
  }

  _spawnSnapCelebration(cx, cy, piece) {
    this.snapFlashes.push({
      type: "snap",
      piece,
      start: performance.now(),
      duration: 420,
    });

    const colors = ["#FFE066", "#6CC4F0", "#FF9BB3", "#5CBDB9", "#F49328"];
    for (let i = 0; i < 12; i++) {
      const ang = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.4;
      const spd = 1.4 + Math.random() * 2.8;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.8,
        size: 4 + Math.random() * 4.5,
        color: colors[i % colors.length],
        life: 1,
        decay: 0.028 + Math.random() * 0.015,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.25,
        shape: i % 2 === 0 ? "star" : "dot",
      });
    }
    this._startFxLoop();
  }

  _spawnVictoryConfetti() {
    const colors = ["#FFE066", "#6CC4F0", "#FF9BB3", "#5CBDB9", "#F49328", "#A29BFE", "#F05C6E"];
    for (let i = 0; i < 65; i++) {
      this.particles.push({
        x: Math.random() * this.boardSize,
        y: -10 - Math.random() * 90,
        vx: (Math.random() - 0.5) * 2.8,
        vy: 1.8 + Math.random() * 3.4,
        size: 5 + Math.random() * 6,
        color: colors[i % colors.length],
        life: 1,
        decay: 0.008 + Math.random() * 0.006,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.2,
        shape: i % 3 === 0 ? "star" : "rect",
      });
    }
    this._startFxLoop();
  }

  _startFxLoop() {
    if (this.fxAnimId) return;
    const tick = (now) => {
      this._renderFx(now);
      const active =
        this.particles.length > 0 ||
        this.snapFlashes.length > 0 ||
        this.hintPieceId !== null;
      if (active && !this._destroyed) {
        this.fxAnimId = requestAnimationFrame(tick);
      } else {
        this.fxAnimId = null;
        const ctx = this.fxCanvas.getContext("2d");
        ctx.clearRect(0, 0, this.fxCanvas.width, this.fxCanvas.height);
      }
    };
    this.fxAnimId = requestAnimationFrame(tick);
  }

  _renderFx(now) {
    const ctx = this.fxCanvas.getContext("2d");
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.boardSize, this.boardSize);

    // 1. Dica pulsante no slot exato
    if (this.hintPieceId !== null) {
      const hp = this.pieces.find((p) => p.id === this.hintPieceId && !p.placed);
      if (hp) {
        const pulse = 0.5 + 0.5 * Math.sin(now / 140);
        ctx.save();
        this._tracePiecePath(ctx, hp.col * this.cellSize, hp.row * this.cellSize, this.cellSize, hp.tabs);
        ctx.fillStyle = `rgba(255, 224, 102, ${0.22 + pulse * 0.25})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(240, 92, 110, ${0.7 + pulse * 0.3})`;
        ctx.lineWidth = 3.2;
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2. Flashes de encaixe / erro
    this.snapFlashes = this.snapFlashes.filter((f) => now - f.start < f.duration);
    for (const f of this.snapFlashes) {
      const t = (now - f.start) / f.duration;
      if (f.type === "snap") {
        const p = f.piece;
        ctx.save();
        this._tracePiecePath(ctx, p.col * this.cellSize, p.row * this.cellSize, this.cellSize, p.tabs);
        ctx.fillStyle = `rgba(255, 224, 102, ${(1 - t) * 0.48})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 224, 102, ${1 - t})`;
        ctx.lineWidth = 4 * (1 - t) + 1;
        ctx.stroke();
        ctx.restore();
      } else if (f.type === "oops") {
        ctx.save();
        ctx.beginPath();
        ctx.arc(f.x, f.y, 14 + t * 18, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(240, 92, 110, ${(1 - t) * 0.7})`;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }
    }

    // 3. Partículas e confetes
    const nextParticles = [];
    for (const pt of this.particles) {
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vy += 0.06;
      pt.rot += pt.vrot;
      pt.life -= pt.decay;
      if (pt.life <= 0) continue;
      nextParticles.push(pt);

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.life));
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.fillStyle = pt.color;

      if (pt.shape === "star") {
        this._drawMiniStar(ctx, 0, 0, 5, pt.size, pt.size * 0.45);
        ctx.fill();
      } else if (pt.shape === "rect") {
        ctx.fillRect(-pt.size * 0.6, -pt.size * 0.35, pt.size * 1.2, pt.size * 0.7);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, pt.size * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    this.particles = nextParticles;

    ctx.restore();
  }

  _drawMiniStar(ctx, cx, cy, spikes, outerR, innerR) {
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
  }
};
