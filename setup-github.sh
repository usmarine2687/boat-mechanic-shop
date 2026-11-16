#!/bin/bash
# GitHub Setup Script for Boat Mechanic Shop
# Run this from Git Bash to set up GitHub connection

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${BLUE}=== Boat Mechanic Shop - GitHub Setup ===${NC}\n"

# Step 1: Generate SSH Key if needed
if [ ! -f ~/.ssh/id_rsa ]; then
    echo -e "${YELLOW}Step 1: Generating SSH Key...${NC}"
    ssh-keygen -t rsa -b 4096 -f ~/.ssh/id_rsa -N ""
    echo -e "${GREEN}✓ SSH key generated${NC}\n"
else
    echo -e "${GREEN}✓ SSH key already exists${NC}\n"
fi

# Step 2: Show SSH public key
echo -e "${BLUE}Step 2: Your SSH Public Key${NC}"
echo "Copy this and add it to GitHub (https://github.com/settings/keys):"
echo -e "${YELLOW}"
cat ~/.ssh/id_rsa.pub
echo -e "${NC}\n"

# Step 3: Test SSH connection
echo -e "${BLUE}Step 3: Testing SSH Connection...${NC}"
if ssh -T git@github.com 2>&1 | grep -q "successfully authenticated"; then
    echo -e "${GREEN}✓ SSH connection successful!${NC}\n"
else
    echo -e "${YELLOW}⚠ SSH key not yet added to GitHub${NC}"
    echo "Please add the key above to https://github.com/settings/keys\n"
fi

# Step 4: Configure remote
echo -e "${BLUE}Step 4: Configuring GitHub Remote...${NC}"
cd /c/Users/edwar/boat-mechanic-shop

git remote remove origin 2>/dev/null
git remote add origin git@github.com:usmarine2687/boat-mechanic-shop.git
git branch -M main

echo -e "${GREEN}✓ Remote configured${NC}\n"

# Step 5: Push to GitHub
echo -e "${BLUE}Step 5: Pushing to GitHub...${NC}"
git push -u origin main

echo -e "\n${GREEN}=== Setup Complete! ===${NC}"
echo -e "Visit: ${BLUE}https://github.com/usmarine2687/boat-mechanic-shop${NC}"
