# Run the app and capture output
$process = Start-Process -FilePath "C:\Users\edwar\boat-mechanic-shop\frontend\dist\Boat Mechanic Shop 0.0.1.exe" `
  -NoNewWindow -PassThru -RedirectStandardOutput "C:\temp\app-stdout.txt" -RedirectStandardError "C:\temp\app-stderr.txt"

Write-Host "Process started with PID: $($process.Id)"
Start-Sleep -Seconds 10
Write-Host "Process still running: $(!$process.HasExited)"
Write-Host ""
Write-Host "STDOUT:"
Get-Content "C:\temp\app-stdout.txt" -ErrorAction SilentlyContinue
Write-Host ""
Write-Host "STDERR:"
Get-Content "C:\temp\app-stderr.txt" -ErrorAction SilentlyContinue

if (!$process.HasExited) {
  Stop-Process -Id $process.Id -Force
}
