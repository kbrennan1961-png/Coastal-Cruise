#!/bin/bash
# Restore script for Coastal Cruise game folder
# Use this if cleanup breaks anything - moves files back from desktop backup

set -e

GAME_DIR="$(cd "$(dirname "$0")" && pwd)"
DESKTOP="$HOME/Desktop"

# Find the most recent backup folder
BACKUP_DIR=$(ls -dt "$DESKTOP"/Coastal-Cruise-Backup-* 2>/dev/null | head -1)

if [ -z "$BACKUP_DIR" ] || [ ! -d "$BACKUP_DIR" ]; then
    echo "ERROR: Could not find backup folder on desktop"
    echo "Expected: $DESKTOP/Coastal-Cruise-Backup-*"
    exit 1
fi

echo "=========================================="
echo "Coastal Cruise Restore Script"
echo "=========================================="
echo ""
echo "Game directory: $GAME_DIR"
echo "Backup found:   $BACKUP_DIR"
echo ""

# Restore backups/ folder
if [ -d "$BACKUP_DIR/backups" ]; then
    echo "[RESTORE] Moving backups/ back to game folder..."
    mv "$BACKUP_DIR/backups" "$GAME_DIR/backups"
fi

# Restore tools/ folder
if [ -d "$BACKUP_DIR/tools" ]; then
    echo "[RESTORE] Moving tools/ back to game folder..."
    mv "$BACKUP_DIR/tools" "$GAME_DIR/tools"
fi

# Restore capture/ folder
if [ -d "$BACKUP_DIR/capture" ]; then
    echo "[RESTORE] Moving capture/ back to game folder..."
    mv "$BACKUP_DIR/capture" "$GAME_DIR/capture"
fi

# Recreate deleted placeholder files
echo "[RESTORE] Recreating placeholder media files..."
touch "$GAME_DIR/media/base_211.m4a"
touch "$GAME_DIR/media/intro-start.mp3"

echo ""
echo "=========================================="
echo "Restore Complete!"
echo "=========================================="
echo ""
echo "All files have been restored from backup."
echo ""