param([ValidateRange(5,600)][int]$Seconds=30)
$ErrorActionPreference='Stop'
$main=Get-Process SFDownloader | Sort-Object StartTime | Select-Object -First 1
function Get-DownloaderSample {
    $rows=Get-CimInstance Win32_Process -Property Name,ProcessId,ParentProcessId,CreationDate,WorkingSetSize,PrivatePageCount,UserModeTime,KernelModeTime,ReadTransferCount,WriteTransferCount
    $ids=@($main.Id)
    do {
        $new=@($rows | Where-Object { $_.ParentProcessId -in $ids -and $_.ProcessId -notin $ids })
        $ids+=@($new | ForEach-Object { $_.ProcessId })
    } while ($new.Count)
    $rows | Where-Object { $_.ProcessId -in $ids }
}
$start=Get-DownloaderSample
$clock=[Diagnostics.Stopwatch]::StartNew()
Start-Sleep -Seconds $Seconds
$end=Get-DownloaderSample
$elapsed=$clock.Elapsed.TotalSeconds
$version=$main.FileVersion
$results=foreach($item in $end){
    $before=$start | Where-Object { $_.ProcessId -eq $item.ProcessId -and $_.CreationDate -eq $item.CreationDate }
    if(!$before){continue}
    [pscustomobject]@{
        Name=$item.Name
        CPU=($item.UserModeTime+$item.KernelModeTime-$before.UserModeTime-$before.KernelModeTime)/1e5/$elapsed/[Environment]::ProcessorCount
        WorkingMiB=$item.WorkingSetSize/1MB
        PrivateMiB=$item.PrivatePageCount/1MB
        ReadMiB=($item.ReadTransferCount-$before.ReadTransferCount)/1MB
        WriteMiB=($item.WriteTransferCount-$before.WriteTransferCount)/1MB
    }
}
"Version $version | {0:N1} s | {1}/{2} stable processes | {3} logical CPUs" -f $elapsed,$results.Count,$end.Count,[Environment]::ProcessorCount
$results | Group-Object Name | ForEach-Object {
    $summary=[ordered]@{Name=$_.Name;Count=$_.Count}
    foreach($key in 'CPU','WorkingMiB','PrivateMiB','ReadMiB','WriteMiB'){
        $summary[$key]=[math]::Round(($_.Group | Measure-Object $key -Sum).Sum,3)
    }
    [pscustomobject]$summary
} | Format-Table -AutoSize
