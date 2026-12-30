!define NIBBLE_RUN "Software\Microsoft\Windows\CurrentVersion\Run"

!macro customInit
  ; Read this before electron-builder removes the old installation key.
  Var /GLOBAL startupConfigured
  ReadRegStr $startupConfigured HKCU "${INSTALL_REGISTRY_KEY}" "StartupConfigured"
!macroend

!macro customInstall
  ; Register once per installation. Never recreate a removed or disabled
  ; login item during an upgrade, even when updating from a silent installer.
  ${If} $startupConfigured != "yes"
    ReadRegStr $0 HKCU "${NIBBLE_RUN}" "Nibble"
    ${If} $0 == ""
      WriteRegStr HKCU "${NIBBLE_RUN}" "Nibble" '"$appExe" --startup'
    ${EndIf}
  ${EndIf}
  WriteRegStr HKCU "${INSTALL_REGISTRY_KEY}" "StartupConfigured" "yes"
!macroend

!macro customUnInstall
  ${IfNot} ${isUpdated}
    ReadRegStr $0 HKCU "${NIBBLE_RUN}" "Nibble"
    ${If} $0 == '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --startup'
    ${OrIf} $0 == '$INSTDIR\${APP_EXECUTABLE_FILENAME} --startup'
      DeleteRegValue HKCU "${NIBBLE_RUN}" "Nibble"
    ${EndIf}
  ${EndIf}
!macroend
