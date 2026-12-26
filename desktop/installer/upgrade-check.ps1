# Proves the installer: with an app still installed as Shelf, its name until 0.19.0 (ADR 011), one
# app after, called Save State, with everything the person had; and its window, whose buttons this
# presses as Narrator would (ADR 005, section 10). Installs, runs and removes
# the app under its real names, so it runs only on GitHub's computers (.github/workflows/
# desktop-upgrade.yml), never on anyone's own.
#
#   -Scenario  which of the ones below
#   -Files     the folder with `new.exe` (this branch's installer, as version 0.99.0), the released
#              installers, `old-test.exe` (0.19.0 built to read its updates from this computer) and
#              `latest.json`
param(
  [Parameter(Mandatory)] [string] $Scenario,
  [Parameter(Mandatory)] [string] $Files
)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true') { throw 'Only on GitHub: this installs and removes the real app.' }

$Id = 'com.ldallacqua.shelf'
$Run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$Approved = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run'
$Uninstall = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall'
$Maker = "HKCU:\Software\Lucas Dall'Acqua"
$Desktop = [Environment]::GetFolderPath('Desktop')
$Menu = [Environment]::GetFolderPath('Programs')
$Pins = "$env:APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar"
$Former = @{ Name = 'Shelf'; Program = 'shelf-desktop' }
$Name = 'Save State'
$Shell = New-Object -ComObject WScript.Shell
$failures = 0

function Assert-That([string] $What, [bool] $Holds, $Found = '') {
  if ($Holds) { Write-Host "  ok    $What"; return }
  Write-Host "::error::${Scenario}: $What. Found: $Found"
  $script:failures++
}
function Get-Value([string] $Key, [string] $Value) {
  (Get-Item -LiteralPath $Key -ErrorAction SilentlyContinue)?.GetValue($Value)
}
function Get-Target([string] $Link) {
  if (Test-Path -LiteralPath $Link) { $Shell.CreateShortcut($Link).TargetPath }
}
function Get-App([string] $Program) { @(Get-Process -Name $Program -ErrorAction SilentlyContinue) }
function Wait-Until([string] $What, [int] $Seconds, [scriptblock] $Test) {
  $end = (Get-Date).AddSeconds($Seconds)
  while ((Get-Date) -lt $end) { if (& $Test) { return $true }; Start-Sleep -Milliseconds 250 }
  Write-Host "::error::${Scenario}: waited ${Seconds}s for: $What"
  $script:failures++
  return $false
}
# The command line goes as it is: NSIS reads `/D=` to the end of it, spaces and all.
function Invoke-Installer([string] $File, [string] $Line = '') {
  $start = @{ FilePath = $File; PassThru = $true }
  if ($Line) { $start.ArgumentList = $Line }
  $process = Start-Process @start
  if (-not $process.WaitForExit(120000)) { $process.Kill(); throw "$File did not end in two minutes" }
  Assert-That "$(Split-Path $File -Leaf) $Line ends well" ($process.ExitCode -eq 0) $process.ExitCode
}
# The installer's window, found and pressed through UI Automation: `Id` is the plugin's name for the
# button (plugin/src/view.rs), and `Says` what the person reads on it.
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$Automation = [System.Windows.Automation.AutomationElement]
function Find-Element($Under, [string] $Scope, $Property, [string] $Value) {
  $Under.FindFirst($Scope, (New-Object System.Windows.Automation.PropertyCondition($Property, $Value)))
}
function Push-Button([string] $Id, [string] $Says, [int] $Seconds = 60) {
  $script:button = $null
  Wait-Until "the installer's window offers '$Says'" $Seconds {
    $window = Find-Element $Automation::RootElement 'Children' $Automation::ClassNameProperty 'SaveStateSetup'
    if ($window) { $script:button = Find-Element $window 'Descendants' $Automation::AutomationIdProperty $Id }
    $script:button -and $script:button.Current.Name -eq $Says
  } | Out-Null
  if (-not $script:button) { return }
  $script:button.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
}
# Run by hand: the person presses, and the installer ends once the app's window is there.
function Invoke-ByHand([string] $File, [string] $Id, [string] $Says) {
  $process = Start-Process $File -PassThru
  Push-Button $Id $Says
  if (-not $process.WaitForExit(120000)) { $process.Kill(); throw "$File did not end in two minutes" }
  Assert-That "$(Split-Path $File -Leaf), by '$Says', ends well" ($process.ExitCode -eq 0) $process.ExitCode
}
# No page of production, and no newer release of GitHub's, is ever read: the app is offline here.
function Set-Offline {
  $names = 'savestate.gg', 'www.savestate.gg', 'shelf-ldallacqua.vercel.app', 'github.com'
  Add-Content "$env:SystemRoot\System32\drivers\etc\hosts" (($names | ForEach-Object { "`r`n127.0.0.1 $_" }) -join '')
  ipconfig /flushdns | Out-Null
}

# Each scenario: the installer the person had, where it was put, what they changed, and how the
# new one arrives (`updater`: as the app's updater runs it; `hand`: by the window's button; `again`:
# by hand, where it can't write at first; `self`: the app does it all).
$custom = 'C:\Games\Meus jogos'
$sibling = 'C:\Games\Shelf'
$plan = switch ($Scenario) {
  'updated-0.18.0' { @{ Old = 'Shelf_0.18.0_x64-setup.exe'; How = 'updater' } }
  'updated-0.19.0-choices' { @{ Old = 'Shelf_0.19.0_x64-setup.exe'; How = 'updater'; AutostartOff = $true; NoDesktop = $true } }
  'by-hand-0.19.0' { @{ Old = 'Shelf_0.19.0_x64-setup.exe'; How = 'hand'; Says = 'Update'; DisabledInWindows = $true; Pin = $true } }
  'own-folder' { @{ Old = 'Shelf_0.19.0_x64-setup.exe'; How = 'updater'; Folder = $custom; Goes = $custom } }
  'folder-called-shelf' { @{ Old = 'Shelf_0.19.0_x64-setup.exe'; How = 'updater'; Folder = $sibling; Goes = 'C:\Games\Save State' } }
  'updates-itself' { @{ Old = 'old-test.exe'; How = 'self' } }
  'first-install' { @{ How = 'hand'; Says = 'Install' } }
  'tries-again' { @{ How = 'again' } }
  'without-webview2' { @{ How = 'hand'; Says = 'Install'; NoWebView = $true } }
  default { throw "No scenario called $Scenario" }
}
$oldFolder = $plan.Folder ?? "$env:LOCALAPPDATA\Shelf"
$newFolder = $plan.Goes ?? "$env:LOCALAPPDATA\Save State"
$new = Join-Path $Files 'new.exe'
$newProgram = "$newFolder\$Name.exe"
$data = "$env:APPDATA\$Id", "$env:LOCALAPPDATA\$Id"
$starts = "`"$newProgram`" --background"

Set-Offline

if ($plan.Old) {
  Write-Host "Installed as Shelf: $($plan.Old)"
  Invoke-Installer (Join-Path $Files $plan.Old) ('/S' + ($plan.Folder ? " /D=$($plan.Folder)" : ''))
  $oldProgram = "$oldFolder\$($Former.Program).exe"
  Assert-That 'Shelf is installed' (Test-Path -LiteralPath $oldProgram) $oldProgram
  # What the person has: beside the app's own files, a sign-in kept by Windows.
  foreach ($folder in $data) {
    New-Item -ItemType Directory -Force $folder | Out-Null
    Set-Content -LiteralPath "$folder\mine.txt" 'mine'
  }
  cmdkey "/generic:$Id.upgrade-check" /user:someone /pass:made-up | Out-Null
  if ($plan.Folder) { Set-Content -LiteralPath "$oldFolder\of-the-person.txt" 'mine' }

  if ($plan.How -eq 'self') {
    # The app reads latest.json here, downloads the installer, checks its signature and runs it.
    $server = Start-Process node -PassThru -NoNewWindow -ArgumentList "`"$PSScriptRoot\upgrade-serve.mjs`" `"$Files`""
    Wait-Until 'the update is served' 20 { try { (Invoke-WebRequest 'http://127.0.0.1:8099/latest.json').StatusCode -eq 200 } catch { $false } } | Out-Null
    Start-Process $oldProgram
  } else {
    Start-Process $oldProgram
    Wait-Until 'Shelf starts with Windows, as it sets itself' 60 { Get-Value $Run 'Shelf' } | Out-Null
    Wait-Until 'its web view has a profile' 60 { Test-Path "$env:LOCALAPPDATA\$Id\EBWebView" } | Out-Null
    if ($plan.AutostartOff) { Remove-ItemProperty $Run 'Shelf' }
    if ($plan.NoDesktop) { Remove-Item "$Desktop\Shelf.lnk" }
    if ($plan.DisabledInWindows) {
      New-Item $Approved -Force | Out-Null
      Set-ItemProperty $Approved 'Shelf' -Type Binary -Value ([byte[]](3, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8))
    }
    if ($plan.Pin) {
      New-Item -ItemType Directory -Force $Pins | Out-Null
      Copy-Item "$Desktop\Shelf.lnk" "$Pins\Shelf.lnk"
    }
    Assert-That 'Shelf is running when the new one arrives' ((Get-App $Former.Program).Count -gt 0)
  }
}

if ($plan.NoWebView) {
  # Nothing says it is here, which is how the installer knows: Microsoft's own installer runs again.
  $edge = 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
  Assert-That 'WebView2 was here' ([bool](Get-Value $edge 'pv'))
  Remove-ItemProperty $edge 'pv'
}

Write-Host "Save State arrives: $($plan.How)"
switch ($plan.How) {
  'updater' { Invoke-Installer $new '/P /R /UPDATE /ARGS --background' }
  'hand' { Invoke-ByHand $new 'Main' $plan.Says }
  'again' {
    # Something holds the program's file, as an antivirus might.
    New-Item -ItemType Directory -Force $newFolder | Out-Null
    $held = [IO.File]::Open($newProgram, 'Create', 'ReadWrite', 'None')
    $first = Start-Process $new -PassThru
    Push-Button 'Main' 'Install'
    Wait-Until 'the installer says it could not' 60 {
      $window = Find-Element $Automation::RootElement 'Children' $Automation::ClassNameProperty 'SaveStateSetup'
      $window -and (Find-Element $window 'Descendants' $Automation::AutomationIdProperty 'Title')
    } | Out-Null
    Assert-That 'nothing is half installed' (-not (Test-Path "$Uninstall\$Name"))
    $held.Close()
    Push-Button 'Again' 'Try again'
    if (-not $first.WaitForExit(60000)) { throw 'the first installer did not give its place' }
  }
}
Wait-Until 'Save State is open' 120 { (Get-App $Name).Count -gt 0 } | Out-Null
# By hand and as the updater names it; Edge's own `setup.exe` may be running here too.
function Get-Installer { @(Get-Process | Where-Object { $_.Path -match '\\(new|(Shelf|Save State)[^\\]*(setup|installer))\.exe$' }) }
if (-not (Wait-Until 'the installer has ended' 60 { (Get-Installer).Count -eq 0 })) {
  Get-Installer | ForEach-Object { Write-Host "  still open: $($_.Path) '$($_.MainWindowTitle)' since $($_.StartTime)" }
}
Start-Sleep 5 # What the app writes of itself at its first start.

$app = Get-App $Name | Select-Object -First 1
Assert-That 'its window is there, updated from the tray or not' ($app.MainWindowHandle -ne 0) $app.MainWindowHandle
Assert-That 'the app open is the new one' ($app.Path -eq $newProgram) $app.Path
Assert-That 'no Shelf is running' ((Get-App $Former.Program).Count -eq 0)
Assert-That 'one entry among the installed apps' (-not (Test-Path "$Uninstall\Shelf") -and (Test-Path "$Uninstall\$Name")) ((Get-ChildItem $Uninstall).PSChildName -join ', ')
Assert-That 'the entry says Save State 0.99.0' ("$(Get-Value "$Uninstall\$Name" 'DisplayName') $(Get-Value "$Uninstall\$Name" 'DisplayVersion')" -eq 'Save State 0.99.0')
Assert-That 'the former place is forgotten' (-not (Test-Path "$Maker\Shelf"))
Assert-That 'the Start menu opens it' ((Get-Target "$Menu\$Name.lnk") -eq $newProgram) (Get-Target "$Menu\$Name.lnk")
Assert-That 'no Shelf in the Start menu or on the desktop' (-not (Test-Path "$Menu\Shelf.lnk") -and -not (Test-Path "$Desktop\Shelf.lnk"))
if ($plan.NoDesktop) {
  Assert-That 'the desktop shortcut the person deleted stays deleted' (-not (Test-Path "$Desktop\$Name.lnk"))
} else {
  Assert-That 'the desktop opens it' ((Get-Target "$Desktop\$Name.lnk") -eq $newProgram) (Get-Target "$Desktop\$Name.lnk")
}
if ($plan.Pin) { Assert-That 'the taskbar pin opens it' ((Get-Target "$Pins\Shelf.lnk") -eq $newProgram) (Get-Target "$Pins\Shelf.lnk") }

Assert-That 'Shelf no longer starts with Windows' ($null -eq (Get-Value $Run 'Shelf')) (Get-Value $Run 'Shelf')
if ($plan.AutostartOff) {
  Assert-That 'starting with Windows stays off' ($null -eq (Get-Value $Run $Name)) (Get-Value $Run $Name)
} else {
  Assert-That 'it starts with Windows' ((Get-Value $Run $Name) -eq $starts) (Get-Value $Run $Name)
}
if ($plan.DisabledInWindows) {
  $bytes = (Get-Value $Approved $Name) -join ','
  Assert-That 'off in Windows'' own list stays off' ($bytes -eq '3,0,0,0,1,2,3,4,5,6,7,8') $bytes
  Assert-That 'and nothing of Shelf is left in it' ($null -eq (Get-Value $Approved 'Shelf'))
}

if ($plan.Old) {
  Assert-That 'the former program is gone' (-not (Test-Path -LiteralPath $oldProgram))
  if ($plan.Folder) {
    Assert-That 'the person''s own file is where it was' (Test-Path -LiteralPath "$oldFolder\of-the-person.txt")
  } else {
    Assert-That 'the former folder is gone' (-not (Test-Path -LiteralPath $oldFolder)) ((Get-ChildItem $oldFolder -ErrorAction SilentlyContinue).Name -join ', ')
  }
  if ($oldFolder -ne $newFolder) { Assert-That 'the former uninstaller is gone' (-not (Test-Path -LiteralPath "$oldFolder\uninstall.exe")) }
  foreach ($folder in $data) { Assert-That "kept: $folder" ((Get-Content "$folder\mine.txt" -ErrorAction SilentlyContinue) -eq 'mine') }
  Assert-That 'the web view''s profile, where the sign-in is, is kept' (Test-Path "$env:LOCALAPPDATA\$Id\EBWebView")
  Assert-That 'what Windows keeps for it is kept' ([bool]((cmdkey "/list:$Id.upgrade-check") -match 'someone'))
}

# The same version again, by hand: still one of each.
Write-Host 'Save State is installed again'
Invoke-ByHand $new 'Link' 'Reinstall'
Assert-That 'still one entry' (@((Get-ChildItem $Uninstall).PSChildName | Where-Object { $_ -in 'Shelf', $Name }).Count -eq 1)
Assert-That 'still in the same folder' (Test-Path -LiteralPath $newProgram)
Wait-Until 'Save State is open again' 60 { (Get-App $Name).Count -gt 0 } | Out-Null

# And opened, with nothing installed.
$before = (Get-Item -LiteralPath $newProgram).LastWriteTime
Invoke-ByHand $new 'Main' 'Open Save State'
Assert-That 'opening it leaves its files alone' ((Get-Item -LiteralPath $newProgram).LastWriteTime -eq $before)
Assert-That 'one Save State is open' ((Get-App $Name).Count -eq 1) (Get-App $Name).Count

Write-Host 'Save State is uninstalled'
# Run in place (`_?=`), so this waits for it; then it can't delete itself, as it does on a person's computer.
Invoke-Installer "$newFolder\uninstall.exe" "/S _?=$newFolder"
Assert-That 'nothing runs' ((Get-App $Name).Count -eq 0)
Assert-That 'no program is left' (-not (Test-Path -LiteralPath $newProgram))
Assert-That 'no entry is left' (-not (Test-Path "$Uninstall\$Name"))
Assert-That 'no shortcut is left' (-not (Test-Path "$Menu\$Name.lnk") -and -not (Test-Path "$Desktop\$Name.lnk"))
Assert-That 'nothing starts with Windows' ($null -eq (Get-Value $Run $Name)) (Get-Value $Run $Name)
if ($plan.Old) { Assert-That 'the person''s data stays, as they did not ask to delete it' (Test-Path "$($data[0])\mine.txt") }

if ($server) { Stop-Process $server -ErrorAction SilentlyContinue }
if ($failures -gt 0) { throw "$failures of the checks failed" }
Write-Host 'All of it holds.'
