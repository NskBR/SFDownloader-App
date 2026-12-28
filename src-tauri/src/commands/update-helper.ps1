param([Parameter(Mandatory=$true)][string]$ConfigPath)
$ErrorActionPreference = 'Stop'
$config = Get-Content -LiteralPath $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json
try {
    Add-Type -AssemblyName PresentationFramework
    # This process owns the update window after the application exits.
    Add-Type -TypeDefinition @'
using System.Runtime.InteropServices;
public static class SFUpdateIdentity {
    [DllImport("kernel32.dll")]
    static extern bool GetProcessIoCounters(System.IntPtr process, [Out] ulong[] counters);
    public static long Written(System.IntPtr process) {
        ulong[] counters = new ulong[6];
        return GetProcessIoCounters(process, counters) ? (long)counters[4] : -1;
    }
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    public static extern int SetCurrentProcessExplicitAppUserModelID(string appID);
}
'@
    $null = [SFUpdateIdentity]::SetCurrentProcessExplicitAppUserModelID('SFDownloader.Update')
    [xml]$markup = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" Width="520" SizeToContent="Height" WindowStartupLocation="CenterScreen" WindowStyle="None" ResizeMode="NoResize" FontFamily="Segoe UI" UseLayoutRounding="True" AllowsTransparency="True" Background="Transparent" Title="Atualização — SFDownloader">
 <Border Name="Shell" CornerRadius="23" Padding="28,18,28,19">
  <StackPanel>
   <Grid Height="28">
    <TextBlock Text="SFDownloader" FontWeight="Bold" FontSize="15" VerticalAlignment="Center"/>
    <Border Name="Badge" HorizontalAlignment="Right" CornerRadius="10" Padding="14,4" MinWidth="72">
     <TextBlock Name="Version" TextAlignment="Center" FontSize="13" FontWeight="SemiBold"/>
    </Border>
   </Grid>
   <Grid Height="156" Width="212" HorizontalAlignment="Center">
    <Canvas Name="Waves" Width="212" Height="212" VerticalAlignment="Center" IsHitTestVisible="False"/>
    <Ellipse Name="Track" Width="124" Height="124" StrokeThickness="3"/>
    <Canvas Width="124" Height="124">
     <Path Name="Arc" StrokeThickness="3" StrokeStartLineCap="Round" StrokeEndLineCap="Round"/>
     <Ellipse Name="Dot" Width="8" Height="8"/>
    </Canvas>
    <Image Name="Logo" Width="70" Height="70" Stretch="Uniform" RenderOptions.BitmapScalingMode="HighQuality" RenderTransformOrigin=".5,.5">
     <Image.RenderTransform><ScaleTransform/></Image.RenderTransform>
    </Image>
    <Border Name="Done" Visibility="Collapsed" Width="32" Height="32" CornerRadius="16" Margin="86,86,0,0">
     <Path Data="M0,7 L6,13 17,1" Name="Check" StrokeThickness="3" HorizontalAlignment="Center" VerticalAlignment="Center"/>
    </Border>
   </Grid>
   <TextBlock Name="Status" Text="Preparando atualização" FontSize="26" FontWeight="Bold" TextAlignment="Center" TextWrapping="Wrap" Margin="0,8,0,6"/>
   <TextBlock Name="Detail" Text="O aplicativo vai reabrir automaticamente." FontSize="15" Opacity=".84" TextWrapping="Wrap" TextAlignment="Center"/>
   <StackPanel Name="Meter" Margin="0,18,0,0">
    <Grid Margin="0,0,0,11">
     <TextBlock Name="Stage" FontSize="14" FontWeight="SemiBold" Text="Verificando instalador"/>
     <TextBlock Name="Percent" FontSize="15" FontWeight="Bold" HorizontalAlignment="Right"/>
    </Grid>
    <Grid Height="7" ClipToBounds="True">
     <Border Name="Rail" CornerRadius="4"/>
     <Border Name="Fill" CornerRadius="4" HorizontalAlignment="Left" Width="0"/>
    </Grid>
   </StackPanel>
   <Button Name="Close" Content="Fechar" Visibility="Collapsed" HorizontalAlignment="Center" Padding="20,8" BorderThickness="0" Margin="0,18,0,0"/>
  </StackPanel>
 </Border>
</Window>
'@
    $window = [Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $markup))
    foreach ($name in 'Shell','Badge','Version','Track','Arc','Dot','Logo','Done','Check','Status','Detail','Stage','Percent','Rail','Fill','Close','Waves','Meter') {
        Set-Variable -Name "ui$name" -Value $window.FindName($name)
    }
    function Brush($hex) {
        [Windows.Media.BrushConverter]::new().ConvertFromString($hex)
    }
    $base = Brush $config.background
    $window.Foreground = Brush $config.foreground
    $accent = Brush $config.accent
    $uiVersion.Text = 'v' + $config.version
    $bg = [Windows.Media.RadialGradientBrush]::new()
    $bg.Center = $bg.GradientOrigin = [Windows.Point]::new(.5,.34)
    $glow = $accent.Color
    $b = $base.Color
    foreach ($channel in 'R','G','B') { $glow.$channel = .88*$b.$channel + .12*$glow.$channel }
    $bg.GradientStops.Add([Windows.Media.GradientStop]::new($glow,0))
    $bg.GradientStops.Add([Windows.Media.GradientStop]::new($b,1))
    $uiShell.Background = $bg
    $tint = $accent.Clone()
    $tint.Opacity = .19
    $uiRail.Background = $uiBadge.Background = $uiTrack.Stroke = $tint
    $uiTrack.Fill = $uiCheck.Stroke = $base
    $uiClose.Foreground = $base
    $uiClose.Background = $window.Foreground
    $window.Icon = $uiLogo.Source = [Windows.Media.Imaging.BitmapFrame]::Create([Uri]::new($config.icon), [Windows.Media.Imaging.BitmapCreateOptions]::PreservePixelFormat, [Windows.Media.Imaging.BitmapCacheOption]::OnLoad)
    $window.Add_MouseLeftButtonDown({ if ($_.ChangedButton -eq [Windows.Input.MouseButton]::Left) { $window.DragMove() } })
    $uiClose.Add_Click({ $window.Close() })

    function Set-Color($brush) {
        $uiArc.Stroke = $uiDot.Fill = $uiStage.Foreground = $uiFill.Background = $uiDone.Background = $brush
    }
    Set-Color $accent
    if ($config.motion) {
        $shine = [Windows.Media.LinearGradientBrush]::new()
        $shine.StartPoint = [Windows.Point]::new(0,0)
        $shine.EndPoint = [Windows.Point]::new(1,0)
        $spark = $accent.Color
        foreach ($channel in 'R','G','B') { $spark.$channel = .55*$spark.$channel + .45*$window.Foreground.Color.$channel }
        $shine.GradientStops.Add([Windows.Media.GradientStop]::new($accent.Color,-.18))
        $shine.GradientStops.Add([Windows.Media.GradientStop]::new($spark,0))
        $shine.GradientStops.Add([Windows.Media.GradientStop]::new($accent.Color,.18))
        $uiFill.Background = $shine
    }
    $figure = [Windows.Media.PathFigure]::new()
    $segment = [Windows.Media.ArcSegment]::new()
    $segment.Size = [Windows.Size]::new(60.5,60.5)
    $segment.SweepDirection = 'Clockwise'
    $figure.Segments.Add($segment)
    $geometry = [Windows.Media.PathGeometry]::new()
    $geometry.Figures.Add($figure)
    $uiArc.Data = $geometry
    function Point-OnRing($turn) {
        $angle = 2 * [Math]::PI * $turn
        [Windows.Point]::new((62+60.5*[Math]::Sin($angle)),(62-60.5*[Math]::Cos($angle)))
    }
    foreach ($i in 0..2) {
        $wave = [Windows.Shapes.Ellipse]::new()
        $wave.Stroke = $accent
        $null = $uiWaves.Children.Add($wave)
    }
    $script:fraction = -1
    $script:shown = 0
    $clock = [Diagnostics.Stopwatch]::StartNew()
    $motion = [Windows.Threading.DispatcherTimer]::new()
    $motion.Interval = [TimeSpan]::FromMilliseconds(33)
    function Draw-Frame {
        $t = if ($config.motion) { $clock.Elapsed.TotalSeconds } else { 0 }
        if ($config.motion) {
            $phase = ($t*.7)%1.5
            foreach ($i in 0..2) { $shine.GradientStops[$i].Offset = $phase-.43+.18*$i }
        }
        $scale = 1 + .024*[Math]::Sin(3*$t)
        $uiLogo.RenderTransform.ScaleX = $uiLogo.RenderTransform.ScaleY = $scale
        foreach ($i in 0..2) {
            $q = ($t*.52+$i/3)%1
            $wave = $uiWaves.Children[$i]
            $wave.Width = $wave.Height = 122+88*$q
            [Windows.Controls.Canvas]::SetLeft($wave,106-$wave.Width/2)
            [Windows.Controls.Canvas]::SetTop($wave,106-$wave.Width/2)
            $wave.Opacity = .22*(1-$q)
        }
        if ($script:fraction -lt 0) {
            $start = $t*.55
            $length = .24
            $uiFill.Width = 94
            $uiFill.Margin = [Windows.Thickness]::new((185*(1-[Math]::Cos(3*$t))),0,0,0)
        } else {
            $start = 0
            if ($config.motion -and $script:fraction -lt 1) {
                $script:shown += ($script:fraction-$script:shown)*.32
            } else { $script:shown = $script:fraction }
            $length = [Math]::Min(.99999,[double]$script:shown)
            $uiFill.Margin = [Windows.Thickness]::new(0)
            $uiFill.Width = 464*$script:shown
            $uiPercent.Text = [Math]::Round(100*$script:shown).ToString() + '%'
        }
        $figure.StartPoint = Point-OnRing $start
        $segment.IsLargeArc = $length -gt .5
        $segment.Point = Point-OnRing ($start+$length)
        [Windows.Controls.Canvas]::SetLeft($uiDot,$segment.Point.X-4)
        [Windows.Controls.Canvas]::SetTop($uiDot,$segment.Point.Y-4)
    }
    $motion.Add_Tick({ Draw-Frame })
    Draw-Frame
    if ($config.motion) { $motion.Start() }
    $script:stage = 'verify'; $script:installerProcess = $null
    $script:cleanupAttempts = 0
    $timer = New-Object Windows.Threading.DispatcherTimer
    $timer.Interval = [TimeSpan]::FromMilliseconds(100)
    $deadline = [DateTime]::UtcNow.AddMinutes(3)
    $timer.Add_Tick({
      try {
        if ($script:stage -eq 'verify') {
            $sha = [Security.Cryptography.SHA256]::Create()
            $stream = [IO.File]::OpenRead($config.installer)
            try { $digest = [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','') }
            finally { $stream.Dispose(); $sha.Dispose() }
            if ($digest -ne $config.sha256) { throw 'A verificação do instalador falhou.' }
            [IO.File]::WriteAllText($config.ready, 'ready')
            $uiStage.Text = 'Aguardando o aplicativo fechar'
            $script:stage = 'wait'
        } elseif ($script:stage -eq 'wait') {
            if (-not (Test-Path -LiteralPath $config.go)) {
                if ([DateTime]::UtcNow -gt $deadline) { throw 'A preparação não terminou. O aplicativo foi preservado.' }
                return
            }
            if (Get-Process -Id $config.parent -ErrorAction SilentlyContinue) { return }
            $uiStatus.Text = 'Instalando atualização'
            $uiStage.Text = 'Preparando arquivos'
            $script:sidecar = $config.installer + '.progress'
            try { [IO.File]::WriteAllText($script:sidecar,'') } catch { $script:sidecar = $null }
            $script:installerProcess = Start-Process -FilePath $config.installer -ArgumentList ('/S /UPDATE /D=' + $config.destination) -WindowStyle Hidden -PassThru
            $script:stage = 'install'
        } elseif ($script:stage -eq 'install') {
            if (-not $script:installerProcess.HasExited) {
                # Older packages have no telemetry. Never infer progress from elapsed time.
                if (!$script:sidecar) { return }
                if (!$script:payloadSize) {
                    try { $record = [IO.File]::ReadAllText($script:sidecar) } catch { return }
                    if ($record -notmatch '^([1-9][0-9]{0,14}),([0-9]{1,15})$') { return }
                    $script:payloadSize = [long]$Matches[1]
                    $script:baseline = [long]$Matches[2] + $record.Length
                }
                try { $written = [SFUpdateIdentity]::Written($script:installerProcess.Handle) } catch { return }
                if ($written -lt $script:baseline) { return }
                $ratio = ($written-$script:baseline)/$script:payloadSize
                $script:fraction = [Math]::Min(.99,[double]$ratio)
                $uiStage.Text = if ($ratio -ge 1) { 'Finalizando' } else { 'Instalando arquivos' }
                if (!$config.motion) { Draw-Frame }
                return
            }
            if ($script:sidecar) { Remove-Item -LiteralPath $script:sidecar -Force -ErrorAction SilentlyContinue }
            if ($script:installerProcess.ExitCode -notin @(0,3010)) { throw ('A instalação falhou (código ' + $script:installerProcess.ExitCode + ').') }
            $uiStage.Text = 'Finalizando'
            $script:stage = 'cleanup'
        } elseif ($script:stage -eq 'cleanup') {
            # Only direct installer files in this application's update cache are eligible.
            # Never recurse into other folders or remove the installed executable.
            $cache = [IO.Path]::GetFullPath([IO.Path]::GetDirectoryName($config.installer))
            if ([IO.Path]::GetFileName($cache) -ne 'updates') { throw 'Pasta de atualização inválida.' }
            $current = [IO.Path]::GetFullPath($config.installer)
            $remaining = $false
            foreach ($file in (Get-ChildItem -LiteralPath $cache -File)) {
                if ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) { continue }
                if ($file.FullName -ne $current -and $file.Name -notmatch '^SFDownloader_[0-9]+\.[0-9]+\.[0-9]+(?:[-+][a-zA-Z0-9.-]+)?_x64-setup\.exe$') { continue }
                if ($file.FullName -eq [IO.Path]::GetFullPath($config.executable)) { continue }
                try { Remove-Item -LiteralPath $file.FullName -Force -ErrorAction Stop } catch { $remaining = $true }
            }
            $script:cleanupAttempts++
            # NSIS can keep its file locked briefly after its parent exits.
            if ($remaining -and $script:cleanupAttempts -lt 20) { return }
            $script:fraction = 1
            Draw-Frame
            $motion.Stop()
            $uiDot.Visibility = $uiWaves.Visibility = 'Collapsed'
            Set-Color (Brush $(if ($b.G -gt 150) { '#14724D' } else { '#56CD98' }))
            $uiDone.Visibility = 'Visible'
            $uiStatus.Text = 'Atualização concluída'
            $uiDetail.Text = 'Reabrindo o SFDownloader…'
            $uiStage.Text = 'Tudo pronto'
            $timer.Interval = [TimeSpan]::FromMilliseconds(950)
            $script:stage = 'reopen'
        } elseif ($script:stage -eq 'reopen') {
            $null = Start-Process -FilePath $config.executable -PassThru
            $timer.Stop(); $window.Close()
        }
      } catch {
        $timer.Stop()
        [IO.File]::WriteAllText($config.error, $_.Exception.Message)
        $motion.Stop()
        $uiStatus.Text = 'Não foi possível atualizar'
        $uiDetail.Text = $_.Exception.Message
        $uiDone.Visibility = $uiMeter.Visibility = $uiArc.Visibility = $uiDot.Visibility = 'Collapsed'
        $uiClose.Visibility = 'Visible'
      }
    })
    $window.Add_Closing({ if ($script:stage -ne "reopen" -and $timer.IsEnabled) { $_.Cancel = $true } })
    $window.Add_ContentRendered({ $timer.Start() })
    $null = $window.ShowDialog()
} catch { [IO.File]::WriteAllText($config.error, $_.Exception.Message); exit 1 }
