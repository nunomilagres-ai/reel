# Regras de design — byNuno

Este ficheiro é a fonte da verdade do design system partilhado por todas as apps byNuno
(Agenda, LEGO, Notes, Cashly, PIM, Hub, Condo, Reel). Qualquer IA a trabalhar em qualquer uma
destas apps deve seguir estas regras. Este ficheiro deve ser copiado (e adaptado apenas
no que for específico da app) para o `CLAUDE.md` de cada repositório.

## Tema: escuro por omissão, claro disponível

Segue o tema do sistema operativo/browser do utilizador — **não** há alternador manual.
Implementado com `prefers-color-scheme`: os tokens em `:root` são os valores **escuros**
(o omisso, quando o SO não indica preferência ou prefere escuro); um bloco
`@media (prefers-color-scheme: light)` sobrepõe os valores claros.

```css
:root {
  --bg: #0B0C0E;
  --surface: #17181C;
  --surface-2: #1D1F24;
  --border: #2A2C32;
  --text: #F1F1EF;
  --text-2: #A6A8AE;
  --text-3: #6C6E76;
  --accent: #7098EE;
  --accent-solid: #2E5FCB;   /* fixo nos dois temas — usar em botões de fundo cheio com texto branco */
  --accent-soft: #1C2740;
  --accent-ink: #C6D6FA;
  --danger: #F87171;
  --danger-soft: rgba(248, 113, 113, 0.14);
  --overlay: rgba(0, 0, 0, 0.5);
  --shadow: rgba(0, 0, 0, 0.3);
}

@media (prefers-color-scheme: light) {
  :root {
    --bg: #F5F7FB;
    --surface: #FFFFFF;
    --surface-2: #EEF1F8;
    --border: #E2E6EF;
    --text: #131A2A;
    --text-2: #4B5567;
    --text-3: #8A93A6;
    --accent: #2E5FCB;
    --accent-solid: #2E5FCB;
    --accent-soft: #EAF0FC;
    --accent-ink: #1D3D87;
    --danger: #DC2626;
    --danger-soft: rgba(220, 38, 38, 0.08);
    --overlay: rgba(19, 26, 42, 0.35);
    --shadow: rgba(19, 26, 42, 0.08);
  }
}
```

**Regra de uso**: nunca usar cores fixas (`#FFFFFF`, `#131A2A`, etc.) diretamente em
componentes — usar sempre `var(--token)`. É o que garante que a app muda de tema sem
tocar em cada componente.

**Impressão/PDF**: forçar sempre o tema claro ao imprimir, independentemente do tema do
ecrã — fundo escuro desperdiça tinteiro e fica ilegível em papel. Juntar `print` à
media query do tema claro:
```css
@media (prefers-color-scheme: light), print {
  :root { /* tokens claros */ }
}
```

`--accent-solid` existe porque `--accent` no tema escuro é mais claro (para contraste
sobre fundo escuro) e não garante contraste suficiente com texto branco por cima; usar
`--accent-solid` sempre que o botão tiver fundo cheio de cor e texto branco.

## Tipografia

**Inter** em todo o lado (já usada no LEGO, Notes e Agenda) — via Google Fonts:
```html
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
```
```css
body { font-family: 'Inter', system-ui, sans-serif; }
```

## Paleta

Minimal, estilo Apple: poucos tons, contraste subtil para indicar estado/ação. Sem
paletas "arco-íris" (várias cores vivas lado a lado sem hierarquia). Cores de destaque
(localizações, categorias, etc. escolhidas pelo utilizador) são a exceção — essas são
dados, não tema.

## Padrões de interface

- **Grelhas e cartões consistentes**: `rounded-lg`/`rounded-xl`, bordas subtis
  (`var(--border)`), sem sombras pesadas.
- **Notificações em lista vertical** (padrão de telemóvel), não em grelha.
- **Modais**: fundo `var(--overlay)` a cobrir o ecrã, painel `var(--surface)` com
  `var(--border)`, animação `fade-in` de 0.18s.
- **meta theme-color**: definir os dois, escuro por omissão e claro via media query:
  ```html
  <meta name="theme-color" content="#0B0C0E" />
  <meta name="theme-color" content="#F5F7FB" media="(prefers-color-scheme: light)" />
  ```

## Estado de adoção

| App | Estado |
|---|---|
| Agenda | ✅ Aplicado (30 ago) — implementação de referência |
| LEGO | ✅ Aplicado (31 ago) — tokens migrados, tema claro e escuro a funcionar. Acento mantido âmbar (identidade da app), agora com valor próprio por tema |
| Notes | ⏳ Por fazer |
| Cashly | ⏳ Por fazer — atualmente com paleta "arco-íris", a substituir |
| PIM | ⏳ Por fazer |
| Hub (bynuno.com) | ⏳ Por fazer |
| Reel | ✅ Nasceu com o sistema aplicado (1 dez) — acento azul por omissão |

## Específico do Reel

- O que é: coleções de vídeos (para já, do X) que se reproduzem seguidos, sem
  cliques entre vídeos — como uma playlist do Spotify, mas de vídeo.
- Stack: React 19 + Vite + Tailwind + Cloudflare Pages Functions + D1. Autenticação
  delegada no byNuno Hub (como no LEGO). Não há R2: **a app não guarda vídeos**.
- **Princípio inegociável — não descarregar nem guardar vídeos.** A base de dados
  guarda o link do post e os metadados para listar (autor, texto, miniatura,
  duração). O endereço do ficheiro de vídeo é pedido ao X no momento de ver
  (`/api/videos/:id/stream`), vai para o `<video>` do browser, que reproduz em
  streaming a partir dos servidores do X, e fica só em memória. Nunca gravar
  esses endereços na base, nunca fazer proxy dos bytes do vídeo, nunca oferecer
  download.
- Leitura do X: `functions/_lib/x.js` usa o serviço público de incorporação
  (`cdn.syndication.twimg.com/tweet-result`), que **não é oficial**. Se o X o
  mudar, é só esse ficheiro que muda. Os testes (`npm test`) cobrem o formato.
- **Validador**: um link só entra numa coleção se `inspectPost` encontrar um vídeo
  reproduzível. Falhas passageiras (`transient: true`, ex.: X em baixo) nunca
  marcam um vídeo como estragado.
- **Leitor** (`src/pages/Player.jsx`): dois `<video>` que alternam — um mostra, o
  outro pré-carrega o seguinte. O ecrã inteiro é pedido ao palco e não ao vídeo,
  senão sairia de ecrã inteiro a cada troca.
- **Exceção à regra dos temas**: o palco do leitor é preto nos dois temas (tokens
  `--stage*`, não redefinidos no claro) — é uma sala de cinema.
- `--accent-solid` + `--on-accent` (branco) para botões cheios; `--text-3`
  (`text-faint`) só em `placeholder:` e ícones decorativos, nunca em texto para ler.
- Próximas fontes previstas: YouTube (IFrame Player API, evento `ENDED`; validar
  `status.embeddable`) e coleções mistas — cada fonte é um adaptador no leitor.

### Publicações que exigem login no X (extensão)

- O serviço público de incorporação só mostra o que um visitante anónimo vê. Posts
  com conteúdo sensível, contas protegidas ou restrições devolvem um "tombstone":
  o validador marca-os `login_required` e eles **entram na coleção com estado
  `login`** (sem metadados — só o link e, se vier no link, a conta).
- Esses posts tocam **numa janela do X, através da extensão** `extension/`
  (Chrome/Edge, computador): o leitor pede `play(url)` à extensão, que abre/navega
  a janela, deteta o evento `ended` do vídeo e avisa o Reel, que avança. Ponte:
  `src/lib/extension.js` ↔ `content-reel.js` ↔ `background.js` ↔ `content-x.js`.
- A janela do X abre maximizada; `content-x.js` põe o `<video>` a `position: fixed`
  sobre o ecrã todo (e retira `transform`/`filter` aos elementos à volta, que prendiam
  o "fixo") e mostra o **comando flutuante** (shadow DOM) com anterior/pausa/seguinte/
  som/voltar ao Reel. Os comandos viajam `content-x → background → content-reel →
  Player` (`type: 'command'`). Quando o Reel volta a um vídeo normal, `stop` traz o
  separador do Reel para a frente; no fim da coleção fecha a janela do X.
- A sessão do X fica no browser do utilizador. **A extensão e o servidor nunca
  veem credenciais, cookies nem conteúdo da conta**; o fundo só abre URLs de
  publicações do X (`POST_URL` em `background.js`). Manter assim.
- Quando mudar algo em `extension/`, correr `scripts/pack-extension.sh` para
  atualizar `public/reel-extension.zip` (o `npm test` falha se esquecer). Se subir
  a `version` do manifest, os utilizadores têm de voltar a carregar a pasta.
- Sem extensão instalada o leitor mostra como instalar e deixa saltar; nunca bloqueia.
