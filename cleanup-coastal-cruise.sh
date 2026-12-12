#!/bin/bash
# Cleanup script for Coastal Cruise game folder
# Move clutter files to desktop and remove unnecessary files

set -e

# Determine the game directory (where this script is located)
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
GAME_DIR="$SCRIPT_DIR"

# Desktop location (macOS default)
DESKTOP="$HOME/Desktop"

# Create backup folder on desktop with timestamp
BACKUP_NAME="Coastal-Cruise-Backup-$(date +%Y%m%d-%H%M%S)"
BACKUP_DIR="$DESKTOP/$BACKUP_NAME"

echo "=========================================="
echo "Coastal Cruise Cleanup Script"
echo "=========================================="
echo ""
echo "Game directory: $GAME_DIR"
echo "Desktop backup: $DESKTOP/$BACKUP_NAME/"
echo ""

# Create backup directory on desktop
mkdir -p "$BACKUP_DIR"

# 1. Move backup folder
if [ -d "$GAME_DIR/backups" ]; then
    echo "[MOVE] Moving backups/ to desktop backup folder..."
    mv "$GAME_DIR/backups" "$BACKUP_DIR/backups"
fi

# 2. Move tools folder
if [ -d "$GAME_DIR/tools" ]; then
    echo "[MOVE] Moving tools/ to desktop backup folder..."
    mv "$GAME_DIR/tools" "$BACKUP_DIR/tools"
fi

# 3. Move capture folder
if [ -d "$GAME_DIR/capture" ]; then
    echo "[MOVE] Moving capture/ to desktop backup folder..."
    mv "$GAME_DIR/capture" "$BACKUP_DIR/capture"
fi

# 4. Remove macOS resource fork files
echo "[CLEAN] Removing macOS resource fork files (._*)..."
count=0
while IFS= read -r -d '' file; do
    rm -f "$file"
    ((count++))
done < <(find "$GAME_DIR" -name "._*" -type f -print0 2>/dev/null || true)
echo "       Removed $count resource fork files"

# 5. Remove broken/placeholder media files (132 bytes = broken placeholder)
echo "[CLEAN] Checking for broken media files..."
for file in "$GAME_DIR/media/base_211.m4a" "$GAME_DIR/media/intro-start.mp3"; do
    if [ -f "$file" ]; then
        size=$(stat -f%z "$file" 2>/dev/null || stat -c%s "$file" 2>/dev/null || echo "0")
        if [ "$size" -eq 132 ] 2>/dev/null || [ "$size" -eq 0 ] 2>/dev/null; then
            echo "       Removing $(basename "$file") (broken placeholder, $size bytes)"
            rm -f "$file"
        fi
    fi
done

# 6. Remove Python cache if present
if [ -d "$GAME_DIR/tools/__pycache__" ]; then
    echo "[CLEAN] Removing Python cache..."
    rm -rf "$GAME_DIR/tools/__pycache__"
fi

echo ""
echo "=========================================="
echo "Cleanup Complete!"
echo "=========================================="
echo ""
echo "All clutter files have been moved to:"
echo "  $BACKUP_DIR/"
echo ""
echo "Contents of backup folder:"
ls -la "$BACKUP_DIR/" 2>/dev/null || echo "  (empty or unable to list)"
echo ""
echo "You can now safely delete the backup folder if you don't need it."