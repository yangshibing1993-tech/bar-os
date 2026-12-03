$ErrorActionPreference = 'Stop'
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path $csc)) {
  $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'
}
if (-not (Test-Path $csc)) {
  throw '找不到 .NET Framework 4.x 的 csc.exe'
}
& $csc /nologo /target:exe /platform:anycpu /out:"$PSScriptRoot\HidProbe.exe" "$PSScriptRoot\HidProbe.cs"
if ($LASTEXITCODE -ne 0) { throw "编译失败，退出码 $LASTEXITCODE" }
Write-Host "已生成 $PSScriptRoot\HidProbe.exe"
