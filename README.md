<div align="center">

# SFDownloader

**Gerenciador de downloads para Windows, feito com Tauri, React e Rust.**

[![Versão](https://img.shields.io/github/v/release/NskBR/SFDownloader-App?display_name=tag&style=for-the-badge)](https://github.com/NskBR/SFDownloader-App/releases)
[![Tauri](https://img.shields.io/badge/Tauri-2-FFC131?style=for-the-badge&logo=tauri&logoColor=white)](https://tauri.app)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)

[**Baixar para Windows x64**](https://github.com/NskBR/SFDownloader-App/releases/download/v2.0.7/SFDownloader_2.0.7_x64-setup.exe) · [Notas em português](docs/release-notes/2.0.7.txt) · [English release notes](docs/release-notes/en-US/2.0.7.txt) · [Relatar problema](https://github.com/NskBR/SFDownloader-App/issues)

</div>

Organize arquivos, vídeos, músicas e torrents na mesma fila. Cole o link na busca ou envie a mídia pelo navegador. Escolha onde salvar e acompanhe a velocidade, o progresso e o tempo restante.

![Fila com um torrent, um arquivo ZIP, um vídeo pausado e downloads concluídos](docs/images/aplicativo.png)

*Todas as capturas desta página usam dados fictícios. Os valores de velocidade e atividade ilustram a interface.*

## Primeiros passos

1. Baixe o [instalador da versão 2.0.7 e o arquivo SHA256SUMS.txt](https://github.com/NskBR/SFDownloader-App/releases/tag/v2.0.7) para Windows 10 ou 11 de 64 bits. O aplicativo está em beta e ainda não tem assinatura de código pública.
2. Compare o resultado de `Get-FileHash .\SFDownloader_2.0.7_x64-setup.exe -Algorithm SHA256` no PowerShell com o valor publicado. Se forem diferentes, descarte o arquivo.
3. Execute o instalador. No assistente de pastas, escolha o destino e decida se quer separar os arquivos por tipo. As pastas podem ser criadas de uma vez ou no primeiro download de cada categoria.
4. Para rever essas escolhas, abra **Configurações → Downloads → Assistente de pastas**.

| Assistente de pastas | Destinos, limites e comportamento |
| --- | --- |
| ![Primeira etapa do assistente](docs/images/assistente.png) | ![Configurações de download](docs/images/configuracoes.png) |

## Extensão 0.4.4

Abra **Extensão** na barra de título do SFDownloader e escolha o navegador.

- **Chrome, Edge e outros Chromium** — Abra `chrome://extensions` ou `edge://extensions`, ative o modo do desenvolvedor e arraste o pacote indicado pelo assistente para a página.
- **Firefox** — Arraste o XPI assinado para uma janela do Firefox e confirme em **Adicionar**.

![Assistente com duas instâncias conectadas](docs/images/janela-extensao.png)

Em páginas compatíveis, use **Baixar** para escolher o formato no aplicativo ou a **seta** para selecionar a qualidade no navegador. No X, o botão compacto sobre o vídeo abre o seletor. O atalho **Alt+Shift+D** envia a mídia da página atual.

| Chromium · Página atual | Firefox · Atividade |
| :---: | :---: |
| ![Mídia detectada e captura automática](docs/images/extensao.png) | ![Downloads ativos e envios recentes](docs/images/extensao-atividade.png) |

Em **Preferências**, configure os formatos ignorados, a captura por domínio e os botões por plataforma. Se a extensão aparecer desconectada, abra o aplicativo, confira se a instância está ativada e recarregue a extensão.

## Downloads na 2.0.7

- **Vídeo e áudio** — No YouTube, a prévia aparece enquanto o yt-dlp consulta os formatos. Escolha resolução e FPS ou converta para MP3. Em playlists, álbuns e mixes, filtre e selecione as faixas. A disponibilidade depende da fonte.
- **Sites compatíveis** — A extensão também oferece controles para Reddit, Instagram, TikTok, Facebook e X. Use apenas conteúdo que você tenha autorização para baixar.
- **Arquivos** — Ajuste a prioridade e a velocidade, pause a fila e retome transferências quando o servidor permitir. Se um link HTTP expirar, use **Fornecer novo link** no menu do download com erro. A ausência de cadeado em ZIP ou RAR não garante que o arquivo esteja sem senha.
- **Torrents** — Selecione os arquivos antes de começar. A janela mostra o tráfego do último minuto, a taxa de gravação, os peers e os trackers. Ao retomar, o motor confere o registro das partes verificadas e testa amostras. Alterações nos arquivos podem exigir nova verificação.

<p align="center"><img src="docs/images/janelas.png" width="554" alt="Transferência torrent com histórico de velocidade e informações da conexão"></p>

O motor BitTorrent está em estabilização. Confira a integridade do arquivo final. O instalador inclui yt-dlp, Deno e FFmpeg/ffprobe com avisos de terceiros. Consulte [Downloads de mídia](docs/media-downloads.md) para detalhes das ferramentas e licenças.

## Personalização e estatísticas

Escolha um tema claro, escuro, RGB ou Clássico 98. Ajuste fonte, tamanho e espessura dos textos. A logo pode acompanhar a paleta do tema, usar a cor de destaque ou receber cores próprias por camada.

Em **Métricas e Desempenho**, compare períodos por volume ou quantidade de downloads. A aba **Velocidade** compara os arquivos pelo percentual de progresso. O total acumulado inclui bytes recebidos antes de falhas e cancelamentos.

| Temas e cor de destaque | Atividade recente |
| --- | --- |
| ![Galeria de temas](docs/images/temas.png) | ![Histórico de 14 dias, tipos de arquivo e origens](docs/images/metricas.png) |

## Atualizações

Em **Configurações → Atualização**, consulte a versão disponível e navegue pelo histórico em português ou inglês. O download do instalador começa após sua confirmação. O aplicativo verifica o arquivo, pausa as transferências e reabre após a instalação.

![Histórico por versão e notas agrupadas por categoria](docs/images/notas.png)

O GitHub disponibiliza o instalador e o checksum. O atualizador interno consulta o manifesto do Filebase pelo Worker público. Os dois canais são publicados separadamente.

## Segurança e privacidade

Credenciais de publicação devem permanecer locais. O arquivo `enviar-filebase.bat`, as pastas de build e os instaladores gerados são ignorados pelo Git. O XPI Firefox assinado é rastreado porque faz parte do pacote incluído no aplicativo.

- A ponte do navegador fica restrita ao loopback e exige token por processo, origem de extensão permitida e limites de payload.
- URLs, cookies, tokens e headers sensíveis são removidos dos logs e diagnósticos exportados.
- Caminhos recebidos pela interface são validados antes de operações de abertura, extração e remoção.
- A CSP do WebView bloqueia conteúdo remoto não autorizado.
- O atualizador usa o manifesto configurado de distribuição e confere o tamanho e o SHA-256 do instalador; a instalação começa após o usuário clicar para atualizar.

O principal risco residual é inerente à extensão: uma extensão maliciosa que já tenha permissões concedidas pelo usuário pode tentar solicitar capturas locais. Revise extensões instaladas e permissões do navegador. Consulte o [modelo de ameaças](docs/THREAT_MODEL.md), a [política de privacidade da extensão](browser-extension/PRIVACY.md) e a [auditoria de dependências](docs/DEPENDENCY_AUDIT.md).

## Desenvolvimento

### Pré-requisitos

- Node.js 20+ e npm
- Rust estável via [rustup](https://rustup.rs/)
- Dependências do [Tauri 2 para Windows](https://v2.tauri.app/start/prerequisites/)

```bash
npm ci
npm run tauri dev
```

### Validação

```bash
npm test -- --run
npm run build
npm run versions:check
npm run extension:lint
npm run extension:test
npm run extension:build
```

Para o backend no Windows:

```powershell
.\scripts\test-backend.ps1
```

### Build local de release

```bash
npm run release
```

Também é possível executar `build.bat`. A versão do aplicativo é definida em `package.json`; o script sincroniza os arquivos do Tauri e Rust. A versão da extensão é mantida separadamente nos manifestos Chromium e Firefox.

A build gera o instalador NSIS `SFDownloader_<versão>_x64-setup.exe` e `SHA256SUMS.txt` em `release/v<versão>/`, ignorada pelo Git. Não é gerado um pacote portátil para distribuição. A extensão é regenerada antes do empacotamento; para Firefox, o XPI assinado deve corresponder aos arquivos atuais.

Para publicar no Filebase, configure as credenciais somente no `enviar-filebase.bat` local e execute-o após a build. O publicador envia o setup, as notas de `docs/release-notes/<versão>.txt` e o manifesto; verifica o download público e o hash antes de concluir. O pacote de fontes de mídia não é enviado por esse comando. A publicação no GitHub é separada; não há publicação automática por GitHub Actions.

## Estrutura

```text
src/                 Interface React e TypeScript
src-tauri/           Aplicativo Tauri e motor Rust
browser-extension/   Extensões Chromium e Firefox
docs/                Planejamento, segurança, auditorias e imagens do README
scripts/             Versionamento, build local e testes
release/             Instaladores locais, ignorados pelo Git
```

## Contribuição

Use as [Issues](https://github.com/NskBR/SFDownloader-App/issues) para relatar bugs. Inclua versão, passos para reproduzir, comportamento esperado e logs já sanitizados quando houver. O [plano mestre](docs/MASTER_PLAN.md) detalha as pendências técnicas e os critérios de estabilização.
