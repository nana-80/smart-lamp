$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$python = Join-Path $repo '.tools/Scripts/python.exe'
if (-not (Test-Path -LiteralPath $python)) { $python = 'python' }
Write-Host 'Euphoria: prepare one NEW ESP32 for development testing'
Write-Host 'Run this only on the trusted computer that holds the manufacturer signing key.'
Write-Host 'Connect one blank ESP32 with a USB data cable.'
$apk = Read-Host 'Full path to the APK your tester will install'
$cert = Read-Host 'Full path to the matching manufacturer root certificate (PEM)'
$key = Read-Host 'Full path to its private signing key (keep this private)'
$generator = Read-Host 'Full path to ESP-IDF nvs_partition_gen.py'
foreach ($path in @($apk, $cert, $key, $generator)) {
  if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw 'A required file was not found. Check the paths and try again.' }
}
& $python (Join-Path $PSScriptRoot 'flash_new_device.py') --apk $apk --issuer-cert $cert --issuer-key $key --nvs-generator $generator --development-plaintext
if ($LASTEXITCODE -ne 0) { throw 'Provisioning did not complete. See the message above.' }
