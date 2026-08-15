Add-Type -AssemblyName System.Drawing

$pngPath = "C:\Users\hp202\.gemini\antigravity\brain\1b5768d2-c48f-4f39-9a0f-309bdfaea31c\nox_app_icon_1785694491662.png"
$icoPath = "$pwd\nox.ico"

if (Test-Path $pngPath) {
    # Load PNG using .NET System.Drawing
    $bmp = New-Object System.Drawing.Bitmap($pngPath)
    
    # Get standard Hicon handle
    $hIcon = $bmp.GetHicon()
    $icon = [System.Drawing.Icon]::FromHandle($hIcon)
    
    # Save as native Windows ICO
    $stream = New-Object System.IO.FileStream($icoPath, [System.IO.FileMode]::Create)
    $icon.Save($stream)
    $stream.Close()
    $bmp.Dispose()
    
    Write-Host "✓ Native Windows ICO successfully compiled at $icoPath"
    
    # Re-link the shortcut with the newly built native ICO
    $WshShell = New-Object -ComObject WScript.Shell
    $Shortcut = $WshShell.CreateShortcut("$pwd\NOX Dev Server.lnk")
    $Shortcut.TargetPath = "$pwd\start-dev.bat"
    $Shortcut.WorkingDirectory = "$pwd"
    $Shortcut.IconLocation = "$icoPath"
    $Shortcut.Save()
    
    Write-Host "✓ Windows shortcut recreated pointing to native ICO."
} else {
    Write-Error "Source PNG not found."
}
