#!/bin/bash
# Cleanup script for Coastal Cruise game folder
# This script moves clutter files to a backup folder and removes unnecessary files

set -e

GAME_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BACKUP_DIR="$HOME/Desktop/Coastal-Cruise-Backup-$(date +%Y%m%d-%H%M%S)"

echo "=== Coastal Cruise Cleanup Script ==="
echo "Game directory: $GAME_DIR"
echo "Backup directory: $BACKUP_DIR"
echo ""

# Create backup directory
mkdir -p "$BACKUP_DIR"

# 1. Move backup folder
if [ -d "$GAME_DIR/backups" ]; then
    echo "Moving backups/ to $BACKUP_DIR/backups/"
    mv "$GAME_DIR/backups" "$BACKUP_DIR/backups"
fi

# 2. Move tools folder
if [ -d "$GAME_DIR/tools" ]; then
    echo "Moving tools/ to $BACKUP_DIR/tools/"
    mv "$GAME_DIR/tools" "$BACKUP_DIR/tools"
fi

# 3. Move capture folder
if [ -d "$GAME_DIR/capture" ]; then
    echo "Moving capture/ to $BACKUP_DIR/capture"
    mv "$GAME_DIR/capture" "$BACKUP_DIR/capture"
fi

# 4. Remove macOS resource fork files
echo "Removing macOS resource fork files (._*)..."
find "$GAME_DIR" -name "._*" -type f -delete 2>/dev/null || true
find "$GAME_DIR" -name "._*" -type d -exec rm -rf {} + 2>/dev/null || true

# 5. Remove broken/placeholder media files
echo "Removing broken/placeholder media files..."
if [ -f "$GAME_DIR/media/base_211.m4a" ]; then
    size=$(stat -f%z "$GAME_DIR/media/base_211.m4a" 2>/dev/null || stat -c%s "$GAME_DIR/media/base_211.m4a" 2>/dev/null || echo "unknown")
    if [ "$size" = "132" ] || [ "$size" = "0" ]; then
        echo "  Removing media/base_211.m4a (broken placeholder, $size bytes)"
        rm "$GAME_DIR/media/base_211.m4a"
    fi
fi

if [ -f "$GAME_DIR/media/intro-start.mp3" ]; then
    size=$(stat -f%z "$GAME_DIR/media/intro-start.mp3" 2>/dev/null || stat -c%s "$GAME_DIR/media/intro-start.mp3" 2>/dev/null || echo "unknown")
    if [ "$size" = "132" ] || [ "$size" = "0" ]; then
        echo "  Removing media/intro-start.mp3 (broken placeholder, $size bytes)"
        rm "$GAME_DIR/media/intro-start.mp3"
    fi
fi

# 6. Remove Python cache
if [ -d "$GAME_DIR/tools/__pycache__" ]; then
    echo "Removing Python cache..."
    rm -rf "$GAME_DIR/tools/__pycache__"
fi

echo ""
echo "=== Cleanup Complete ==="
echo "All clutter files have been moved to: $BACKUP_DIR"
echo "The game folder is now cleaned up."