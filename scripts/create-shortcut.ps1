$WshShell = New-Object -ComObject WScript.Shell
$ShortcutName = "NOX Dev Server.lnk"
$Shortcut = $WshShell.CreateShortcut("$pwd\$ShortcutName")
$Shortcut.TargetPath = "$pwd\start-dev.bat"
$Shortcut.WorkingDirectory = "$pwd"
$Shortcut.IconLocation = "$pwd\nox.ico"
$Shortcut.Save()
Write-Host "Shortcut created successfully."
