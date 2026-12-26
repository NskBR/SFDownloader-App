# Ícones do Windows — investigação para o SFDownloader 2.0.9

Diagnóstico da instalação 2.0.8 e proposta para aplicativos Tauri/Win32. Build local 2.0.9 validada sobre a instalação 2.0.8.

## Resultado do laboratório no Windows

No SF Icon Lab 209, a primeira rodada encerrou sem pin. Após fixar pelo menu da barra, a automação do Explorer confirmou o estado fixado e apareceu o link pessoal em User Pinned/TaskBar. O laboratório usou o mesmo ID SF.IconLab.Test209 no processo e nos links. Os três links foram relidos com blue.ico e depois yellow.ico. O botão ficou amarelo enquanto aberto, continuou amarelo após a saída e abriu uma única janela com um botão amarelo pelo próprio pin.

A rodada aprovada usou UPDATEITEM por link salvo e ASSOCCHANGED por lote. Não usou DeleteTab/AddTab. Isso comprova a combinação no laboratório, sem estabelecer a necessidade isolada da notificação global.

## Integração no SFDownloader

- [Tema](../src/services/theme.ts) envia nove quadros RGBA em uma chamada binária a partir das configurações confirmadas da janela principal. A fila mantém a ordem. A prévia continua separada.
- [Identidade](../src-tauri/src/retro_brand.rs) usa com.sfdownloader.app na janela principal. [Atalhos](../src-tauri/src/shortcut_icons.rs) gera ICO persistente em AppLocalData/shortcut-icons, compara destino, argumentos e ID e reconhece o ID legado com sufixo .window. O código inspeciona apenas o primeiro nível de cada pasta pessoal. Não cria atalhos ou pins ausentes.
- A gravação está desativada em dev. Links já sincronizados não provocam aviso global. A migração do pin antigo foi validada na compilação corrigida abaixo. O roteiro abaixo inclui melhorias futuras, como rollback e limpeza de arquivos sem referências.

## Evidências locais na versão 2.0.8

Inspeção somente leitura com WScript.Shell e Shell.Application, propriedade System.AppUserModel.ID. Os atalhos pessoais do SFDownloader na área de trabalho e no menu Iniciar apontam para %LOCALAPPDATA%/Programs/SFDownloader/SFDownloader.exe 2.0.8. Ambos usam com.sfdownloader.app e IconLocation vazio com índice 0. Assim o destino fornece a imagem padrão. Na coleta não havia link SF na pasta TaskBar do usuário. A fonte de um pin específico ainda precisa ser medida.

O Firefox pessoal no Iniciar usa firefox.exe,-1101. O atalho comum usa caminho de ícone vazio e índice 0. Ambos têm ID 308046B0AF4A39CB. O número negativo identifica um recurso próprio do Firefox.

Em [tauri.conf.json](../src-tauri/tauri.conf.json) o identificador é com.sfdownloader.app. Em [retro_brand.rs](../src-tauri/src/retro_brand.rs) a janela recebe com.sfdownloader.app.window para que o Explorer deixe de priorizar o atalho estático. A rotina também reaproveita o ícone pequeno como grande. A separação recuperou a troca ao vivo, mas deixou a janela e os atalhos instalados em identidades diferentes. Não remover essa solução isoladamente, pois o azul pode voltar durante a execução.

## Quem controla cada imagem

| Superfície | Fonte e validação |
| --- | --- |
| Interface e bandeja | Renderização do app e ícone da bandeja, independentes da barra |
| Janela e Alt+Tab | HICON pequeno e grande do HWND, conferir WM_GETICON |
| Barra com janela aberta | Agrupamento, janela e atalhos associados, conferir visualmente |
| Fixado após sair da bandeja | Identidade e dados persistentes do Shell, conferir com processo encerrado |
| Iniciar e Desktop | IconLocation do link ou destino, reler o arquivo e comparar a imagem |
| Arquivo EXE em sua pasta | Recurso do binário, manter SF original |

[WM_SETICON](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-seticon) atua na janela. [IShellLinkW::SetIconLocation](https://learn.microsoft.com/en-us/windows/win32/api/shobjidl_core/nf-shobjidl_core-ishelllinkw-seticonlocation) define caminho e índice do ícone do link. Trocar o primeiro não grava o segundo.

A [Microsoft recomenda uma identidade comum](https://learn.microsoft.com/en-us/windows/win32/shell/appids) para os componentes da mesma experiência. [RelaunchIconResource](https://learn.microsoft.com/en-us/windows/win32/properties/props-system-appusermodel-relaunchiconresource) participa da criação do atalho de relançamento. Sem o valor, o Shell pode buscar um atalho com o mesmo ID ou recorrer ao executável. Não contar com essa propriedade para reescrever pins antigos. Se usar relançamento explícito, definir comando e nome de exibição antes do ID. Preferir o atalho instalado quando ele já representa o app.

## Caminho do Firefox

Revisão pública 300cd2a1df86beb0fe2708782c0862fc92b089a3. Não foi confirmado se o Firefox local corresponde exatamente a essa revisão.

1. [CustomIconManager](https://github.com/mozilla-firefox/firefox/blob/300cd2a1df86beb0fe2708782c0862fc92b089a3/browser/components/shell/CustomIconManager.sys.mjs#L185-L325) procura atalhos pelo ID e executável da instalação. Exclui da escrita o Iniciar comum e atualiza também as janelas. Ao restaurar usa o executável e índice zero.
2. [nsWindowsShellService.cpp](https://github.com/mozilla-firefox/firefox/blob/300cd2a1df86beb0fe2708782c0862fc92b089a3/browser/components/shell/nsWindowsShellService.cpp) em SetShortcutsIcon e seu auxiliar carrega cada link com IPersistFile, chama SetIconLocation, salva, envia SHCNE_UPDATEITEM por sucesso e SHCNE_ASSOCCHANGED ao fim do lote.
3. [SHChangeNotify](https://learn.microsoft.com/en-us/windows/win32/api/shlobj_core/nf-shlobj_core-shchangenotify) documenta invalidação do cache de ícones e miniaturas com ASSOCCHANGED no contexto de registro de handlers. É uma explicação plausível para o redesenho geral. Não há evidência de edição dos ícones dos outros apps.
4. [Atalho pessoal e reassociação](https://github.com/mozilla-firefox/firefox/blob/300cd2a1df86beb0fe2708782c0862fc92b089a3/browser/components/shell/CustomIconManager.sys.mjs#L711-L817) permitem sobrepor o Iniciar comum sem elevação e sem sobrescrever outra instalação. [WinTaskbar.cpp](https://github.com/mozilla-firefox/firefox/blob/300cd2a1df86beb0fe2708782c0862fc92b089a3/widget/windows/WinTaskbar.cpp) usa DeleteTab e AddTab para reassociar o botão. A Mozilla alerta que o overlay se perde. [AddTab](https://learn.microsoft.com/en-us/windows/win32/api/shobjidl_core/nf-shobjidl_core-itaskbarlist-addtab) adiciona o botão da janela sem garantia de alterar o pin fechado. O SF já possui atalho pessoal.

No [Reddit](https://www.reddit.com/r/firefox/comments/1hl3bfx) um usuário do Windows 11 relata persistência mesmo após limpar o cache. No [Stack Overflow](https://stackoverflow.com/questions/969033/change-pinned-taskbar-icon-windows-7) há relato da divergência entre janela e item fixado desde o Windows 7. São evidências de sintomas, sem garantia de solução para versões atuais.

## Procedimento reutilizável proposto

1. Manter a marca original no instalador e EXE. Evitar modificar recursos do binário após instalar, o que comprometeria a integridade da build e uma eventual assinatura.
2. Ao confirmar a escolha, resolver um quadro estático inclusive para RGB. Gerar ICO transparente em 16, 20, 24, 32, 40, 48, 64, 128 e 256 px a partir da arte de alta resolução. Evitar ampliar o RGBA de 32 px. Usar diretório local persistente por usuário e instalação, nome pelo hash do conteúdo, arquivo temporário e renomeação. Nunca aceitar ícone remoto fornecido pelo tema.
3. Inventariar Desktop, Programs e pins acessíveis. Conferir destino canônico, ID e argumentos conhecidos. Preservar links manuais, de outras instalações, de outros usuários e de desenvolvimento. A pasta de pins é detalhe de implementação. Não editar Taskband, forçar fixação ou reiniciar Explorer.
4. Guardar cópia dos links elegíveis. Em worker COM inicializado, alterar apenas IconLocation para o ICO local e índice 0. Salvar e reler destino, argumentos, ID e ícone. Em falha restaurar sem sobrescrever edições concorrentes. Registrar resultado por superfície. Manter o ICO anterior enquanto houver referências.
5. Experimentar o ID único com.sfdownloader.app antes de exibir a janela principal. Manter o helper de atualização separado. Rever o teste de retro_brand.rs que exige identidade separada. Tratar pins legados .window em cenário próprio. Se a migração falhar, sinalizar a necessidade de refixar uma vez.
6. Atualizar janela e bandeja, notificar links gravados e medir. Experimentar aviso global uma vez por confirmação efetiva, nunca em prévia, animação ou arraste. Serializar mudanças e descartar tarefas obsoletas. Se necessário reassociar apenas a janela principal visível e reaplicar overlay e progresso.
7. Após reparo ou atualização, reconciliar atalhos recriados pelo instalador sem recriar links apagados pelo usuário. Restaurar o padrão ao redefinir e limpar apenas recursos próprios sem referências na desinstalação.

## Experimentos e aceite

Restaurar o mesmo estado inicial entre ensaios. A mantém o ID separado e atualiza links com UPDATEITEM. B unifica a identidade e repete A. C adiciona ASSOCCHANGED a B. D testa reassociação se o botão aberto ainda falhar. Se o pin fechado falhar, investigar o link e a identidade antes de tentar D. Escolher a menor intervenção que passar.

- Registrar Windows, escala, origem de lançamento, ID do processo, HWND e links, IconLocation antes e depois, captura da barra e número de botões.
- Testar instalação nova e upgrade sobre 2.0.8. Repetir sem pin, fixando antes e depois da troca e com pin legado.
- Trocar SF original → Rosé → logo recolorida → original. Conferir aberto, encerrado inclusive na bandeja, reaberto pelo pin, Iniciar e Desktop. Exigir um botão e uma janela principal ao reativar. Repetir após nova sessão.
- Testar download ativo, progresso, foco, ordem, cintilação, Windows 10 e 11 e escalas 100%, 150% e 200%.
- Simular ICO ausente, link bloqueado e outra instalação de nome parecido. Conferir recuperação e isolamento.
- Aprovar pela imagem real do Explorer e reabertura sem duplicação. Modo dev, WM_GETICON ou gravação do link isolados são insuficientes.


## Validação instalada da versão 2.0.9

Instalador NSIS local aplicado sobre a versão 2.0.8. A comparação binária confirmou que a única diferença do executável instalado para o de produção é a marca de empacotamento NSS no lugar de UNK.

- Sem fixação, SF original mudou para Rosé na barra. Após Sair pela bandeja, o processo terminou e o botão desapareceu. Duas ativações pelo Iniciar trouxeram o Rosé de volta com um processo e uma janela.
- Com a logo SF original, o aplicativo foi fixado pelo menu da barra. A escolha Rosé atualizou o botão e os três atalhos pessoais. Após Sair, sem processo, o pin manteve a xícara Rosé. O clique no pin seguido de nova ativação do link fixado deixou uma janela e um botão.
- Não havia pin SFDownloader antes de instalar. Não extrapolar o resultado para migração de pins antigos ou reinicialização do Windows.

## Migração do pin criado na 2.0.8

Ao reinstalar a 2.0.8, o NSIS preservou os atalhos pessoais da 2.0.9. Antes de fixar, restauramos o ícone padrão desses dois atalhos para reproduzir o cenário antigo. A preferência Rosé permaneceu salva no app. O Windows criou o pin com com.sfdownloader.app.window e o ícone azul do executável.

A primeira build duplicou o botão. Em cópia do pin, a escrita do AppUserModelID falhou com STG_E_ACCESSDENIED (0x80030005). A correção reabre somente links legados elegíveis com STGM_READWRITE, repete as verificações e confirma a propriedade antes de salvar o ícone.

Repetimos a atualização sobre a 2.0.8 com o mesmo pin intacto. Na primeira abertura pela barra, o link passou a com.sfdownloader.app e ao ICO Rosé, mantendo a data de criação. O Rosé permaneceu após Sair e a reabertura pelo pin resultou em um processo, uma janela e um botão fixado. A sincronização depende da primeira execução da 2.0.9. Não foi testada uma reinicialização do Windows.
