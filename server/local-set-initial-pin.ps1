$ErrorActionPreference = 'Stop'
$node = Join-Path $env:ProgramFiles 'nodejs\node.exe'
if (-not (Test-Path -LiteralPath $node)) {
    throw 'Node.js não encontrado em Program Files.'
}
$securePin = Read-Host 'Digite a senha inicial de quatro números' -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePin)
try {
    $plainPin = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    $plainPin | & $node (Join-Path $PSScriptRoot 'local-set-initial-pin.js')
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    $plainPin = $null
    $securePin.Dispose()
}
