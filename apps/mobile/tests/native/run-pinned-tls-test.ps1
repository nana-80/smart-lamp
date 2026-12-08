param([string]$JdkHome = $env:JAVA_HOME)
$ErrorActionPreference = 'Stop'
if (-not $JdkHome) { throw 'Set JAVA_HOME or pass -JdkHome to a JDK with java, javac and keytool.' }
$bin = Join-Path $JdkHome 'bin'
$java = Join-Path $bin 'java.exe'
$javac = Join-Path $bin 'javac.exe'
$keytool = Join-Path $bin 'keytool.exe'
foreach ($tool in @($java,$javac,$keytool)) { if (-not (Test-Path -LiteralPath $tool -PathType Leaf)) { throw "Missing JDK tool: $tool" } }
$mobile = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$dir = Join-Path $tempRoot ('euphoria-tls-test-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $dir | Out-Null
try {
  foreach ($name in @('first','second')) {
    & $keytool -genkeypair -alias lamp -keyalg EC -groupname secp256r1 -dname 'CN=localhost' -ext 'SAN=dns:localhost' -validity 1 -storetype PKCS12 -keystore (Join-Path $dir "$name.p12") -storepass test-only -keypass test-only -noprompt
    if ($LASTEXITCODE -ne 0) { throw 'Could not generate throwaway identity' }
  }
  & $javac -d $dir (Join-Path $mobile 'android\app\src\main\java\com\euphoria\app\security\PinnedDeviceTls.java') (Join-Path $mobile 'android\app\src\main\java\com\euphoria\app\security\VerifiedDeviceHttp.java') (Join-Path $PSScriptRoot 'PinnedDeviceTlsTest.java') (Join-Path $PSScriptRoot 'VerifiedDeviceHttpTest.java')
  if ($LASTEXITCODE -ne 0) { throw 'Could not compile TLS test' }
  & $java -cp $dir PinnedDeviceTlsTest (Join-Path $dir 'first.p12') (Join-Path $dir 'second.p12')
  if ($LASTEXITCODE -ne 0) { throw 'TLS test failed' }
  & $java -cp $dir VerifiedDeviceHttpTest (Join-Path $dir 'first.p12')
  if ($LASTEXITCODE -ne 0) { throw 'Verified HTTP test failed' }
} finally {
  $resolved = [IO.Path]::GetFullPath($dir)
  if (-not $resolved.StartsWith($tempRoot, [StringComparison]::OrdinalIgnoreCase) -or
      -not (Split-Path -Leaf $resolved).StartsWith('euphoria-tls-test-')) { throw 'Refusing to remove unexpected path' }
  if (Test-Path -LiteralPath $resolved) { Remove-Item -LiteralPath $resolved -Recurse -Force }
}
