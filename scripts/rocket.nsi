Unicode true
Name "Rocket Dive Beta"
OutFile "../RocketDive-Beta-Setup.exe"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\RocketDiveBeta"
SetCompressor zlib
Icon "win/rocket.ico"
UninstallIcon "win/rocket.ico"
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
Section
 SetOutPath "$INSTDIR"
 RMDir /r "$INSTDIR\resources\Qwen"
 File /r "win/*"
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 CreateShortcut "$DESKTOP\Rocket Dive.lnk" "$INSTDIR\RocketDive.exe" "" "$INSTDIR\rocket.ico"
 CreateShortcut "$SMPROGRAMS\Rocket Dive.lnk" "$INSTDIR\RocketDive.exe" "" "$INSTDIR\rocket.ico"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\RocketDiveBeta" "DisplayName" "Rocket Dive Beta"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\RocketDiveBeta" "DisplayIcon" "$INSTDIR\rocket.ico"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\RocketDiveBeta" "UninstallString" '"$INSTDIR\Uninstall.exe"'
 MessageBox MB_YESNO "Open Rocket Dive? Quit OpenSky first to free the keyboard shortcut. After setup, open Settings > Voice to choose and preview Emma or Windows voice." IDNO done
 Exec '"$INSTDIR\RocketDive.exe"'
 done:
SectionEnd
Section "Uninstall"
 Delete "$DESKTOP\Rocket Dive.lnk"
 Delete "$SMPROGRAMS\Rocket Dive.lnk"
 DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\RocketDiveBeta"
