#Requires -Version 5.1
[CmdletBinding()]
param(
    [ValidateSet('menu', 'full', 'start', 'stop', 'restart', 'migrate', 'seed', 'test', 'status', 'logs', 'reset', 'health')]
    [string]$Action = 'menu',

    [switch]$Yes
)

$ErrorActionPreference = 'Stop'

try {
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
    $OutputEncoding = [System.Text.Encoding]::UTF8
}
catch {
    # La codificación es solo cosmética; el script puede continuar.
}

$script:AutoConfirm = [bool]$Yes
$script:Interactive = $false
$script:Root = Split-Path -Parent $PSScriptRoot

function Write-Header {
    param([string]$Text)
    Write-Host ""
    Write-Host "============================================================" -ForegroundColor DarkYellow
    Write-Host " $Text" -ForegroundColor Yellow
    Write-Host "============================================================" -ForegroundColor DarkYellow
}

function Write-Step {
    param([string]$Text)
    Write-Host ""
    Write-Host ">> $Text" -ForegroundColor Cyan
}

function Write-Ok {
    param([string]$Text)
    Write-Host "[OK] $Text" -ForegroundColor Green
}

function Write-Warn {
    param([string]$Text)
    Write-Host "[AVISO] $Text" -ForegroundColor Yellow
}

function Write-Err {
    param([string]$Text)
    Write-Host "[ERROR] $Text" -ForegroundColor Red
}

function Confirm-Action {
    param(
        [string]$Message,
        [bool]$DefaultYes = $true
    )

    if ($script:AutoConfirm) {
        return $true
    }

    $hint = if ($DefaultYes) { '[S/n]' } else { '[s/N]' }
    $answer = Read-Host "$Message $hint"

    if ([string]::IsNullOrWhiteSpace($answer)) {
        return $DefaultYes
    }

    return $answer.Trim().ToLowerInvariant() -in @('s', 'si', 'sí', 'y', 'yes')
}

function Test-DockerDaemon {
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
        return $false
    }

    $null = & docker info --format '{{.ServerVersion}}' 2>$null
    return ($LASTEXITCODE -eq 0)
}

function Ensure-Docker {
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
        throw 'Docker no está instalado o no está en el PATH. Instala Docker Desktop y vuelve a intentarlo.'
    }

    $null = & docker compose version 2>$null
    if ($LASTEXITCODE -ne 0) {
        throw 'Docker Compose no está disponible. Actualiza Docker Desktop o instala el plugin Compose.'
    }

    if (Test-DockerDaemon) {
        return
    }

    $dockerDesktop = 'C:\Program Files\Docker\Docker\Docker Desktop.exe'

    if ($env:OS -eq 'Windows_NT' -and (Test-Path $dockerDesktop)) {
        Write-Warn 'Docker Desktop no está corriendo.'
        if (Confirm-Action -Message '¿Quieres iniciar Docker Desktop ahora?' -DefaultYes $true) {
            Start-Process -FilePath $dockerDesktop | Out-Null
            Write-Host 'Esperando a que Docker termine de iniciar' -NoNewline

            for ($attempt = 0; $attempt -lt 60; $attempt++) {
                Start-Sleep -Seconds 2
                if (Test-DockerDaemon) {
                    Write-Host ''
                    Write-Ok 'Docker está listo.'
                    return
                }
                Write-Host '.' -NoNewline
            }

            Write-Host ''
        }
    }

    throw 'Docker no está disponible. Inicia Docker Desktop y vuelve a intentarlo.'
}

function Invoke-Compose {
    param(
        [Parameter(Mandatory = $true)]
        [string[]]$ComposeArgs,
        [switch]$AllowFailure
    )

    $display = 'docker compose ' + ($ComposeArgs -join ' ')
    Write-Host "> $display" -ForegroundColor DarkGray
    & docker compose @ComposeArgs

    if (-not $AllowFailure -and $LASTEXITCODE -ne 0) {
        throw "El comando falló con código $LASTEXITCODE. Revisa la salida anterior."
    }
}

function Test-DatabaseInitialized {
    Invoke-Compose -ComposeArgs @('up', '-d', 'db', '--wait')

    $dbUser = ((& docker compose exec -T db printenv POSTGRES_USER 2>$null) -join '').Trim()
    $dbName = ((& docker compose exec -T db printenv POSTGRES_DB 2>$null) -join '').Trim()

    if (
        $LASTEXITCODE -ne 0 -or
        [string]::IsNullOrWhiteSpace($dbUser) -or
        [string]::IsNullOrWhiteSpace($dbName)
    ) {
        return $false
    }

    $result = & docker compose exec -T db psql -U $dbUser -d $dbName -tAc "SELECT to_regclass('public.pgmigrations') IS NOT NULL;" 2>$null

    if ($LASTEXITCODE -ne 0) {
        return $false
    }

    return (($result -join '').Trim() -eq 't')
}

function Invoke-HealthCheck {
    $js = "fetch('http://127.0.0.1:3000/health').then(async r => { const body = await r.text(); console.log(r.status, body); if (!r.ok) process.exit(1); }).catch(() => process.exit(1));"
    Invoke-Compose -ComposeArgs @('exec', '-T', 'backend', 'node', '-e', $js)
}

function Invoke-FullSetup {
    Ensure-Docker
    Write-Header 'Instalación completa en una PC nueva'

    if (-not (Confirm-Action -Message 'Se reconstruirá la imagen y se resembrarán los datos demo (el stock vuelve a 20). ¿Continuar?' -DefaultYes $true)) {
        Write-Warn 'Operación cancelada.'
        return
    }

    Write-Step 'Construyendo la imagen del backend'
    Invoke-Compose -ComposeArgs @('build')

    Write-Step 'Levantando PostgreSQL'
    Invoke-Compose -ComposeArgs @('up', '-d', 'db', '--wait')

    Write-Step 'Aplicando migraciones'
    Invoke-Compose -ComposeArgs @('run', '--rm', 'backend', 'npm', 'run', 'db:migrate')

    Write-Step 'Sembrando datos demo'
    Invoke-Compose -ComposeArgs @('run', '--rm', 'backend', 'npm', 'run', 'db:seed')

    Write-Step 'Levantando el backend'
    Invoke-Compose -ComposeArgs @('up', '-d', 'backend', '--wait')

    Write-Step 'Comprobando la conexión con PostgreSQL'
    Invoke-HealthCheck

    Write-Step 'Ejecutando pruebas'
    Invoke-Compose -ComposeArgs @('run', '--rm', 'backend', 'npm', 'test')

    Write-Ok 'Instalación completa terminada.'
    Write-Host ''
    Write-Host 'Cuentas demo (contraseña: panaderia_dev_only):' -ForegroundColor Yellow
    Write-Host '  admin@panaderia.local'
    Write-Host '  empleado@panaderia.local'
    Write-Host '  cocina@panaderia.local'
    Write-Host '  repartidor@panaderia.local'
    Write-Host '  cliente@panaderia.local'
    Write-Host ''
    Write-Host 'El acceso HTTP público llegará en la sesión 08 con Nginx.' -ForegroundColor DarkGray
}

function Invoke-Start {
    Ensure-Docker
    Write-Header 'Iniciar entorno'

    Write-Step 'Levantando servicios y construyendo si hace falta'
    Invoke-Compose -ComposeArgs @('up', '-d', '--build', '--wait')

    if (-not (Test-DatabaseInitialized)) {
        Write-Warn 'La base de datos no tiene migraciones aplicadas.'
        if (Confirm-Action -Message '¿Ejecutar la instalación completa ahora?' -DefaultYes $true) {
            Invoke-FullSetup
            return
        }
        Write-Warn 'El backend arrancó, pero las tablas de la aplicación todavía no existen.'
        return
    }

    Write-Step 'Comprobando la salud del backend'
    Invoke-HealthCheck
    Write-Ok 'Entorno iniciado y base de datos inicializada.'
}

function Invoke-Stop {
    Ensure-Docker
    Write-Header 'Detener entorno'
    Invoke-Compose -ComposeArgs @('down')
    Write-Ok 'Contenedores detenidos. Los datos del volumen se conservan.'
}

function Invoke-Restart {
    Ensure-Docker
    Write-Header 'Reconstruir y reiniciar el backend'
    Invoke-Compose -ComposeArgs @('build', 'backend')
    Invoke-Compose -ComposeArgs @('up', '-d', '--force-recreate', '--wait', 'backend')
    Invoke-HealthCheck
    Write-Ok 'Backend reconstruido y saludable.'
}

function Invoke-Migrate {
    Ensure-Docker
    Write-Header 'Aplicar migraciones'
    Invoke-Compose -ComposeArgs @('build', 'backend')
    Invoke-Compose -ComposeArgs @('up', '-d', 'db', '--wait')
    Invoke-Compose -ComposeArgs @('run', '--rm', 'backend', 'npm', 'run', 'db:migrate')
    Write-Ok 'Migraciones aplicadas.'
}

function Invoke-Seed {
    Ensure-Docker
    Write-Header 'Sembrar o restaurar datos demo'

    if (-not (Confirm-Action -Message 'El seed restablece stock, cuentas y configuración demo. ¿Continuar?' -DefaultYes $true)) {
        Write-Warn 'Operación cancelada.'
        return
    }

    Invoke-Compose -ComposeArgs @('build', 'backend')
    Invoke-Compose -ComposeArgs @('up', '-d', 'db', '--wait')
    Invoke-Compose -ComposeArgs @('run', '--rm', 'backend', 'npm', 'run', 'db:seed')
    Write-Ok 'Datos demo restaurados.'
}

function Invoke-Test {
    Ensure-Docker
    Write-Header 'Ejecutar pruebas'
    Invoke-Compose -ComposeArgs @('build', 'backend')
    Invoke-Compose -ComposeArgs @('up', '-d', 'db', '--wait')

    if (-not (Test-DatabaseInitialized)) {
        throw 'La base no está inicializada. Ejecuta primero la opción 1 (instalación completa).'
    }

    Invoke-Compose -ComposeArgs @('run', '--rm', 'backend', 'npm', 'test')
    Write-Ok 'Pruebas terminadas.'
}

function Invoke-Status {
    Ensure-Docker
    Write-Header 'Estado del entorno'
    Invoke-Compose -ComposeArgs @('ps')

    try {
        Invoke-HealthCheck
    }
    catch {
        Write-Warn 'El backend no responde. Puedes iniciar el entorno con la opción 2.'
    }
}

function Invoke-Logs {
    param([switch]$Prompt)

    Ensure-Docker
    $services = @('backend')

    if ($Prompt) {
        $choice = Read-Host '¿Qué logs quieres ver? [1] backend [2] db [3] ambos (1)'
        switch ($choice) {
            '2' { $services = @('db') }
            '3' { $services = @('backend', 'db') }
            default { $services = @('backend') }
        }
    }

    Write-Header 'Logs en vivo'
    Write-Host 'Pulsa Ctrl+C para volver al menú.' -ForegroundColor DarkGray
    Invoke-Compose -ComposeArgs (@('logs', '-f', '--tail=100') + $services) -AllowFailure
}

function Invoke-Reset {
    Ensure-Docker
    Write-Header 'Reinstalación limpia'

    Write-Warn 'Esta opción borra el volumen pgdata y todos los datos locales.'
    if (-not (Confirm-Action -Message '¿Quieres continuar?' -DefaultYes $false)) {
        Write-Warn 'Operación cancelada.'
        return
    }

    if (-not $script:AutoConfirm) {
        $confirmation = Read-Host 'Escribe BORRAR para confirmar'
        if ($confirmation -cne 'BORRAR') {
            Write-Warn 'Confirmación incorrecta. Operación cancelada.'
            return
        }
    }

    Invoke-Compose -ComposeArgs @('down', '-v')
    Invoke-FullSetup
}

function Invoke-Action {
    param([string]$Name)

    switch ($Name) {
        'full' { Invoke-FullSetup }
        'start' { Invoke-Start }
        'stop' { Invoke-Stop }
        'restart' { Invoke-Restart }
        'migrate' { Invoke-Migrate }
        'seed' { Invoke-Seed }
        'test' { Invoke-Test }
        'status' { Invoke-Status }
        'logs' { Invoke-Logs }
        'reset' { Invoke-Reset }
        'health' { Ensure-Docker; Invoke-HealthCheck }
        default { throw "Acción desconocida: $Name" }
    }
}

function Show-Menu {
    Clear-Host
    Write-Host ''
    Write-Host '============================================================' -ForegroundColor DarkYellow
    Write-Host ' Panadería Dulces Delicias - Panel local' -ForegroundColor Yellow
    Write-Host '============================================================' -ForegroundColor DarkYellow
    Write-Host ''
    Write-Host '  1. Instalación completa en PC nueva'
    Write-Host '  2. Iniciar entorno'
    Write-Host '  3. Detener entorno'
    Write-Host '  4. Reconstruir y reiniciar backend'
    Write-Host '  5. Aplicar migraciones'
    Write-Host '  6. Sembrar / restaurar datos demo'
    Write-Host '  7. Ejecutar pruebas'
    Write-Host '  8. Ver estado y salud'
    Write-Host '  9. Ver logs'
    Write-Host ' 10. Reinstalación limpia (borra el volumen)'
    Write-Host '  0. Salir'
    Write-Host ''
}

function Wait-Menu {
    if (-not $script:Interactive) {
        return
    }
    [void](Read-Host 'Presiona Enter para volver al menú')
}

if ($Action -eq 'menu') {
    $script:Interactive = $true

    while ($true) {
        Show-Menu
        $selection = Read-Host 'Elige una opción'

        if ($selection -eq '0') {
            Write-Host 'Hasta luego.' -ForegroundColor Green
            exit 0
        }

        $actionName = switch ($selection) {
            '1' { 'full' }
            '2' { 'start' }
            '3' { 'stop' }
            '4' { 'restart' }
            '5' { 'migrate' }
            '6' { 'seed' }
            '7' { 'test' }
            '8' { 'status' }
            '9' { 'logs' }
            '10' { 'reset' }
            default { $null }
        }

        if (-not $actionName) {
            Write-Warn 'Opción no válida.'
            Wait-Menu
            continue
        }

        try {
            Invoke-Action -Name $actionName
        }
        catch {
            Write-Err $_.Exception.Message
        }

        Wait-Menu
    }
}

try {
    Invoke-Action -Name $Action
    exit 0
}
catch {
    Write-Err $_.Exception.Message
    exit 1
}
