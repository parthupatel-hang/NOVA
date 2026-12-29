$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$Backend = Join-Path $Root 'backend'
$Frontend = Join-Path $Root 'frontend'
$Agent = Join-Path $Root 'desktop_agent'
$BackendEnv = Join-Path $Backend '.env'
$AgentEnv = Join-Path $Agent '.env'
$Utf8NoBom = [System.Text.UTF8Encoding]::new($false)

function Set-NovaEnvValue([string]$Path, [string]$Name, [string]$Value) {
    $lines = @()
    if (Test-Path -LiteralPath $Path) {
        $lines = @(Get-Content -LiteralPath $Path -Encoding UTF8)
    }
    $pattern = '^\s*' + [regex]::Escape($Name) + '\s*='
    $found = $false
    $next = New-Object System.Collections.Generic.List[string]
    foreach ($line in $lines) {
        if ($line -match $pattern) {
            if (-not $found) { $next.Add("$Name=$Value"); $found = $true }
        } else {
            $next.Add([string]$line)
        }
    }
    if (-not $found) { $next.Add("$Name=$Value") }
    [System.IO.File]::WriteAllLines($Path, $next.ToArray(), $Utf8NoBom)
}

function Get-NovaEnvValue([string]$Path, [string]$Name) {
    if (-not (Test-Path -LiteralPath $Path)) { return '' }
    $pattern = '^\s*' + [regex]::Escape($Name) + '\s*=(.*)$'
    foreach ($line in Get-Content -LiteralPath $Path -Encoding UTF8) {
        if ($line -match $pattern) { return $Matches[1].Trim().Trim('"').Trim("'") }
    }
    return ''
}

function Test-NovaPort([int]$Port) {
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $async = $client.BeginConnect('127.0.0.1', $Port, $null, $null)
        $ok = $async.AsyncWaitHandle.WaitOne(300)
        if ($ok -and $client.Connected) { return $true }
        return $false
    } catch { return $false }
    finally { $client.Close() }
}

try {
    Write-Host ''
    Write-Host '==========================================' -ForegroundColor Cyan
    Write-Host ' NOVA - Your Personal AI System' -ForegroundColor Cyan
    Write-Host '==========================================' -ForegroundColor Cyan

    if (-not (Test-Path -LiteralPath $BackendEnv)) {
        throw 'backend\.env is missing. Run backend\SETUP_BACKEND.bat once and fill in your PostgreSQL and Gemini settings.'
    }
    if (-not (Test-Path -LiteralPath (Join-Path $Backend '.venv\Scripts\python.exe'))) {
        throw 'Backend Python environment is missing. Run backend\SETUP_BACKEND.bat first.'
    }
    if (-not (Test-Path -LiteralPath (Join-Path $Frontend 'package.json'))) {
        throw 'Frontend package.json was not found. The NOVA project folder is incomplete.'
    }

    # One shared, local-only token for the backend and desktop sidecar.
    $backendToken = Get-NovaEnvValue $BackendEnv 'NOVA_DESKTOP_AGENT_TOKEN'
    $agentToken = Get-NovaEnvValue $AgentEnv 'NOVA_DESKTOP_TOKEN'
    if ([string]::IsNullOrWhiteSpace($backendToken) -or $backendToken -ne $agentToken) {
        $sharedToken = ([guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N'))
        Set-NovaEnvValue $BackendEnv 'NOVA_DESKTOP_AGENT_TOKEN' $sharedToken
        Set-NovaEnvValue $AgentEnv 'NOVA_DESKTOP_TOKEN' $sharedToken
    }
    Set-NovaEnvValue $BackendEnv 'NOVA_DESKTOP_AGENT_URL' 'http://127.0.0.1:8765'
    Set-NovaEnvValue $AgentEnv 'NOVA_DESKTOP_CORS' 'http://127.0.0.1:5173,http://localhost:5173'

    # Keep the Bidi-compatible production Gemini Live model for the current Python SDK path.
    $liveModel = Get-NovaEnvValue $BackendEnv 'NOVA_GEMINI_LIVE_MODEL'
    if ([string]::IsNullOrWhiteSpace($liveModel) -or $liveModel -in @('gemini-3.8-live', 'gemini-4-live', 'models/gemini-3.8-live', 'models/gemini-4-live')) {
        Set-NovaEnvValue $BackendEnv 'NOVA_GEMINI_LIVE_MODEL' 'gemini-live-1'
    }
    if ([string]::IsNullOrWhiteSpace((Get-NovaEnvValue $BackendEnv 'NOVA_GEMINI_LIVE_VOICE'))) {
        Set-NovaEnvValue $BackendEnv 'NOVA_GEMINI_LIVE_VOICE' 'Charon'
    }
    $fallbackModels = Get-NovaEnvValue $BackendEnv 'NOVA_GEMINI_FALLBACK_MODELS'
    if ([string]::IsNullOrWhiteSpace($fallbackModels) -or $fallbackModels -match 'gemini-4-hydrogen') {
        Set-NovaEnvValue $BackendEnv 'NOVA_GEMINI_FALLBACK_MODELS' '["gemini-4-neon","gemini-helium","gemini-3.8-flash"]'
    }

    $BackendPython = Join-Path $Backend '.venv\Scripts\python.exe'
    Write-Host '[1/5] Checking backend dependencies...' -ForegroundColor Yellow
    $BackendCheck = Join-Path $Backend 'check_runtime.py'
    & $BackendPython $BackendCheck
    $backendCheckCode = $LASTEXITCODE
    if ($backendCheckCode -ne 0) {
        Write-Host 'Installing backend dependencies (including Gemini Live SDK)...' -ForegroundColor Yellow
        Push-Location $Backend
        & $BackendPython -m pip install --default-timeout=120 --retries 10 -r requirements.txt
        $installCode = $LASTEXITCODE
        Pop-Location
        if ($installCode -ne 0) { throw 'Backend dependency installation failed. Keep the terminal output and share it for diagnosis.' }

        Write-Host 'Verifying backend dependencies after installation...' -ForegroundColor Yellow
        & $BackendPython $BackendCheck
        $backendCheckCode = $LASTEXITCODE
        if ($backendCheckCode -ne 0) { throw 'Backend dependencies are still incomplete after installation. Read the specific missing-module errors above.' }
    }

    Write-Host '[2/5] Checking local Desktop Agent...' -ForegroundColor Yellow
    $AgentPython = Join-Path $Agent '.venv\Scripts\python.exe'
    if (-not (Test-Path -LiteralPath $AgentPython)) {
        Push-Location $Agent
        & py -3.10 -m venv .venv
        $venvCode = $LASTEXITCODE
        Pop-Location
        if ($venvCode -ne 0) { throw 'Could not create the Desktop Agent Python 3.10 environment. Install Python 3.10.11 and try again.' }
    }
    $AgentCheck = Join-Path $Agent 'check_runtime.py'
    & $AgentPython $AgentCheck
    $agentCheckCode = $LASTEXITCODE
    if ($agentCheckCode -ne 0) {
        Write-Host 'Installing Desktop Agent dependencies...' -ForegroundColor Yellow
        Push-Location $Agent
        & $AgentPython -m pip install --default-timeout=120 --retries 10 -r requirements.txt
        $agentInstallCode = $LASTEXITCODE
        Pop-Location
        if ($agentInstallCode -ne 0) { throw 'Desktop Agent dependency installation failed.' }

        Write-Host 'Verifying Desktop Agent dependencies after installation...' -ForegroundColor Yellow
        & $AgentPython $AgentCheck
        $agentCheckCode = $LASTEXITCODE
        if ($agentCheckCode -ne 0) { throw 'Desktop Agent dependencies are still incomplete after installation. Read the specific import errors above.' }
    }

    Write-Host '[3/5] Checking frontend dependencies...' -ForegroundColor Yellow
    if (-not (Test-Path -LiteralPath (Join-Path $Frontend 'node_modules'))) {
        Push-Location $Frontend
        & npm install --no-audit --no-fund
        $npmCode = $LASTEXITCODE
        Pop-Location
        if ($npmCode -ne 0) { throw 'Frontend npm install failed. Check the npm output above.' }
    }

    Write-Host '[4/5] Starting local services...' -ForegroundColor Yellow
    foreach ($port in @(8765, 8000, 5173)) {
        if (Test-NovaPort $port) {
            throw "Port $port is already in use. Close all old NOVA Desktop Agent, Backend, and Frontend windows, then run START_NOVA.bat again. NOVA will not silently reuse stale processes."
        }
    }

    $agentCommand = "cd /d `"$Agent`" && `"$AgentPython`" -m uvicorn nova_desktop_agent.main:app --host 127.0.0.1 --port 8765"
    Start-Process -FilePath 'cmd.exe' -ArgumentList @('/k', $agentCommand) -WorkingDirectory $Agent

    $backendCommand = "cd /d `"$Backend`" && `"$BackendPython`" -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000"
    Start-Process -FilePath 'cmd.exe' -ArgumentList @('/k', $backendCommand) -WorkingDirectory $Backend

    $frontendCommand = "cd /d `"$Frontend`" && npm run dev -- --host 127.0.0.1"
    Start-Process -FilePath 'cmd.exe' -ArgumentList @('/k', $frontendCommand) -WorkingDirectory $Frontend

    Write-Host '[5/5] NOVA startup commands launched.' -ForegroundColor Green
    Start-Sleep -Seconds 3
    Start-Process 'http://127.0.0.1:5173'
    Write-Host ''
    Write-Host 'Keep the NOVA Backend, Desktop Agent, and Frontend windows open.' -ForegroundColor Green
    Write-Host 'For browser page-reading/tab automation, run INSTALL_BROWSER_AUTOMATION.bat once.' -ForegroundColor Yellow
    Write-Host 'Gemini Live voice uses Charon when your Gemini API key has Live API access.' -ForegroundColor Cyan
} catch {
    Write-Host ''
    Write-Host 'NOVA could not start:' -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
