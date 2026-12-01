# Gato Dançando 🐈💃

Quando o seu build ou programa termina **com sucesso**, um gato aparece dançando (com som 🔊) no editor para comemorar. Depois de alguns segundos ele vai embora sozinho.

## Como usar

1. Instale a extensão.
2. Abra um terminal no VS Code e rode o build do seu projeto, por exemplo:
   ```
   npm run build
   ```
3. **Deu certo?** O gato aparece dançando. 🐈💃
   **Deu erro?** Nada acontece. O gato só comemora build que passou. 😿

## Quando o gato aparece

O gato aparece quando:

1. **Um comando no terminal integrado** termina com código de saída `0` e é de build ou de rodar algo. Exemplos:
   `npm run build`, `yarn build`, `npx tsc`, `vite build`, `next build`, `dotnet build`, `dotnet run`, `cargo build`, `cargo run`, `go build`, `go run`, `mvn package`, `gradle build`, `make`, `python script.py`, `node app.js`, `gcc main.c`, `javac Main.java`.
2. **Uma task do VS Code** termina com código `0` e é do grupo **Build** (Ctrl+Shift+B) ou o nome/comando bate com os padrões.
3. **Um programa rodado com F5/Run** (depurador) termina com código `0`.

O gato aparece embaixo, no centro do editor ativo, sem roubar o foco: no espaço em branco depois do fim do arquivo ou, se o arquivo for comprido, encostado no rodapé da tela. Se não houver nenhum arquivo aberto, ele abre num painel ao lado. Se ele já estiver na tela, o tempo é só reiniciado. Um *cooldown* evita que apareça várias vezes seguidas.

### ⚠️ Shell integration

A detecção pelo terminal depende da **shell integration** do VS Code (1.93 ou mais novo). Ela vem ligada por padrão; confira se está assim:

```json
"terminal.integrated.shellIntegration.enabled": true
```

Funciona com bash, zsh, fish, PowerShell e Git Bash. Terminais abertos **antes** de instalar a extensão podem não ser detectados: abra um terminal novo.

## Comandos

| Comando | O que faz |
| --- | --- |
| `Gato Dançando: Dançar agora` | Faz o gato dançar na hora (ignora o cooldown). Bom para testar. |
| `Gato Dançando: Ligar/Desligar` | Alterna `gatoDancando.enabled` e mostra uma mensagem. |

Na barra de status aparece um **🐈** (ou **🐈 off** quando desligado). Clicar nele liga ou desliga.

## Configurações

| Configuração | Tipo | Padrão | Descrição |
| --- | --- | --- | --- |
| `gatoDancando.enabled` | boolean | `true` | Liga/desliga a extensão. |
| `gatoDancando.sound` | boolean | `true` | Toca o som do gato quando ele aparece. |
| `gatoDancando.size` | number (px) | `300` | Altura do gato (80 a 600). |
| `gatoDancando.duration` | number (ms) | `4000` | Quanto tempo o gato fica na tela. |
| `gatoDancando.cooldown` | number (ms) | `10000` | Intervalo mínimo entre duas aparições. |
| `gatoDancando.buildPatterns` | string[] (regex) | vários | Padrões que identificam um comando/task de build ou de execução. |
| `gatoDancando.listenTerminal` | boolean | `true` | Observa comandos do terminal. |
| `gatoDancando.listenTasks` | boolean | `true` | Observa as tasks do VS Code. |
| `gatoDancando.listenDebug` | boolean | `true` | Observa programas rodados com F5/Run. |

Para adicionar um padrão seu, por exemplo `npm run compile`, copie a lista padrão (em Configurações → Gato Dançando) e acrescente:

```json
"\\bnpm\\s+run\\s+compile\\b"
```

## Desenvolvimento

```bash
npm install
npm run build        # compila (e faz o gato dançar 😉)
npm run package      # gera gato-dancando-0.0.1.vsix
code --install-extension gato-dancando-0.0.1.vsix
```

Ou abra a pasta no VS Code e aperte **F5** para testar numa janela separada.

Arquivos de mídia:
- `media/gato-dancando.webm`: vídeo original (VP9 com transparência).
- `media/gato-dancando.webp`: versão animada usada pela extensão (360 px de altura; se mudar, atualize `CAT_IMAGE_HEIGHT` em `src/extension.ts`). Para regerar:
  `ffmpeg -c:v libvpx-vp9 -i media/gato-dancando.webm -an -vf "crop=430:548:16:114,fps=20,scale=-2:360:flags=lanczos,format=yuva420p" -c:v libwebp_anim -loop 0 -quality 75 media/gato-dancando.webp`
- `media/gato-dancando.wav`: som tocado pelo player nativo do sistema (PowerShell no Windows, `afplay` no Mac, `paplay`/`aplay` no Linux). Para regerar:
  `ffmpeg -i media/gato-dancando.webm -vn -ac 1 -ar 44100 -c:a pcm_s16le media/gato-dancando.wav`
- `media/icon.png`: ícone gerado com `npm run icon` (precisa de ffmpeg e Pillow).
