param([switch]$SkipZip, [string]$Version = '1.0.0')
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$native = Join-Path $root 'native'
$out = Join-Path $native 'build\app'
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$wpf = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\WPF"
$framework = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"
$sdk = Join-Path $native 'sdk\package'
if (!(Test-Path $csc)) { throw '.NET Framework C# compiler was not found.' }
if (Test-Path $out) { Remove-Item $out -Recurse -Force }
New-Item $out -ItemType Directory -Force | Out-Null
New-Item (Join-Path $out 'content') -ItemType Directory -Force | Out-Null
& python (Join-Path $native 'src\make_icon.py') | Out-Null
$hardware = Join-Path $native 'hardware'
$references = @(
  (Join-Path $framework 'System.dll'),
  (Join-Path $framework 'System.Core.dll'),
  (Join-Path $framework 'System.Drawing.dll'),
  (Join-Path $framework 'System.Windows.Forms.dll'),
  (Join-Path $framework 'System.Web.Extensions.dll'),
  (Join-Path $framework 'System.Xaml.dll'),
  (Join-Path $wpf 'PresentationCore.dll'),
  (Join-Path $wpf 'PresentationFramework.dll'),
  (Join-Path $wpf 'WindowsBase.dll'),
  (Join-Path $sdk 'lib\net462\Microsoft.Web.WebView2.Core.dll'),
  (Join-Path $sdk 'lib\net462\Microsoft.Web.WebView2.Wpf.dll'),
  (Join-Path $hardware 'package\lib\net472\LibreHardwareMonitorLib.dll'),
  (Join-Path $framework 'System.Management.dll'),
  (Join-Path $framework 'System.Net.Http.dll'),
  (Join-Path $framework 'System.Runtime.dll'),
  (Join-Path $framework 'System.Runtime.WindowsRuntime.dll'),
  (Join-Path $native 'media-sdk\ref\netstandard2.0\Windows.WinMD'),
  (Join-Path $native 'media-sdk\ref\netstandard2.0\Windows.Foundation.FoundationContract.winmd'),
  (Join-Path $native 'media-sdk\ref\netstandard2.0\Windows.Foundation.UniversalApiContract.winmd'),
  (Join-Path $hardware 'hidsharp.2.1.0\lib\netstandard2.0\HidSharp.dll')
)
$cscArgs = @('/nologo','/target:winexe','/platform:x64','/langversion:5','/optimize+')
$cscArgs += '/win32manifest:' + (Join-Path $native 'src\app.manifest')
$cscArgs += '/win32icon:' + (Join-Path $native 'src\baros.ico')
$cscArgs += '/out:' + (Join-Path $out 'BAROS.exe')
$cscArgs += $references | ForEach-Object { '/reference:' + $_ }
$cscArgs += (Join-Path $native 'src\App.cs')
$cscArgs += (Join-Path $native 'src\MainWindow.cs')
$cscArgs += (Join-Path $native 'src\DirectoryWindow.cs')
$cscArgs += (Join-Path $native 'src\DesktopCapture.cs')
$cscArgs += (Join-Path $native 'src\SystemMonitor.cs')
$cscArgs += (Join-Path $native 'src\LiveDataService.cs')
$cscArgs += (Join-Path $native 'src\ProductivityService.cs')
$cscArgs += (Join-Path $native 'src\MediaService.cs')
$cscArgs += (Join-Path $native 'src\WindowsIntegration.cs')
& $csc $cscArgs
if ($LASTEXITCODE -ne 0) { throw "C# compilation failed: $LASTEXITCODE" }
Copy-Item (Join-Path $sdk 'lib\net462\Microsoft.Web.WebView2.Core.dll') $out
Copy-Item (Join-Path $sdk 'lib\net462\Microsoft.Web.WebView2.Wpf.dll') $out
Copy-Item (Join-Path $sdk 'runtimes\win-x64\native\WebView2Loader.dll') $out
Copy-Item (Join-Path $hardware 'package\lib\net472\LibreHardwareMonitorLib.dll') $out
Copy-Item (Join-Path $hardware 'system.management.9.0.0\lib\netstandard2.0\System.Management.dll') $out
Copy-Item (Join-Path $hardware 'hidsharp.2.1.0\lib\netstandard2.0\HidSharp.dll') $out
Copy-Item (Join-Path $root 'index.html') (Join-Path $out 'content')
Copy-Item (Join-Path $root 'assets') (Join-Path $out 'content') -Recurse
Copy-Item (Join-Path $root 'data') (Join-Path $out 'content') -Recurse
[IO.File]::WriteAllText((Join-Path $out 'version.txt'), $Version + "`n")
$license = Join-Path $sdk 'LICENSE.txt'
if (Test-Path $license) { Copy-Item $license (Join-Path $out 'WebView2-LICENSE.txt') }
$managementLicense = Join-Path $hardware 'system.management.9.0.0\LICENSE.TXT'
if (Test-Path $managementLicense) { Copy-Item $managementLicense (Join-Path $out 'SystemManagement-LICENSE.txt') }
$hardwareLicense = Join-Path $hardware 'LibreHardwareMonitor-LICENSE.txt'
if (Test-Path $hardwareLicense) { Copy-Item $hardwareLicense $out }
if (!$SkipZip) {
  $zip = Join-Path $native "build\BAROS-$Version-win64.zip"
  if (Test-Path $zip) { Remove-Item $zip -Force }
  Compress-Archive -Path (Join-Path $out '*') -DestinationPath $zip -CompressionLevel Optimal
}
Write-Output "Built: $out"
