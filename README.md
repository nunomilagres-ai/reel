# Reel

Coleções de vídeos do X que se reproduzem seguidos, em ecrã inteiro e sem cliques
entre vídeos. Como uma playlist, mas de vídeo. Parte da família byNuno.

**Nada é descarregado.** A app guarda os links dos posts; na hora de ver, pede ao X
o endereço do vídeo e o browser reproduz a partir dos servidores do X, como na
página do próprio X.

## Pôr no ar (Cloudflare Pages)

1. Criar a base de dados: `npx wrangler d1 create reel-db` e colar o `database_id`
   em `wrangler.toml`. As tabelas criam-se sozinhas no primeiro pedido.
2. No Cloudflare Pages, criar o projeto `reel` ligado a este repositório
   (build: `npm run build`, saída: `dist`) e associar o domínio `reel.bynuno.com`.
3. No byNuno Hub, confirmar que `https://reel.bynuno.com` é aceite como destino
   (`next`) do login com Google, tal como o LEGO.

## Vídeos que exigem login no X

Posts de conteúdo sensível ou de contas protegidas não se veem sem sessão iniciada.
Entram na coleção com 🔒 e tocam numa janela do X, através da extensão em
`extension/` (Chrome ou Edge, no computador). O Reel descarrega-a em
`/reel-extension.zip`; as instruções de instalação estão em `extension/README.md`.
Depois de mudar a extensão: `./scripts/pack-extension.sh`.

## Desenvolver

```bash
npm install
npm test          # leitor de posts do X + percurso completo da API (SQLite local)
npm run build
```

## Atalhos no leitor

Espaço — pausa · N / Shift+→ — seguinte · P / Shift+← — anterior ·
← / → — recuar/avançar 5 s · F — ecrã inteiro · M — som
