param([string]$Command = '')
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$native = Join-Path $root 'native'
$framework = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"
$csc = Join-Path $framework 'csc.exe'
$out = Join-Path $native 'build\MediaProbe.exe'
$references = @(
  (Join-Path $framework 'System.dll'),
  (Join-Path $framework 'System.Core.dll'),
  (Join-Path $framework 'System.Net.Http.dll'),
  (Join-Path $framework 'System.Web.Extensions.dll'),
  (Join-Path $framework 'System.Runtime.dll'),
  (Join-Path $framework 'System.Runtime.WindowsRuntime.dll'),
  (Join-Path $native 'media-sdk\ref\netstandard2.0\Windows.WinMD'),
  (Join-Path $native 'media-sdk\ref\netstandard2.0\Windows.Foundation.FoundationContract.winmd'),
  (Join-Path $native 'media-sdk\ref\netstandard2.0\Windows.Foundation.UniversalApiContract.winmd')
)
$arguments = @('/nologo','/target:exe','/platform:x64','/langversion:5',('/out:' + $out))
$arguments += $references | ForEach-Object { '/reference:' + $_ }
$arguments += (Join-Path $native 'src\MediaService.cs')
$arguments += (Join-Path $native 'tests\MediaProbe.cs')
& $csc $arguments
if ($LASTEXITCODE -ne 0) { throw "Media probe compilation failed: $LASTEXITCODE" }
if ($Command) { & $out $Command } else { & $out }
if ($LASTEXITCODE -ne 0) { throw "Media probe failed: $LASTEXITCODE" }
