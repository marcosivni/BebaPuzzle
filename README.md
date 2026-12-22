# 🧩 Turma da Beba — Quebra-Cabeça Web

Jogo leve e responsivo de quebra-cabeça (jigsaw real em HTML5 Canvas) para **celular, tablet e desktop**, inspirado nas cores e ilustrações oficiais da **Turma da Beba (TSP Produções)**.

## O que vem no jogo

- **12 cenas ilustradas exclusivas** no estilo storybook oficial da Turma da Beba:
  - **🥛 História 1 — A Viagem da Fazenda até a Caixinha** (6 cenas)
  - **🛼 História 2 — O Plano do Doutor Lixeira** (6 cenas)
- **6 níveis de complexidade** para cada cena:
  1. **Curioso** — 4 peças (`2×2`)
  2. **Explorador** — 9 peças (`3×3`)
  3. **Aventureiro** — 16 peças (`4×4`)
  4. **Investigador** — 25 peças (`5×5`)
  5. **Cientista** — 36 peças (`6×6`)
  6. **Mestre da Turma** — 49 peças (`7×7`)
- **Touch-first para celular e tablet**: arraste peças com deslocamento acima do dedo ou use o modo **tocar na peça + tocar no tabuleiro**, além de **Imagem Guia**, **Filtro de Bordas**, **Dica**, **Embaralhar**, sons leves em Web Audio e progresso salvo automaticamente no navegador (`localStorage`).
- **100% estático e ultra-leve**: zero build obrigatório, zero dependências pesadas em produção — pronto para **GitHub Pages**.

## Como rodar localmente

```bash
python3 -m http.server 8080
```

Depois abra `http://localhost:8080` no navegador (ou pelo IP local no celular/tablet na mesma rede Wi-Fi).

## Como publicar no GitHub Pages

1. No repositório do GitHub, vá em **Settings → Pages → Build and deployment**.
2. Em **Source**, escolha **Deploy from a branch**, branch **`main`**, pasta **`/ (root)`** e clique em **Save**.
3. O site fica disponível em `https://marcosivni.github.io/BebaPuzzle/`.

## Regenerar ilustrações (opcional)

O script `scripts/generate_puzzles.py` usa as chaves `GEMINI_API_KEY*` do ambiente (ou de `../TurmaDaBeba/.env`) e as referências oficiais em `../TurmaDaBeba/assets/refs/`:

```bash
uv run --with "google-genai>=3.8.0" --with pillow python3 scripts/generate_puzzles.py
```

---

© TSP Produções. Todos os direitos reservados.
