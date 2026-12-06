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
    $url = 'http://localhost:8080/health'

    try {
        $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 15
    }
    catch {
        throw "La aplicación no responde en $url. Revisa 'docker compose ps' y los logs con 'docker compose logs'."
    }

    Write-Host "GET $url -> $($response.StatusCode) $($response.Content)" -ForegroundColor DarkGray

    if ($response.StatusCode -ne 200) {
        throw "La aplicación respondió con estado $($response.StatusCode) en $url."
    }
}

function Invoke-FullSetup {
    Ensure-Docker
    Write-Header 'Instalación completa en una PC nueva'

    if (-not (Confirm-Action -Message 'Se reconstruirá la imagen y se iniciará la aplicación con migraciones y seed inicial automáticos. ¿Continuar?' -DefaultYes $true)) {
        Write-Warn 'Operación cancelada.'
        return
    }

    Write-Step 'Construyendo imágenes y levantando servicios'
    Invoke-Compose -ComposeArgs @('up', '-d', '--build', '--wait')

    Write-Step 'Comprobando la salud en http://localhost:8080'
    Invoke-HealthCheck

    Write-Step 'Ejecutando pruebas'
    Invoke-Compose -ComposeArgs @('run', '--rm', 'backend', 'npm', 'test')

    Write-Ok 'Instalación completa terminada.'
    Write-Host ''
    Write-Host 'Abre http://localhost:8080 en el navegador.' -ForegroundColor Yellow
    Write-Host ''
    Write-Host 'Cuentas demo (contraseña: panaderia_dev_only):' -ForegroundColor Yellow
    Write-Host '  admin@panaderia.local'
    Write-Host '  empleado@panaderia.local'
    Write-Host '  cocina@panaderia.local'
    Write-Host '  repartidor@panaderia.local'
    Write-Host '  cliente@panaderia.local'
}

function Invoke-Start {
    Ensure-Docker
    Write-Header 'Iniciar entorno'

    Write-Step 'Levantando servicios y construyendo si hace falta'
    Invoke-Compose -ComposeArgs @('up', '-d', '--build', '--wait')

    Write-Step 'Comprobando la salud en http://localhost:8080'
    Invoke-HealthCheck
    Write-Ok 'Entorno iniciado. Abre http://localhost:8080'
}

function Invoke-Stop {
    Ensure-Docker
    Write-Header 'Detener entorno'
    Invoke-Compose -ComposeArgs @('down')
    Write-Ok 'Contenedores detenidos. Los datos del volumen se conservan.'
}

function Invoke-Restart {
    Ensure-Docker
    Write-Header 'Reconstruir y reiniciar la aplicación'
    Invoke-Compose -ComposeArgs @('up', '-d', '--build', '--wait')
    Invoke-HealthCheck
    Write-Ok 'Aplicación reconstruida y saludable en http://localhost:8080'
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
        Write-Warn 'La aplicación no responde en http://localhost:8080. Puedes iniciar el entorno con la opción 2.'
    }
}

function Invoke-Logs {
    param([switch]$Prompt)

    Ensure-Docker
    $services = @('backend')

    if ($Prompt) {
        $choice = Read-Host '¿Qué logs quieres ver? [1] backend [2] db [3] nginx [4] todos (1)'
        switch ($choice) {
            '2' { $services = @('db') }
            '3' { $services = @('nginx') }
            '4' { $services = @('backend', 'db', 'nginx') }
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
    Write-Host '  4. Reconstruir y reiniciar la aplicación'
    Write-Host '  5. Aplicar migraciones'
    Write-Host '  6. Sembrar / restaurar datos demo'
    Write-Host '  7. Ejecutar pruebas'
    Write-Host '  8. Ver estado y salud (http://localhost:8080)'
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
