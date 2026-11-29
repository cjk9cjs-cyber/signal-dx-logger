!macro customHeader
  ; The directory page is already compiled in. Leaving this define set makes an
  ; update call WinShell::UninstAppUserModelId, which unpins the taskbar icon.
  !ifdef allowToChangeInstallationDirectory
    !undef allowToChangeInstallationDirectory
  !endif
!macroend
