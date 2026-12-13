; Register the Explorer entries from the installer. The settings panel can
; remove or restore the same per-user entries at any time.
!macro customInstall
  WriteRegStr HKCU "Software\Classes\Directory\shell\Bitig" "" "Open in Bitig Terminal"
  WriteRegStr HKCU "Software\Classes\Directory\shell\Bitig" "Icon" "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
  WriteRegStr HKCU "Software\Classes\Directory\shell\Bitig\command" "" "$\"$INSTDIR\${APP_EXECUTABLE_FILENAME}$\" $\"%V$\""

  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\Bitig" "" "Open in Bitig Terminal"
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\Bitig" "Icon" "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\Bitig\command" "" "$\"$INSTDIR\${APP_EXECUTABLE_FILENAME}$\" $\"%V$\""
!macroend

!macro customUnInstall
  DeleteRegKey HKCU "Software\Classes\Directory\shell\Bitig"
  DeleteRegKey HKCU "Software\Classes\Directory\Background\shell\Bitig"
!macroend
