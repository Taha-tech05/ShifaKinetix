# Starts the app for Expo Go with the settings of the "demo" profile in eas.json (T19). Demo only, not for real patients.
# eas.json settings apply only to builds on Expo's servers, so this script sets them in the terminal: one list for both.
# Every other EXPO_PUBLIC_ variable left in this terminal is removed first, so no developer switch stays on.
#
#   .\scripts\start-demo.ps1
#   -ApiUrl http://192.168.1.20:8000   the laptop server's address inside the app (docs/demo-apk.md)
#   -PainTrace   turns the pain trace ON. Only for the phone check of ZD-S7 condition 6 (docs/demo-flow-record.md).
#   -CheckOnly   prints the settings without starting.
param(
    [string]$ApiUrl,
    [switch]$PainTrace,
    [switch]$CheckOnly
)
$ErrorActionPreference = 'Stop'
$mobile = Split-Path -Parent $PSScriptRoot

$demo = (Get-Content -Raw -Encoding UTF8 (Join-Path $mobile 'eas.json') | ConvertFrom-Json).build.demo
if (-not $demo.env) { throw 'eas.json has no build.demo.env.' }

# Expo also reads .env files, which would add settings this script cannot see.
$envFiles = @(Get-ChildItem -Path $mobile -Filter '.env*' -File -Force | Where-Object { $_.Name -ne '.env.example' })
if ($envFiles.Count -gt 0) { throw "Move these files away before a demo run: $($envFiles.Name -join ', ')" }

Get-ChildItem env: | Where-Object { $_.Name -like 'EXPO_PUBLIC_*' } | ForEach-Object { Remove-Item "env:$($_.Name)" }
foreach ($setting in $demo.env.PSObject.Properties) { Set-Item "env:$($setting.Name)" $setting.Value }
if ($ApiUrl) { $env:EXPO_PUBLIC_API_URL = $ApiUrl }
if ($PainTrace) { $env:EXPO_PUBLIC_PAIN_TRACE = '1' }

Get-ChildItem env: | Where-Object { $_.Name -like 'EXPO_PUBLIC_*' } | Sort-Object Name | ForEach-Object { "  $($_.Name)=$($_.Value)" }
if ($CheckOnly) { 'Check only: nothing was started.'; return }

Push-Location $mobile
# --clear: settings are written into the bundle, so a cached bundle could keep the old ones
try { & npx expo start --go --clear } finally { Pop-Location }
