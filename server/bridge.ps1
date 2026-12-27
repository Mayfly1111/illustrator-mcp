# Windows PowerShell 5.1. The fixed bridge receives validated JSX on standard input.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$progId = 'Illustrator.Application'
function Send-BridgeResult([object]$value) {
    [Console]::Out.Write(($value | ConvertTo-Json -Compress -Depth 6))
}
try {
    $payload = [Console]::In.ReadToEnd() | ConvertFrom-Json
    $status = [ordered]@{
        registered = $null -ne [type]::GetTypeFromProgID($progId)
        installedVersion = $null
        running = @(Get-Process -Name 'Illustrator' -ErrorAction SilentlyContinue).Count -gt 0
        connected = $false
    }
    $key = Get-Item -LiteralPath 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\Illustrator.exe' -ErrorAction SilentlyContinue
    if ($key) {
        $exe = $key.GetValue('')
        if ($exe -and (Test-Path -LiteralPath $exe -PathType Leaf)) {
            $status.installedVersion = (Get-Item -LiteralPath $exe).VersionInfo.ProductVersion
        }
    }
    if ($payload.operation -eq 'status' -and !$status.running) {
        Send-BridgeResult @{ok=$true; result=$status}
        exit 0
    }
    if (!$status.registered) { throw 'Illustrator COM registration is missing.' }
    if (!$status.running -and $payload.operation -ne 'launch') {
        throw 'Illustrator is not open. Start Illustrator first or request illustrator_launch.'
    }
    try {
        $ai = [Runtime.InteropServices.Marshal]::GetActiveObject($progId)
    } catch {
        # A running Illustrator may expose a class factory without an object in the ROT.
        if ($payload.operation -eq 'status') {
            $status.note = 'Process found, no accessible running COM object. Try illustrator_launch to attach.'
            $status.hresult = ('0x' + $_.Exception.GetBaseException().HResult.ToString('X8'))
            Send-BridgeResult @{ok=$true; result=$status}
            exit 0
        }
        if ($payload.operation -ne 'launch' -and !(Get-Process -Name 'Illustrator' -ErrorAction SilentlyContinue)) {
            throw 'Illustrator closed before the request could attach.'
        }
        $ai = New-Object -ComObject $progId
    }
    if ($payload.operation -eq 'status' -or $payload.operation -eq 'launch') {
        $status.version = [string]$ai.Version
        $status.documents = [int]$ai.Documents.Count
        $status.running = $true
        $status.connected = $true
        Send-BridgeResult @{ok=$true; result=$status}
        exit 0
    }
    $source = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($payload.jsx))
    $answer = $ai.DoJavaScript($source)
    [Console]::Out.Write([string]$answer)
} catch {
    $reason = $_.Exception.GetBaseException()
    Send-BridgeResult @{ok=$false; error=$reason.Message; hresult=('0x' + $reason.HResult.ToString('X8'))}
}
