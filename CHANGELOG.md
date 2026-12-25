# Changelog

Todas as alterações relevantes do SFDownloader são registradas neste arquivo.

## 2.0.8

- Configurações mais compactas, dicas por aba e histórico com categorias recolhíveis e contadores.
- SF original como logo padrão e correção da atualização do ícone da barra de tarefas no aplicativo instalado.
- Indicação de desconexão nas extensões 0.4.5.
- [Notas completas](docs/release-notes/2.0.8.txt) · [English release notes](docs/release-notes/en-US/2.0.8.txt).

## 2.0.7

- Nova identidade visual com ícones adaptados a temas claros e escuros.
- Prévia de vídeos do YouTube enquanto o yt-dlp consulta os formatos.
- Assistente de pastas, seleção de fontes e edição da logo por camada.
- Retomada de torrents com registro de partes verificadas e gravação adaptada à resposta do disco.
- Extensões Chromium e Firefox 0.4.4 com seleção de qualidade e painel de atividade.
- [Notas completas](docs/release-notes/2.0.7.txt) · [English release notes](docs/release-notes/en-US/2.0.7.txt).

## 2.0.6 — 29/11/2026

- Torrents pausados só verificam os arquivos ao clicar em Retomar.
- A lista e a janela de progresso mostram “Verificando arquivos” durante a checagem e oferecem a opção de pausar.
- Tema Clássico 98 na galeria, com prévia ao vivo, ícones e logo retrô, superfícies em relevo e ajustes nas barras de título.
- Logo do tema também nas janelas em execução e na bandeja, com restauração ao sair do estilo.
- Torrents contabilizados no total baixado e curvas mensais agrupadas por tipo de arquivo.
- [Notas completas](docs/release-notes/2.0.6.txt).

## 2.0.5 — 25/11/2026

- Correções de verificação, retomada, seleção de arquivos e alocação de espaço dos torrents.
- Limite de upload por torrent e detalhes de peers com progresso, velocidades, ratio e ordenação.
- Controles persistentes para ativar ou desativar conexões da extensão por instância ou em conjunto.
- Downloads ativos no topo, mini painéis interativos e métricas mensais comparadas por progresso.
- [Notas completas](docs/release-notes/2.0.5.txt).

## 2.0.4 — 24/11/2026

- Identificação e versões independentes por instalação/perfil da extensão 0.4.1.
- Lista de conexões na integração e aviso dispensável na barra de título.
- Cards dos temas com superfície legível e categorias Layout e Ícones e controles reorganizadas.
- [Notas completas](docs/release-notes/2.0.4.txt).

## 2.0.3 — 24/11/2026

- Corrigido o aviso intermitente da versão da extensão.
- Checagem única por atualização do aplicativo, resultado persistido e estado da conexão separado.
- Verificação manual no assistente de integração; extensão mantida na 0.4.0.
- [Notas completas](docs/release-notes/2.0.3.txt).

## 2.0.2 — 24/11/2026

- Cinco layouts, temas claros, ícones Sólido/Normal e personalização organizada com prévias ao vivo.
- Formatos e contornos da janela, dez estilos de controles, seis barras de rolagem e inércia opcional.
- Lista virtualizada, busca responsiva, melhorias de contraste e assistente de integração em etapas.
- Extensão 0.4.0 com Twitter/X, correções do Reddit e XPI Firefox assinado.
- Sons de conclusão personalizáveis, consulta de novos temas e seis variações adicionais de GTA VI.
- [Notas completas](docs/release-notes/2.0.2.txt).

## 1.1.4 — 13/11/2026

- Progresso na taskbar do Windows e indicação amarela para downloads pausados.
- Janela de mídia redesenhada, compactada e com miniatura, percentual circular e tempo restante.
- Detalhes em tela própria e confirmação de cancelamento reorganizada.
- [Notas completas](docs/releases/v1.1.4.md).

## 1.1.3 — 02/11/2026

- Temas personalizados com variações e importação local por ZIP.
- Novos wallpapers e perfis visuais; catálogo e imagens otimizados.
- Ícones animados ao passar o mouse e consulta de mídia com expansão suave.
- Modais de atualização revisados, estatísticas do download e ícone próprio no splash externo.
- Limpeza dos instaladores após atualização bem-sucedida.
- README e documentação de temas atualizados. [Notas completas](docs/releases/v1.1.3.md).

## 1.0.9 — 30/10/2026

- Janela de progresso de mídia compacta, com barra de transferência e status de finalização, sem linha de etapas.
- Tooltip do nome completo na confirmação HTTP e áreas de arraste corrigidas na confirmação de mídia.
- Som de conclusão também em primeiro plano e reprodução sequencial dos avisos.
- Extensão 0.3.8 com suporte ao layout atual de Shorts e espaçamento do ícone no Instagram.
- XPI Firefox 0.3.8 assinado integrado e verificado contra o pacote atual.

## 1.0.8 — 19/10/2026

- Força UTF-8 nas ferramentas de mídia e tolera mensagens em codificações legadas, evitando falha na leitura do progresso com acentos.
- Corrige a exibição do caminho de destino e evita acrescentar categorias à pasta escolhida manualmente.
- Extensão permanece na versão 0.3.7, com XPI assinado integrado.

## 1.0.7 — 16/10/2026

- Links de vídeos públicos do TikTok e Instagram/Reels no fluxo de mídia, com MP4/MP3, identificação por plataforma e suporte a vídeos sem áudio. O download real do TikTok ainda depende de validação em uma conexão sem bloqueio de IP.
- Extensão 0.3.7 com ícones junto às ações desses sites, correção do alinhamento nos Reels e XPI Firefox assinado integrado e comparado aos arquivos atuais.
- Botão Atualizar extensão usando o pacote do aplicativo instalado, com proteção contra downgrade, atualização da pasta gerenciada no Chromium e confirmação do XPI no Firefox.
- Seletor de fonte e importação local de TTF/OTF, com persistência e aplicação nas janelas do app.
- Organização de pastas sob demanda e layout de configurações adaptado para evitar opções comprimidas.
- Corrigidos os tooltips de nome completo, sobreposição de dropdowns e controles da fila sobre o modal Sobre.
- Barras de rolagem sem setas, acompanhando o tema.
- Versão da extensão nas configurações derivada do manifesto; sincronização da versão Rust no lockfile.

## 1.0.6 — 01/10/2026

- Extensão local 0.3.6 com botão explícito no YouTube, navegação sem duplicação e abertura da confirmação de mídia usando somente a URL do vídeo.
- XPI Firefox 0.3.6 atualizado e incorporado ao aplicativo, com verificação de compatibilidade com os scripts da extensão.
- Confirmação e progresso de mídia redesenhados com painéis compactos, seletor de qualidade em largura total e os tokens de fundo e destaque personalizados do aplicativo.
- Corrigida a extração do pacote de extensão pelo aplicativo para incluir os novos scripts e a logo, validando as dependências do manifesto.
- Fluxo independente para vídeos, Shorts e YouTube Music, com janelas próprias de confirmação e progresso que seguem o tema do aplicativo.
- MP4 nas resoluções disponíveis e MP3 em 128, 192, 256 ou 320 kbps, com capa e metadados.
- Nomes com sufixo `-sfd`, organização por categoria e integração à fila, prioridade, limites, histórico, pausa e retomada.
- Ferramentas yt-dlp, Deno, FFmpeg LGPL e ffprobe incluídas no pacote local, com versões e hashes fixados.
- Validação do arquivo final antes da conclusão. Playlists públicas com seleção de faixas, pasta com nome da playlist e fila por música; links com `list=` reconhecidos como playlist. Mixes permitem selecionar até 50 faixas da consulta atual, preservando o vídeo de origem. Lives e autenticação ficam fora desta versão.
- Consultas de mídia espaçadas em 5 segundos, cache breve e fila compartilhada entre janelas e workers. Limites de requisição do YouTube aplicam espera crescente de 60/120/240/300 segundos, com contagem regressiva e bloqueio de tentativas na confirmação.
- Confirmação de playlist/Mix em duas colunas: informações, formato e destino à esquerda; filtro e lista à direita, com duração, seleção por atalhos e rolagem própria. O tema personalizado é preservado.
- Atualizada a biblioteca TLS para rustls 0.23.45, corrigindo RUSTSEC-2026-0285.
- Empacotamento local por versão, preservando releases anteriores e incluindo ZIP portátil completo com ferramentas de mídia e checksums SHA-256.
- Avisos de terceiros incorporados aos instaladores, inventário de fontes com hashes e pacote separado com os fontes das ferramentas e dependências na mesma release.

## 1.0.5 — 26/09/2026

### Downloads e interface

- Som discreto ao concluir downloads em segundo plano, com opção para desativar e botão para testar o som.
- Removidos o assistente flutuante, sua opção nas configurações e referências relacionadas.

## 1.0.4 — 13/09/2026

### Atualização do aplicativo

- O botão de atualização agora baixa, verifica o SHA-256, pausa downloads com segurança e inicia a instalação silenciosa automaticamente.
- Nova janela de atualização com progresso real de download, logo animada e reabertura do aplicativo ao concluir.
- A instalação preserva configurações, histórico e arquivos parciais; operações de montagem e extração impedem a atualização até terminarem.
- Reforçada a validação para aceitar somente instaladores do release oficial do SFDownloader.

## 1.0.3 — 12/09/2026

### Interface e janelas

- Corrigida a permissão de minimizar nas janelas de download e progresso.
- A logo da sidebar deixou de aceitar arraste ou interação.
- Cartões de configuração receberam tipografia e espaçamento mais compactos em áreas estreitas.

### Distribuição

- Release gerada localmente e preparada para publicação manual no GitHub Releases.
- Workflow de build no GitHub removido; builds e instaladores são produzidos somente no ambiente local.

## 1.0.1 — 07/09/2026

### Atualização e distribuição

- Publicação automatizada de instaladores Windows pelo GitHub Actions ao enviar uma tag `v*`.
- Release `v1.0.1` publicada com instalador NSIS (`.exe`) e MSI.
- Fluxo manual de atualização de `1.0.0` para `1.0.1` validado: detecção, download explícito, abertura do instalador e preservação de dados locais.
- CI Rust transferido para Linux após incompatibilidade do binário de testes Tauri com o carregador do Windows no runner.

## 1.0.0 — 07/09/2026

### Aplicativo

- Primeira release beta privada para Windows 10/11 64 bits.
- Downloads HTTP/HTTPS com pausa, retomada, fila, prioridades, limite de velocidade e agendamento.
- Organização opcional por categoria, extração de arquivos compactados e janelas de progresso.
- BitTorrent e magnet links, com seleção de arquivos e pausa de seeding ao concluir.
- Temas, idiomas Português (Brasil) e Inglês, métricas e logs sanitizados.

### Navegadores e segurança

- Integração para navegadores Chromium e Firefox por ponte local.
- XPI Firefox 0.3.5 assinado pela Mozilla incluído para instalação explícita.
- Atualizador manual que baixa apenas instaladores `.exe` de GitHub Releases oficiais e exige ação do usuário para executar a instalação.
