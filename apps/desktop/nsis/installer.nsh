; Custom dark brand splash & silent extraction for Malik Ecosystem NSIS installer
; Completely hides the default light Windows progress bar and shows only the dark #141413 brand splash

SilentInstall silent

!macro customInit
  InitPluginsDir
  File "/oname=$PLUGINSDIR\splash.bmp" "${PROJECT_DIR}\nsis\splash.bmp"
  advsplash::show 2200 300 250 -1 "$PLUGINSDIR\splash"
  Pop $0
!macroend
