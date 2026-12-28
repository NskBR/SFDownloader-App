; Capture the size of the exact payload shipped by tauri.conf.json at package time.
!define SF_ROOT "${__FILEDIR__}"
!macro NSIS_HOOK_PREINSTALL
  !tempfile SF_SIZE_FILE
  !system 'node "${SF_ROOT}\update-size.mjs" "${MAINBINARYSRCPATH}" "${SF_SIZE_FILE}"' = 0
  !define /file SF_BYTES "${SF_SIZE_FILE}"
  !delfile "${SF_SIZE_FILE}"
  ; Only the app's silent update starts with a progress sidecar.
  IfSilent 0 sf_skip_progress
  IfFileExists "$EXEPATH.progress" 0 sf_skip_progress
    Push $0
    Push $1
    Push $2
    System::Alloc 48
    Pop $0
    System::Call 'kernel32::GetProcessIoCounters(p -1, p r0)i.r1'
    StrCmp $1 0 sf_free
    System::Call '*$0(l, l, l, l, l .r1)'
    ClearErrors
    FileOpen $2 "$EXEPATH.progress" w
    IfErrors sf_free
    FileWrite $2 "${SF_BYTES},$1"
    FileClose $2
    sf_free:
    ClearErrors
    System::Free $0
    Pop $2
    Pop $1
    Pop $0
  sf_skip_progress:
!macroend
