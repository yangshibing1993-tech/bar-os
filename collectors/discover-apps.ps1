$ErrorActionPreference = 'SilentlyContinue'
$pattern = 'Kimi|Cursor|Blender|Tabbit|WeChat|Weixin|微信|WXWork|企业微信|QQMusic|QQ 音乐|explorer'
$rows = @()

foreach ($root in @('HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths', 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\App Paths', 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths')) {
  if (Test-Path $root) {
    foreach ($key in Get-ChildItem $root) {
      if ($key.PSChildName -match $pattern) {
        $value = (Get-ItemProperty $key.PSPath).'(default)'
        if (-not $value) { $value = (Get-Item $key.PSPath).GetValue('') }
        if ($value) { $rows += [pscustomobject]@{ Kind = 'AppPath'; Name = $key.PSChildName; Path = $value } }
      }
    }
  }
}

foreach ($root in @('HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall', 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall', 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall')) {
  if (Test-Path $root) {
    foreach ($key in Get-ChildItem $root) {
      $app = Get-ItemProperty $key.PSPath
      if ($app.DisplayName -match $pattern) {
        $rows += [pscustomobject]@{ Kind = 'Uninstall'; Name = $app.DisplayName; Path = $app.DisplayIcon; InstallLocation = $app.InstallLocation }
      }
    }
  }
}

$shell = New-Object -ComObject WScript.Shell
$shortcutRoots = @(
  "$env:APPDATA\Microsoft\Windows\Start Menu\Programs",
  "$env:ProgramData\Microsoft\Windows\Start Menu\Programs",
  "$env:USERPROFILE\Desktop",
  "$env:PUBLIC\Desktop"
)
foreach ($root in $shortcutRoots | Select-Object -Unique) {
  if (Test-Path $root) {
    foreach ($link in Get-ChildItem $root -Recurse -Filter '*.lnk') {
      if ($link.BaseName -match $pattern) {
        $shortcut = $shell.CreateShortcut($link.FullName)
        $rows += [pscustomobject]@{ Kind = 'Shortcut'; Name = $link.BaseName; Path = $shortcut.TargetPath; IconLocation = $shortcut.IconLocation; Link = $link.FullName }
      }
    }
  }
}

$rows | ConvertTo-Json -Depth 4
