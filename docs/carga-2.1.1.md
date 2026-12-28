# SFDownloader 2.1.0 e 2.1.1 sob carga

Teste local em Windows com 16 processadores lógicos, builds Tauri de produção com perfis isolados da [auditoria em repouso](./auditoria-2.1.1.md). Nenhuma transferência de usuário foi usada.

- HTTP — quatro arquivos de 64 MiB em paralelo com suporte a Range, duas conexões configuradas por arquivo e resposta limitada por conexão. Total de 256 MiB.
- ZIP — download de um ZIP Deflate de 4,96 MiB e extração automática de 64 arquivos de 4 MiB, total de 256 MiB. Os tempos incluem o download, a extração e a confirmação pelo app.
- Torrent — 128 MiB em 128 peças. Torrent privado de teste com um tracker e um par local. A medição começa na confirmação, após a leitura dos metadados.
- Todo conteúdo é sintético. Os arquivos finais foram comparados byte a byte fora das medições. O servidor, o par e o coletor rodam fora do grupo do aplicativo.
- CPU média em relação ao computador inteiro. RAM privada residente (USS) do grupo, incluindo WebView2 e janelas filhas, amostrada aproximadamente a cada 140 ms mais o custo da coleta. Pico é a maior observação. Leitura e gravação atribuídas pelo Windows ao grupo durante cada operação. O cache pode reduzir as leituras e adiar gravações. O monitor consulta o estado via IPC a cada 120 ms mais o tempo de resposta. Esse custo está incluído nos dois lados.

## Aplicativo reaberto antes de cada carga, 2.1.0 primeiro

| Carga | Versão | Duração (s) | CPU (%) | RAM média (MiB) | Pico (MiB) | Lidos (MiB) | Gravados (MiB) |
|---|---|---:|---:|---:|---:|---:|---:|
| HTTP | 2.1.0 | 9,74 | 14,94 | 391,34 | 465,27 | 0,54 | 272,60 |
| HTTP | 2.1.1 | 9,71 | 16,72 | 356,24 | 446,69 | 0,52 | 277,17 |
| ZIP | 2.1.0 | 3,75 | 6,64 | 222,20 | 232,47 | 18,18 | 291,66 |
| ZIP | 2.1.1 | 6,03 | 5,44 | 193,00 | 196,91 | 7,21 | 282,10 |
| TORRENT | 2.1.0 | 18,63 | 0,98 | 194,88 | 207,68 | 0,46 | 131,21 |
| TORRENT | 2.1.1 | 18,58 | 1,17 | 165,41 | 168,86 | 0,14 | 131,01 |

## Mesma sessão por versão na ordem HTTP, ZIP e torrent, 2.1.1 primeiro

| Carga | Versão | Duração (s) | CPU (%) | RAM média (MiB) | Pico (MiB) | Lidos (MiB) | Gravados (MiB) |
|---|---|---:|---:|---:|---:|---:|---:|
| HTTP | 2.1.0 | 9,87 | 15,95 | 396,32 | 487,50 | 0,33 | 277,91 |
| HTTP | 2.1.1 | 9,72 | 17,01 | 361,68 | 452,79 | 1,00 | 274,79 |
| ZIP | 2.1.0 | 3,55 | 7,62 | 491,72 | 497,27 | 10,18 | 283,32 |
| ZIP | 2.1.1 | 3,81 | 6,23 | 465,86 | 467,84 | 16,56 | 290,39 |
| TORRENT | 2.1.0 | 20,05 | 1,57 | 437,53 | 504,68 | 22,33 | 153,34 |
| TORRENT | 2.1.1 | 20,07 | 3,36 | 412,08 | 454,92 | 0,03 | 132,10 |

As duas rodadas medem situações diferentes. Uma execução por situação não basta para estabelecer tendência de velocidade ou regressão de CPU. Os resultados não representam conexões externas, muitos pares simultâneos, discos mecânicos ou outros formatos de arquivo.

## Onde concentrar os próximos testes

A RAM média caiu em todas as cargas. No HTTP com o app reaberto, o processo nativo usou 2,07% e depois 1,67% de CPU, enquanto o grupo passou de 14,94% para 16,72%. A diferença está nos processos auxiliares. O grupo terminou com 11 processos em ambas as versões. Investigar a frequência de atualização das janelas de progresso antes de alterar o motor de rede.

Do primeiro arquivo ZIP visível em disco até o final, a amostragem estimou 3,58 s e 5,67 s, respectivamente. A diferença de tempo nessa execução concentrou-se na extração. Na sessão contínua, a diferença total ficou em 0,26 s. Repetir essa carga com mais amostras antes de atribuir a variação ao extrator.

## Pico de gravação em repouso

Nova execução por versão com perfil WebView2 vazio, sem transferências em andamento. Janela minimizada na amostra 38. Foram 100 amostras com pausa de um segundo, mais o tempo de enumerar arquivos. O [registro por amostra](./pico-disco-2.1.1.csv) cruza a gravação do grupo com as pastas em que o tamanho ou a data dos arquivos mudou. A primeira leitura inventaria os arquivos existentes. Na 2.1.1 foram registrados até 20 arquivos por intervalo, priorizando os maiores. Arquivos temporários criados e removidos entre leituras podem não aparecer.

Na 2.1.1, as amostras 55 a 80 somaram 27,88 MiB gravados, com dois picos de 8,48 e 9,21 MiB nas amostras 65 e 66. Em uma janela próxima, entre 55 e 85 segundos após criar o perfil, seis diretórios do WebView2 receberam arquivos novos que somaram 23,99 MiB em tamanho final. Destacam-se Subresource Filter (13,42 MiB), component_crx_cache (5,26 MiB), Speech Recognition (2,57 MiB) e hyphen-data (1,69 MiB). Não observei alteração do SQLite nessa faixa. Na 2.1.0 a faixa 55–80 somou 1,21 MiB. A criação de componentes também ocorreu, com gravações nas amostras 90 a 96.

A hipótese mais forte é a preparação de componentes do WebView2 em momentos diferentes. O tamanho final dos arquivos não mede todos os bytes gravados. Sem rastreamento por arquivo, não dá para atribuir o pico inteiro a um componente. No teste anterior, com o perfil reaproveitado, a 2.1.1 minimizada gravou 88 KiB em 40 segundos. Recomendo preservar o perfil e os mecanismos de atualização e filtragem do runtime.

## 2.1.1 antes e depois das otimizações de progresso e ZIP

Mesmo protocolo de carga local, com o app reaberto entre os testes e o mesmo perfil de teste já inicializado. Foram 4 downloads HTTP simultâneos e um torrent em uma execução por build. Para o ZIP, duas execuções por build em ordem invertida. A tabela mostra o tempo total de cada tarefa e o tempo de CPU acumulado no grupo, que pode ultrapassar o tempo de relógio por usar vários núcleos.

| Carga | Build | Tempo (s) | CPU (%) | CPU (s) | RAM média (MiB) | Pico (MiB) | Leitura (MiB) | Gravação (MiB) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| HTTP | Antes | 11,17 | 15,04 | 26,88 | 341,96 | 451,30 | 2,34 | 272,20 |
| HTTP | Depois | 9,46 | 9,81 | 14,86 | 297,27 | 325,52 | 0,97 | 273,92 |
| TORRENT | Antes | 18,67 | 0,86 | 2,58 | 166,03 | 168,25 | 19,59 | 149,68 |
| TORRENT | Depois | 18,66 | 0,94 | 2,80 | 162,75 | 166,79 | 0,05 | 130,69 |
| ZIP | Antes | 4,38 | 4,83 | 3,39 | 191,62 | 199,22 | 25,98 | 300,38 |
| ZIP | Depois | 0,82 | 8,26 | 1,08 | 183,27 | 189,50 | 14,00 | 278,14 |
| ZIP2 | Antes | 4,18 | 5,68 | 3,80 | 192,78 | 201,37 | 2,44 | 275,59 |
| ZIP2 | Depois | 0,70 | 9,68 | 1,08 | 181,95 | 189,01 | 0,05 | 264,07 |

No ZIP, o tempo médio do fluxo completo caiu de 4,28 s para 0,76 s. A fase observável entre a primeira saída e a confirmação passou de 3,22 s para 0,58 s, com a precisão limitada pelo intervalo de amostragem. A CPU média subiu de 5,26% para 8,97%, mas o custo total médio caiu de 3,59 para 1,08 segundos de CPU. A leitura passou a usar blocos de 128 KiB e a saída, de 256 KiB, com verificação do flush antes de confirmar sucesso. O teste não separa o ganho de leitura do ganho de escrita.

No HTTP a redução de CPU ocorreu principalmente nos processos auxiliares. O processo nativo passou de 1,62% para 1,70%. O torrent teve duração praticamente igual e CPU ligeiramente maior. Diferenças de cache e o número reduzido de execuções impedem atribuir uma redução geral de disco. Todos os arquivos foram validados byte a byte.
