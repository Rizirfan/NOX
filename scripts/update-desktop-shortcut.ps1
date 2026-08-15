$WshShell = New-Object -ComObject WScript.Shell
$desktop = [Environment]::GetFolderPath("Desktop")

# Update shortcut in Root folder
$ShortcutRoot = $WshShell.CreateShortcut("$pwd\NOX Launcher.lnk")
$ShortcutRoot.TargetPath = "$pwd\start-dev.bat"
$ShortcutRoot.WorkingDirectory = "$pwd"
$ShortcutRoot.IconLocation = "$pwd\nox.ico"
$ShortcutRoot.Save()

# Update shortcut on Desktop
$ShortcutDesk = $WshShell.CreateShortcut("$desktop\NOX Launcher.lnk")
$ShortcutDesk.TargetPath = "$pwd\start-dev.bat"
$ShortcutDesk.WorkingDirectory = "$pwd"
$ShortcutDesk.IconLocation = "$pwd\nox.ico"
$ShortcutDesk.Save()

Write-Host "Desktop shortcut and root shortcut updated successfully."
