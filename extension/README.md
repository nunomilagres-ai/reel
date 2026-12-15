# Reel para o X (extensão)

Deixa o Reel tocar, uma a seguir à outra, as publicações do X que exigem sessão
iniciada (conteúdo sensível, contas protegidas, restrições de idade ou região).
Só no Chrome ou no Edge, no computador.

## Instalar

1. Descomprime este ficheiro numa pasta que vás manter (ex.: `Documentos/reel-extensao`).
2. Abre `chrome://extensions` (ou `edge://extensions`).
3. Liga o **Modo de programador**.
4. Carrega em **Carregar sem compactação** e escolhe a pasta.
5. Recarrega o Reel (F5).

Não apagues a pasta: o browser lê a extensão a partir dela.

## Como funciona

- No Reel, quando chega a uma publicação marcada com 🔒, o Reel pede à extensão
  para a abrir numa janela do X.
- Na primeira vez, inicia sessão no X nessa janela. A sessão fica no teu browser.
- A janela abre **maximizada**, com o vídeo a ocupar toda a área.
- Um **comando flutuante do Reel** aparece por baixo do vídeo (some após 3 s sem mexer
  no rato): anterior, pausa, seguinte, som e "voltar ao Reel". Atalhos: `P`, espaço,
  `N`, `M`.
- A extensão vê quando o vídeo acaba e avisa o Reel, que passa ao seguinte.

## O que a extensão faz e não faz

- Só corre em `reel.bynuno.com` e em `x.com` / `twitter.com`.
- Só abre janelas quando o Reel lho pede, e só para endereços de publicações do X.
- Não lê, não guarda nem envia o teu nome, a tua palavra-passe, nem o conteúdo da tua conta.
- Se o X mostrar um botão "Ver" para conteúdo sensível, carrega nele uma vez, como tu farias.
