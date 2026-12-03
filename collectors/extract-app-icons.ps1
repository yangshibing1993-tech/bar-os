param(
  [Parameter(Mandatory = $true)][string]$ConfigPath,
  [Parameter(Mandatory = $true)][string]$OutputDirectory,
  [Parameter(Mandatory = $true)][string]$TempDirectory
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class BarosIconExtractor {
  [DllImport("User32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  public static extern uint PrivateExtractIcons(string file, int index, int width, int height, IntPtr[] handles, IntPtr[] ids, uint count, uint flags);
  [DllImport("User32.dll", SetLastError = true)]
  public static extern bool DestroyIcon(IntPtr handle);
}
'@

New-Item -ItemType Directory -Force -Path $OutputDirectory, $TempDirectory | Out-Null
$config = Get-Content -Raw -Encoding UTF8 $ConfigPath | ConvertFrom-Json
$results = @()

foreach ($property in $config.PSObject.Properties) {
  $id = $property.Name
  $app = $property.Value
  $source = [Environment]::ExpandEnvironmentVariables([string]$app.executablePath)
  $copy = Join-Path $TempDirectory ($id + '.exe')
  $output = Join-Path $OutputDirectory ($id + '.png')
  $handle = [IntPtr]::Zero
  $bitmap = $null
  $icon = $null
  $result = [pscustomobject]@{ id = $id; name = $app.name; processName = $app.processName; executablePath = $source; ok = $false; icon = $null; width = 0; height = 0; error = $null }

  try {
    if (-not (Test-Path -LiteralPath $source -PathType Leaf)) { throw 'Executable not found' }
    Copy-Item -LiteralPath $source -Destination $copy -Force
    $extracted = $false
    foreach ($size in @(256, 128, 64, 48, 32)) {
      $handles = New-Object 'IntPtr[]' 1
      $ids = New-Object 'IntPtr[]' 1
      $count = [BarosIconExtractor]::PrivateExtractIcons($copy, 0, $size, $size, $handles, $ids, 1, 0)
      if ($count -gt 0 -and $handles[0] -ne [IntPtr]::Zero) {
        $handle = $handles[0]
        $icon = [System.Drawing.Icon]::FromHandle($handle)
        $bitmap = $icon.ToBitmap()
        $bitmap.Save($output, [System.Drawing.Imaging.ImageFormat]::Png)
        $result.width = $bitmap.Width
        $result.height = $bitmap.Height
        $extracted = $true
        break
      }
    }
    if (-not $extracted) {
      $icon = [System.Drawing.Icon]::ExtractAssociatedIcon($copy)
      if ($null -eq $icon) { throw 'No icon resource found' }
      $bitmap = $icon.ToBitmap()
      $bitmap.Save($output, [System.Drawing.Imaging.ImageFormat]::Png)
      $result.width = $bitmap.Width
      $result.height = $bitmap.Height
    }
    $result.ok = $true
    $result.icon = 'assets/icons/' + $id + '.png'
  } catch {
    $result.error = $_.Exception.Message
  } finally {
    if ($bitmap) { $bitmap.Dispose() }
    if ($icon) { $icon.Dispose() }
    if ($handle -ne [IntPtr]::Zero) { [BarosIconExtractor]::DestroyIcon($handle) | Out-Null }
    if (Test-Path -LiteralPath $copy) { Remove-Item -LiteralPath $copy -Force }
  }
  $results += $result
}

if (Test-Path -LiteralPath $TempDirectory) { Remove-Item -LiteralPath $TempDirectory -Recurse -Force }
$results | ConvertTo-Json -Depth 4 -Compress
