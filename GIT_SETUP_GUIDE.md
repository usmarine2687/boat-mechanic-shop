# Git & GitHub Setup Guide for Boat Mechanic Shop

## Current Status ✅
- ✅ Local Git repository initialized
- ✅ Initial commit created with all 60 files
- ✅ Git user configured as: `usmarine2687`

**Commit Hash:** `b591c0a`

## Next Steps: Connect to GitHub

### Step 1: Generate SSH Key (if you don't have one)

Open Git Bash or PowerShell and run:
```bash
ssh-keygen -t rsa -b 4096 -f ~/.ssh/id_rsa
```

When prompted:
- **Enter passphrase:** Press Enter (or set a passphrase for extra security)
- **Confirm passphrase:** Press Enter

This creates two files:
- `~/.ssh/id_rsa` (private key - keep secret!)
- `~/.ssh/id_rsa.pub` (public key - share with GitHub)

### Step 2: Copy Your SSH Public Key

Run this to display your public key:
```bash
cat ~/.ssh/id_rsa.pub
```

Or open the file directly:
```
C:\Users\edwar\.ssh\id_rsa.pub
```

Copy the entire content (it should start with `ssh-rsa` and end with your email).

### Step 3: Add SSH Key to GitHub

1. Go to https://github.com/settings/keys
2. Click "New SSH key"
3. **Title:** Name it something like "My Windows PC"
4. **Key:** Paste your public key here
5. Click "Add SSH key"

### Step 4: Create Repository on GitHub

1. Go to https://github.com/new
2. **Repository name:** `boat-mechanic-shop`
3. **Description:** "Boat mechanic shop management system"
4. **Public** or **Private** - your choice (both are free)
5. Do NOT initialize with README, .gitignore, or license (we already have files)
6. Click "Create repository"

### Step 5: Add Remote and Push to GitHub

In PowerShell, navigate to your repo and run:

```bash
cd C:\Users\edwar\boat-mechanic-shop
git remote add origin git@github.com:usmarine2687/boat-mechanic-shop.git
git branch -M main
git push -u origin main
```

If you get a warning about the host key, type `yes` and press Enter.

### Step 6: Verify on GitHub

Visit `https://github.com/usmarine2687/boat-mechanic-shop` to see your code online!

---

## Troubleshooting

### Permission denied (publickey)
- Make sure your SSH key was added to GitHub settings
- Verify the key is in `~/.ssh/id_rsa.pub`

### Repository not found
- Double-check the GitHub repository name and owner
- Make sure the repository exists on GitHub

### Want to use HTTPS instead of SSH?
```bash
git remote set-url origin https://github.com/usmarine2687/boat-mechanic-shop.git
```

---

## Regular Git Commands

After setup, use these commands regularly:

**Check status:**
```bash
git status
```

**Stage changes:**
```bash
git add .
```

**Commit changes:**
```bash
git commit -m "Your message here"
```

**Push to GitHub:**
```bash
git push
```

**Pull latest changes:**
```bash
git pull
```

**View commit history:**
```bash
git log --oneline
```

---

## Resources

- Git Documentation: https://git-scm.com/doc
- GitHub SSH Setup: https://docs.github.com/en/authentication/connecting-to-github-with-ssh
- GitHub Guides: https://guides.github.com/
