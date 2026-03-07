---
name: pixiv-pro
description: Professional Pixiv integration with smart AI filtering, quality ranking, and batch delivery. Supports search, ranking, artist lookup, and bookmarks. Now includes Danbooru fallback for resilient search.
metadata:
  openclaw:
    emoji: "🎨"
    category: media
    triggers:
      - pixiv
      - 插画
      - 美图
      - 画师
      - 排行榜
      - illustration
---

# Pixiv Pro

Professional grade Pixiv skill with intelligent filtering and caching.

## Features

### 🔍 Smart Search
- **AI Soft Filter**: Prioritizes non-AI works, marks AI with 🎨, supplements with high-quality AI when needed
- **Quality Filter**: Filter by bookmark count, sort by popularity
- **Batch Delivery**: Returns 3 results at a time, say "继续" for more
- **Danbooru Fallback**: When Pixiv search returns empty or is blocked, automatically query Danbooru (rating:safe, -ai-generated)

### 📊 Ranking
- Daily / Weekly / Monthly rankings
- Gender-specific rankings (male/female)
- Original & Rookie rankings

### 👤 Artist
- Get artist's works by ID
- Filter by quality

### 🔗 Related Works
- Find similar artworks

### ⭐ Bookmarks
- Add/remove bookmarks
- Public/private support

### ⚡ Performance
- **File Cache**: Search (1h), Artwork (24h), Ranking (6h)
- **Rate Limit**: Conservative 20 req/min
- **Auto Retry**: Exponential backoff with direct IP fallback

## Usage

### Search
```
pixiv search 小忍
pixiv search 卡芙卡 --minBookmark 5000
```

Returns 3 results. Say "继续" to get more.

### Ranking
```
pixiv ranking day
pixiv ranking week --limit 10
```

Modes: `day`, `week`, `month`, `day_male`, `day_female`, `week_original`, `week_rookie`

### Artist Works
```
pixiv artist 123456
pixiv artist 123456 --minBookmark 1000 --limit 10
```

### Related Works
```
pixiv related 123456789
```

### Artwork Detail
```
pixiv detail 123456789
```

### Bookmark
```
pixiv bookmark 123456789
pixiv bookmark 123456789 --private true
```

### Cache Management
```
pixiv cache-stats
pixiv cache-clean
```

## Output Format

### AI Marking
- Non-AI works: No special mark
- AI works: Marked with 🎨

### Batch Hint
```
💡 还有 15 个结果，发送「继续」查看下一批
```

## Architecture

```
src/
├── index.js          # Entry point
├── api/
│   ├── client.js     # HTTP + rate limit + retry
│   ├── search.js     # Pixiv Search API
│   ├── artwork.js    # Pixiv Artwork detail API
│   ├── ranking.js    # Pixiv Ranking API
│   ├── user.js       # Pixiv Artist API
│   ├── bookmark.js   # Pixiv Bookmark API
│   └── danbooru.js   # Danbooru fallback API (safe, non-AI)
├── filter/
│   ├── ai-filter.js  # AI soft filter
│   └── quality.js    # Quality filter
├── cache/
│   └── file-cache.js # File-based cache
└── utils/
    └── formatter.js  # Output formatting
```

## Configuration

Environment variables:
- `PIXIV_PHPSESSID` - Session ID
- `PIXIV_ACCESS_TOKEN` - Access token

## Changelog

### v2.1.0 (2026-03-07)
- ➕ Danbooru fallback integrated into smartSearch (rating:safe, -ai-generated)
- 🧹 .gitignore ensures downloads/cache/tokens not committed
- 📝 Updated documentation

### v2.0.0 (2026-03-05)
- 🔄 Complete architecture refactor
- ✨ Added AI soft filter with 🎨 marking
- ✨ Added batch delivery with "继续" support
- ✨ Added ranking, artist, related APIs
- ✨ Added file-based cache with TTL
- ✨ Added rate limiting (20 req/min)
- ✨ Added auto retry with direct IP fallback
- 📝 Updated documentation
