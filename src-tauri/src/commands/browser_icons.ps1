Add-Type -AssemblyName System.Drawing
$icons = @{}
$names = @{
    'Brave' = 'brave.exe'
    'Firefox' = 'firefox.exe'
    'Microsoft Edge' = 'msedge.exe'
    'Google Chrome' = 'chrome.exe'
    'Opera' = 'opera.exe'
    'Vivaldi' = 'vivaldi.exe'
    'Chromium' = 'chrome.exe'
}
foreach ($name in $names.Keys) {
    $exe = $names[$name]
    foreach ($root in 'HKCU:\Software','HKLM:\Software','HKLM:\Software\WOW6432Node') {
        $key = Get-Item -LiteralPath "$root\Microsoft\Windows\CurrentVersion\App Paths\$exe" -ErrorAction SilentlyContinue
        if (!$key) { continue }
        $path = ([string]$key.GetValue('')).Trim('"')
        if ($path -notmatch '^[A-Za-z]:\\' -or [IO.Path]::GetFileName($path) -ne $exe) { continue }
        if ($exe -eq 'chrome.exe' -and $path -notlike "*\$name\*" -and !($name -eq 'Google Chrome' -and $path -like '*\Google\Chrome\*')) { continue }
        $icon = $bitmap = $stream = $null
        try {
            $icon = [Drawing.Icon]::ExtractAssociatedIcon($path)
            $bitmap = $icon.ToBitmap()
            $stream = [IO.MemoryStream]::new()
            $bitmap.Save($stream, [Drawing.Imaging.ImageFormat]::Png)
            $icons[$name] = 'data:image/png;base64,' + [Convert]::ToBase64String($stream.ToArray())
            break
        } catch { continue } finally {
            if ($stream) { $stream.Dispose() }
            if ($bitmap) { $bitmap.Dispose() }
            if ($icon) { $icon.Dispose() }
        }
    }
}
ConvertTo-Json -InputObject $icons -Compress
