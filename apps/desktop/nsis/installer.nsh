; Custom rounded dark brand splash & silent extraction with guaranteed auto-launch
; Completely hides the default light Windows progress bar, shows a rounded dark splash,
; and automatically launches Malik Ecosystem immediately after installation completes.

SilentInstall silent

!macro customInit
  InitPluginsDir
  File "/oname=$PLUGINSDIR\splash.bmp" "${PROJECT_DIR}\nsis\splash.bmp"
  advsplash::show 2200 250 250 0xFF00FF "$PLUGINSDIR\splash"
  Pop $0
!macroend

!macro customInstall
  Exec '"$INSTDIR\Malik Ecosystem.exe"'
!macroend
