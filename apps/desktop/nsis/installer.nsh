; Custom dark brand splash for Malik Ecosystem NSIS installer
; Replaces the default light Windows progress bar with a dark #141413 brand splash

!macro customInit
  InitPluginsDir
  File "/oname=$PLUGINSDIR\splash.bmp" "${PROJECT_DIR}\nsis\splash.bmp"
  advsplash::show 1800 350 250 -1 "$PLUGINSDIR\splash"
  Pop $0
!macroend
