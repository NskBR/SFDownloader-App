# SFDownloader 2.1.1 — Auditoria inicial de desempenho

## Referência local da versão 2.1.0

Amostra de 30,1 s em Windows com 16 processadores lógicos. O banco tinha 1.094 tarefas e nenhuma transferência ativa quando consultado. A amostra não controla se a janela estava visível durante todo o intervalo.

| Processo | CPU média da máquina | Memória residente | Memória privada | Leitura lógica | Escrita lógica |
| --- | ---: | ---: | ---: | ---: | ---: |
| SFDownloader | 0,07% | 55,91 MiB | 16,69 MiB | 15,91 MiB | 24,70 MiB |
| WebView2 (6 processos) | 0,03% | 386,97 MiB | 286,86 MiB | 24,85 MiB | 0,15 MiB |

Execute `./scripts/measure-resources.ps1 -Seconds 30` com o aplicativo aberto. Os contadores de E/S incluem IPC. Não medem exclusivamente disco. A soma da memória residente pode contar páginas compartilhadas várias vezes.

## Consultas

Execute `python scripts/measure-history.py` no mesmo perfil. O script só lê o banco e não imprime dados pessoais. Mediana de 20 repetições após aquecimento, com leitura das linhas no Python, sem renderização ou IPC.

| Consulta | Linhas | Mediana |
| --- | ---: | ---: |
| Histórico completo | 1.094 | 5,583 ms |
| Contagens da barra lateral | 32 | 0,602 ms |
| Agendamentos e exceções | 0 | 0,160 ms |
| Caminhos reservados | 1.094 | 0,540 ms |
| Tarefa pelo ID | 1 | 0,012 ms |

A barra lateral consultava toda a tabela a cada 2 segundos. Agora recebe totais por extensão, atualiza por evento e reconcilia a cada minuto quando visível. Cada janela de torrent consulta a própria tarefa. O agendador lê apenas registros configurados ou com exceção pontual. A preparação de mídia consulta opções ativas em lote. A interface compartilha pedidos simultâneos de histórico e mantém só nome e tipo para os gráficos.

## Cobertura existente e próximos testes

Já existem virtualização de lista e grade, cache de prévias (12 entradas, 120 s ou 30 s para mixes), controle adaptativo HTTP, limite individual, prioridades, ordem de fila e substituição manual de link. Validar o reaproveitamento de parciais com fontes compatíveis e incompatíveis antes de automatizar a recuperação.

## Comparativo em repouso • 2.1.0 e 2.1.1

Compilações Tauri de produção para Windows x64, base 3be6d17 e cópia de desenvolvimento da 2.1.1, com identificadores e perfis WebView2 isolados, porta de integração separada e registro de links desativado. Janela de 1104 × 611 no tema padrão, sem extensão conectada ou transferências ativas. A automação confirmou a lista de 1.094 downloads sintéticos concluídos antes e depois, com o mesmo conjunto de dados nas duas versões.

Uma execução por versão após aquecimento de cerca de 18 s. Ordem das janelas de 20 s com 3 s de estabilização entre elas — aberta, minimizada, minimizada, aberta, minimizada, aberta. O teste verificou o estado da janela a cada segundo e a composição do grupo no início e fim de cada intervalo. O arquivo [amostras em JSONL](./recursos-2.1.1.jsonl) contém os resultados por intervalo.

| Estado | Versão | CPU média | RAM privada média (MiB) | Leitura (KiB) | Gravação (KiB) | Gravação mediana por 20 s (KiB) |
|---|---|---:|---:|---:|---:|---:|
| Aberta | 2.1.0 | 0,155% | 177,5 | 32 | 252 | 68 |
| Aberta | 2.1.1 | 0,006% | 144,9 | 32 | 432 | 144 |
| Minimizada | 2.1.0 | 0,221% | 170,5 | 80 | 4120 | 412 |
| Minimizada | 2.1.1 | 0,099% | 145,5 | 3652 | 30380 | 8276 |

- CPU do grupo de sete processos, incluindo WebView2, dividida pelos 16 processadores lógicos. RAM privada residente (USS) somada a cada segundo, sem contar páginas compartilhadas em duplicidade. RSS e memória comprometida também estão em MiB no arquivo.
- Leitura e gravação somadas em aproximadamente 60 s por estado, em bytes no arquivo. O Windows atribui as operações ao Job Object com [JobObjectIoAttribution](https://github.com/microsoft/hcsshim/blob/main/internal/jobobject/jobobject.go). Um controle de 8 MiB com sincronização registrou 8,02 MiB. Cache e gravações diferidas impedem inferir desgaste físico do SSD. Os campos logicalRead e logicalWrite incluem comunicação entre processos e ficam fora dos totais de disco.
- A média inclui picos de inicialização tardia do WebView2 e tarefas periódicas. Uma execução não isola cada causa. Para medir carga de transferência, repetir com arquivos HTTP e torrents controlados, e testar o tema RGB separadamente.

### Segunda execução com os mesmos perfis

Ordem invertida, primeiro 2.1.1 e depois 2.1.0. Os perfis já estavam inicializados. Foram 40 s por estado em dois intervalos de 20 s, na ordem aberta, minimizada, minimizada, aberta. A coluna de gravação por intervalo aqui equivale à média das duas observações. [Amostras da segunda execução](./recursos-2.1.1-retorno.jsonl).

| Estado | Versão | CPU média | RAM privada média (MiB) | Leitura (KiB) | Gravação (KiB) | Gravação por 20 s (KiB) |
|---|---|---:|---:|---:|---:|---:|
| Aberta | 2.1.0 | 0,132% | 182,2 | 16 | 100 | 50 |
| Aberta | 2.1.1 | 0,051% | 147,5 | 0 | 52 | 26 |
| Minimizada | 2.1.0 | 0,115% | 172,2 | 16 | 148 | 74 |
| Minimizada | 2.1.1 | 0,012% | 145,6 | 0 | 88 | 44 |

A CPU e a RAM privada caíram nos dois estados nas duas rodadas. Na segunda, a economia de RAM foi de 34,7 MiB com a janela aberta e 26,6 MiB minimizada. Já o disco variou. Na primeira rodada minimizada foram 29,7 MiB gravados na versão nova e 4,0 MiB na anterior. Havia componentes do WebView2 nos dois perfis. Sem rastreamento por arquivo, a causa do pico segue em aberto. Ele não se repetiu ao reabrir os perfis. Não extrapolar esses valores para gravações diárias.

[Comparativo sob carga e investigação do pico de gravação](./carga-2.1.1.md)
