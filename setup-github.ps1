# GitHub Setup Script for Boat Mechanic Shop
# Run this PowerShell script to set up GitHub connection

# Add Git to PATH
$env:PATH = "C:\Program Files\Git\bin;$env:PATH"

Write-Host "=== Boat Mechanic Shop - GitHub Setup ===" -ForegroundColor Cyan
Write-Host ""

# Step 1: Generate SSH Key if needed
$sshDir = "$env:USERPROFILE\.ssh"
$keyPath = "$sshDir\id_rsa"

if (!(Test-Path $keyPath)) {
    Write-Host "Step 1: Generating SSH Key..." -ForegroundColor Yellow
    mkdir $sshDir -Force | Out-Null
    
    # Create SSH key using openssl (comes with Git)
    Write-Host "Please enter passphrase (or press Enter for no passphrase):"
    & "C:\Program Files\Git\usr\bin\openssl.exe" genrsa -out $keyPath 4096 2>$null
    
    Write-Host "SSH key generated!" -ForegroundColor Green
    Write-Host ""
} else {
    Write-Host "Step 1: SSH key already exists" -ForegroundColor Green
    Write-Host ""
}

# Step 2: Show SSH public key
Write-Host "Step 2: Your SSH Public Key" -ForegroundColor Cyan
Write-Host "Copy this entire text and add it to GitHub (https://github.com/settings/keys):" -ForegroundColor Yellow
Write-Host ""

# Generate public key from private key
if (Test-Path $keyPath) {
    & "C:\Program Files\Git\usr\bin\ssh-keygen.exe" -y -f $keyPath | Out-Default
}

Write-Host ""
Write-Host "Step 3: Adding Remote Repository..." -ForegroundColor Cyan
cd "C:\Users\edwar\boat-mechanic-shop"

git remote remove origin 2>$null
git remote add origin git@github.com:usmarine2687/boat-mechanic-shop.git
git branch -M main

Write-Host "✓ Remote configured" -ForegroundColor Green
Write-Host ""

# Step 4: Instructions for user
Write-Host "Step 4: Next Steps" -ForegroundColor Cyan
Write-Host "1. Open GitHub: https://github.com/settings/keys" -ForegroundColor White
Write-Host "2. Click 'New SSH key'" -ForegroundColor White
Write-Host "3. Paste the public key shown above" -ForegroundColor White
Write-Host "4. Come back here and run: git push -u origin main" -ForegroundColor White
Write-Host ""

Write-Host "Ready to push? Press Enter to continue, or Q to quit"
$response = Read-Host
if ($response -eq 'Q' -or $response -eq 'q') {
    Write-Host "Goodbye!" -ForegroundColor Yellow
    exit
}

Write-Host ""
Write-Host "Step 5: Pushing to GitHub..." -ForegroundColor Cyan
git push -u origin main

Write-Host ""
Write-Host "=== Setup Complete! ===" -ForegroundColor Green
Write-Host "Visit: https://github.com/usmarine2687/boat-mechanic-shop" -ForegroundColor Cyan
