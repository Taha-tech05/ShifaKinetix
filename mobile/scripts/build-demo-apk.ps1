# Builds the demo APK on this laptop with the settings of the "demo" profile in eas.json (T19). Demo only, not for real patients.
# eas.json settings apply only to builds on Expo's servers, so this script sets them for the local Gradle build: one list for both.
# Every other EXPO_PUBLIC_ variable left in this terminal is removed first, so no developer switch can get into the APK.
#
#   .\scripts\build-demo-apk.ps1 -ApiUrl http://192.168.1.20:8000
#   -PainTrace   turns the pain trace ON. Only for the phone check of ZD-S7 condition 6 (docs/demo-flow-record.md).
#   -CheckOnly   prints the settings and checks the android folder, without building.
param(
    [Parameter(Mandatory = $true)][string]$ApiUrl,
    [switch]$PainTrace,
    [switch]$CheckOnly
)
$ErrorActionPreference = 'Stop'
$mobile = Split-Path -Parent $PSScriptRoot

$demo = (Get-Content -Raw -Encoding UTF8 (Join-Path $mobile 'eas.json') | ConvertFrom-Json).build.demo
if (-not $demo.env) { throw 'eas.json has no build.demo.env.' }

Get-ChildItem env: | Where-Object { $_.Name -like 'EXPO_PUBLIC_*' } | ForEach-Object { Remove-Item "env:$($_.Name)" }
foreach ($setting in $demo.env.PSObject.Properties) { Set-Item "env:$($setting.Name)" $setting.Value }
$env:EXPO_PUBLIC_API_URL = $ApiUrl
if ($PainTrace) { $env:EXPO_PUBLIC_PAIN_TRACE = '1' }

# Metro also reads .env files, which would add settings this script cannot see.
$envFiles = @(Get-ChildItem -Path $mobile -Filter '.env*' -File -Force | Where-Object { $_.Name -ne '.env.example' })
if ($envFiles.Count -gt 0) { throw "Move these files away before a demo build: $($envFiles.Name -join ', ')" }

$manifest = Join-Path $mobile 'android\app\src\main\AndroidManifest.xml'
if (-not (Test-Path $manifest)) { throw 'No android folder. Run: npx expo prebuild -p android --no-install (see docs/demo-apk.md).' }
if (-not (Select-String -Path $manifest -SimpleMatch 'android:usesCleartextTraffic="true"' -Quiet)) {
    throw 'AndroidManifest.xml lacks android:usesCleartextTraffic="true": the APK could not reach the laptop server (docs/demo-apk.md).'
}

Get-ChildItem env: | Where-Object { $_.Name -like 'EXPO_PUBLIC_*' } | Sort-Object Name | ForEach-Object { "  $($_.Name)=$($_.Value)" }
if ($CheckOnly) { 'Check only: nothing was built.'; return }

if (-not $env:JAVA_HOME) { $env:JAVA_HOME = 'C:\Program Files\Java\jdk-21' }
if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk" }
Push-Location (Join-Path $mobile 'android')
try {
    & .\gradlew.bat assembleRelease '-PreactNativeArchitectures=arm64-v8a,x86_64'
    if ($LASTEXITCODE -ne 0) { throw "Gradle failed with exit code $LASTEXITCODE." }
} finally { Pop-Location }
$apk = Join-Path $mobile 'android\app\build\outputs\apk\release\app-release.apk'
if (-not (Test-Path $apk)) { throw 'Gradle reported success but there is no APK.' }
"APK: $apk"
