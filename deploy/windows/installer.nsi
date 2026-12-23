Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"

Name "Attainment 0.1.0"
BrandingText "Attainment"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\Attainment"
RequestExecutionLevel user
SetCompressor /SOLID lzma

!define MUI_ICON "${SOURCE}/Attainment.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Attainment.cmd"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir Attainment"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Spanish"

Function .onInit
  SetShellVarContext current
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Attainment requiere Windows de 64 bits."
    Abort
  ${EndIf}
  IfFileExists "$INSTDIR\node.exe" 0 done
  ClearErrors
  FileOpen $0 "$INSTDIR\node.exe" a
  IfErrors locked
  FileClose $0
  Goto done
  locked:
    MessageBox MB_ICONSTOP "Cierra la ventana de Attainment antes de actualizar."
    Abort
  done:
FunctionEnd

Section "Attainment"
  SetOutPath "$INSTDIR"
  File /r "${SOURCE}\*"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  CreateShortcut "$SMPROGRAMS\Attainment.lnk" "$INSTDIR\Attainment.cmd" "" "$INSTDIR\Attainment.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AttainmentLocal" "DisplayName" "Attainment"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AttainmentLocal" "DisplayVersion" "0.1.0"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AttainmentLocal" "DisplayIcon" "$INSTDIR\Attainment.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AttainmentLocal" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AttainmentLocal" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AttainmentLocal" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  ClearErrors
  FileOpen $0 "$INSTDIR\node.exe" a
  IfErrors locked
  FileClose $0
  Delete "$SMPROGRAMS\Attainment.lnk"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AttainmentLocal"
  RMDir /r "$INSTDIR"
  Goto done
  locked:
    MessageBox MB_ICONSTOP "Cierra la ventana de Attainment antes de desinstalar."
    Abort
  done:
SectionEnd
