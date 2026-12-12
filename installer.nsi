; MouldTrack Setup — Max Solid (NSIS, per-user install, no admin needed)
Unicode true
!include "MUI2.nsh"

Name "MouldTrack"
OutFile "dist/MouldTrack-Setup-1.0.6.exe"
InstallDir "$LOCALAPPDATA\Programs\MouldTrack"
InstallDirRegKey HKCU "Software\MouldTrack" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "MouldTrack — Max Solid"

!define MUI_ICON "src/icon.ico"
!define MUI_UNICON "src/icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\MouldTrack.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Start MouldTrack now"

VIProductVersion "1.0.6.0"
VIAddVersionKey "ProductName" "MouldTrack"
VIAddVersionKey "CompanyName" "Max Solid"
VIAddVersionKey "FileDescription" "MouldTrack Setup — Mould Manufacturing Management"
VIAddVersionKey "FileVersion" "1.0.6.0"
VIAddVersionKey "ProductVersion" "1.0.6.0"
VIAddVersionKey "LegalCopyright" "Max Solid"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"

Section "MouldTrack" SecMain
  SetOutPath "$INSTDIR"
  File /r "dist/win-unpacked/*.*"

  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\MouldTrack" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MouldTrack" "DisplayName" "MouldTrack"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MouldTrack" "UninstallString" "$\"$INSTDIR\Uninstall.exe$\""
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MouldTrack" "DisplayIcon" "$INSTDIR\MouldTrack.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MouldTrack" "Publisher" "Max Solid"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MouldTrack" "DisplayVersion" "1.0.6"
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MouldTrack" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MouldTrack" "NoRepair" 1

  CreateDirectory "$SMPROGRAMS\MouldTrack"
  CreateShortcut "$SMPROGRAMS\MouldTrack\MouldTrack.lnk" "$INSTDIR\MouldTrack.exe" "" "$INSTDIR\MouldTrack.exe" 0
  CreateShortcut "$SMPROGRAMS\MouldTrack\Uninstall MouldTrack.lnk" "$INSTDIR\Uninstall.exe" "" "$INSTDIR\Uninstall.exe" 0
  CreateShortcut "$DESKTOP\MouldTrack.lnk" "$INSTDIR\MouldTrack.exe" "" "$INSTDIR\MouldTrack.exe" 0
SectionEnd

Section "Uninstall"
  Delete "$SMPROGRAMS\MouldTrack\MouldTrack.lnk"
  Delete "$SMPROGRAMS\MouldTrack\Uninstall MouldTrack.lnk"
  RMDir "$SMPROGRAMS\MouldTrack"
  Delete "$DESKTOP\MouldTrack.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MouldTrack"
  DeleteRegKey HKCU "Software\MouldTrack"
SectionEnd
