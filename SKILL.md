---
name: pixiv-pro
description: Professional Pixiv integration for searching and downloading high-quality artworks. Supports keyword search, artist lookups, and daily rankings. Uses authenticated session for full access.
metadata:
  openclaw:
    emoji: "🎨"
    category: media
---

# Pixiv Pro

Professional grade Pixiv skill for OpenClaw.

## Features

- **Authenticated Search**: Access high-quality illustrations using your session.
- **Global Rankings**: View daily, weekly, and monthly rankings.
- **Original Quality**: Direct links to original image URLs.
- **Node.js Powered**: Fast, stable, and proxy-friendly.

## Usage

```bash
# Search for illustrations
node skills/pixiv-pro/src/index.js search "忍野忍"

# View daily rankings
node skills/pixiv-pro/src/index.js ranking day
```

## Configuration

Requires `PIXIV_PHPSESSID` and `PIXIV_DEVICE_TOKEN` in `~/.openclaw/config/tokens.json`.
