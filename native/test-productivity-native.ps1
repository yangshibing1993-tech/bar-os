$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$app = Join-Path $root 'native\build\app'
$exe = Join-Path $app 'BAROS.exe'
$fixture = Join-Path $root 'previews\native-productivity-fixture'
$reportDirectory = Join-Path $root 'previews\productivity-cards'
$userData = Join-Path $app 'userdata'
$process = $null
New-Item $reportDirectory -ItemType Directory -Force | Out-Null
if (Test-Path $fixture) { Remove-Item $fixture -Recurse -Force }
New-Item $fixture -ItemType Directory -Force | Out-Null
Copy-Item (Join-Path $root 'assets\liquid-displacement.jpg') (Join-Path $fixture 'frame_0001.jpg')
(Get-Item (Join-Path $fixture 'frame_0001.jpg')).LastWriteTime = Get-Date
Set-Content -Path (Join-Path $fixture 'frame_0002.exr') -Value 'EXR metadata-only fixture' -Encoding UTF8
New-Item $userData -ItemType Directory -Force | Out-Null
$state = @{
  version = 1
  date = (Get-Date).ToString('yyyy-MM-dd')
  apps = @{}
  projects = @{}
  mouse = @{ distancePx = 0; leftClicks = 0; rightClicks = 0 }
  render = @{ directory = $fixture }
}
$state | ConvertTo-Json -Depth 5 | Set-Content -Path (Join-Path $userData 'productivity-state.json') -Encoding UTF8
try {
  $process = Start-Process -FilePath $exe -ArgumentList '--debug','--width=1280','--height=360','--theme=classic' -PassThru
  Start-Sleep -Seconds 9
  Copy-Item (Join-Path $root 'assets\liquid-displacement.jpg') (Join-Path $fixture 'frame_0003.jpg')
  (Get-Item (Join-Path $fixture 'frame_0003.jpg')).LastWriteTime = Get-Date
  Start-Sleep -Seconds 6
  $snapshotPath = Join-Path $userData 'native-productivity.json'
  if (!(Test-Path $snapshotPath)) { throw 'Native productivity snapshot was not created.' }
  $snapshot = Get-Content $snapshotPath -Raw -Encoding UTF8 | ConvertFrom-Json
  $checks = [ordered]@{
    nativeSource = $snapshot.source -eq 'native'
    currentShape = $null -ne $snapshot.current -and $null -ne $snapshot.current.tracking
    mouseShape = $null -ne $snapshot.mouse -and $null -ne $snapshot.mouse.distancePx -and $snapshot.mouse.sampleHz -eq 30
    configured = $snapshot.render.configured -eq $true
    watcherAddedFile = $snapshot.render.fileCount -ge 3 -and $snapshot.render.todayCount -ge 3
    latestFile = $snapshot.render.latest.name -eq 'frame_0003.jpg'
    thumbnail = ([string]$snapshot.render.latest.thumbnail).StartsWith('data:image/jpeg;base64,')
    noFakeProgress = $null -eq $snapshot.render.progress
  }
  $ok = ($checks.Values | Where-Object { $_ -ne $true }).Count -eq 0
  $report = [ordered]@{ ok = $ok; checks = $checks; snapshot = $snapshot }
  $report | ConvertTo-Json -Depth 8 | Set-Content -Path (Join-Path $reportDirectory 'native-report.json') -Encoding UTF8
  $report | ConvertTo-Json -Depth 4
  if (!$ok) { exit 1 }
}
finally {
  if ($process -ne $null -and !$process.HasExited) { Stop-Process -Id $process.Id -Force }
}
