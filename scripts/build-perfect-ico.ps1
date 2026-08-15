Add-Type -AssemblyName System.Drawing

$srcPng = "C:\Users\hp202\.gemini\antigravity\brain\1b5768d2-c48f-4f39-9a0f-309bdfaea31c\media__1785695521700.png"
$destPng = "$pwd\client\public\nox-logo.png"

# Changing the filename to bypass Windows Explorer Icon Cache
$icoPath = "$pwd\nox_brand.ico"

if (Test-Path $srcPng) {
    Write-Host "Resizing and copying uploaded PNG to client public assets as 256x256..."
    $srcBmp = New-Object System.Drawing.Bitmap($srcPng)
    $destBmp = New-Object System.Drawing.Bitmap(256, 256)
    $g = [System.Drawing.Graphics]::FromImage($destBmp)
    
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.DrawImage($srcBmp, 0, 0, 256, 256)
    $g.Dispose()
    
    # Save the 256x256 PNG directly to client assets
    $destBmp.Save($destPng, [System.Drawing.Imaging.ImageFormat]::Png)
    $destBmp.Dispose()
    $srcBmp.Dispose()
    
    # Read the 256x256 PNG bytes to build ICO
    $pngBytes = [System.IO.File]::ReadAllBytes($destPng)
    
    $icoBytes = New-Object Byte[] (22 + $pngBytes.Length)
    $icoBytes[0] = 0; $icoBytes[1] = 0;
    $icoBytes[2] = 1; $icoBytes[3] = 0;
    $icoBytes[4] = 1; $icoBytes[5] = 0;
    
    $icoBytes[6] = 0;
    $icoBytes[7] = 0;
    $icoBytes[8] = 0;
    $icoBytes[9] = 0;
    $icoBytes[10] = 1; $icoBytes[11] = 0;
    $icoBytes[12] = 32; $icoBytes[13] = 0;
    
    $size = $pngBytes.Length
    $icoBytes[14] = $size -band 0xff
    $icoBytes[15] = ($size -shr 8) -band 0xff
    $icoBytes[16] = ($size -shr 16) -band 0xff
    $icoBytes[17] = ($size -shr 24) -band 0xff
    
    $icoBytes[18] = 0x16
    $icoBytes[19] = 0
    $icoBytes[20] = 0
    $icoBytes[21] = 0
    
    [System.Array]::Copy($pngBytes, 0, $icoBytes, 22, $pngBytes.Length)
    
    [System.IO.File]::WriteAllBytes($icoPath, $icoBytes)
    
    # Update shortcuts with the new filename
    $WshShell = New-Object -ComObject WScript.Shell
    $desktop = [Environment]::GetFolderPath("Desktop")
    
    $ShortcutRoot = $WshShell.CreateShortcut("$pwd\NOX Launcher.lnk")
    $ShortcutRoot.TargetPath = "$pwd\start-dev.bat"
    $ShortcutRoot.WorkingDirectory = "$pwd"
    $ShortcutRoot.IconLocation = "$icoPath"
    $ShortcutRoot.Save()
    
    $ShortcutDesk = $WshShell.CreateShortcut("$desktop\NOX Launcher.lnk")
    $ShortcutDesk.TargetPath = "$pwd\start-dev.bat"
    $ShortcutDesk.WorkingDirectory = "$pwd"
    $ShortcutDesk.IconLocation = "$icoPath"
    $ShortcutDesk.Save()
    
    Write-Host "Success: Branded 256x256 Windows Icon created as nox_brand.ico and shortcut updated."
} else {
    Write-Host "Error: Source PNG not found."
}
