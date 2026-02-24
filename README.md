# PixivPro_Skill 🎨

> Professional Pixiv integration for OpenClaw - Search, download, and manage high-quality artworks

[![OpenClaw](https://img.shields.io/badge/OpenClaw-Skill-blue)](https://github.com/openclaw/openclaw)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)

---

## ✨ Features

- 🔍 **Keyword Search** — Search illustrations by tags, artists, or keywords
- 📊 **Daily Rankings** — View daily, weekly, and monthly rankings
- 🎨 **Artist Lookup** — Browse specific artist portfolios
- 💾 **Batch Download** — Download multiple artworks with original quality
- 🖼️ **Image Management** — Organize downloads with metadata
- 🔐 **Authenticated Access** — Use your Pixiv session for full access

---

## 🚀 Quick Start

### Installation

```bash
cd ~/.openclaw/workspace/skills
git clone https://github.com/Maolaohei/PixivPro_Skill.git pixiv-pro
cd pixiv-pro
npm install
```

### Configuration

Add to `~/.openclaw/config/tokens.json`:

```json
{
  "PIXIV_PHPSESSID": "your_pixiv_session_id",
  "PIXIV_DEVICE_TOKEN": "your_device_token"
}
```

> 💡 How to get tokens: Login to Pixiv in browser, open DevTools (F12) → Application → Cookies → www.pixiv.net

---

## 📖 Usage

### Search Artworks

```bash
node src/index.js search "keyword" [--limit 10] [--min 100]

# Example
node src/index.js search "星見雅" --limit 5
```

### View Rankings

```bash
node src/index.js ranking [day|week|month] [--limit 50]

# Example
node src/index.js ranking day --limit 10
```

### Get Artwork Details

```bash
node src/index.js detail <artwork_id>

# Example
node src/index.js detail 103935708
```

### Download Artwork

```bash
node src/index.js download <artwork_id>

# Example
node src/index.js download 103935708
```

### Batch Download

```bash
node batch-download.js --search "keyword" --limit 10
```

---

## 🏗️ Architecture

```
PixivPro_Skill/
├── src/
│   └── index.js          # Main entry point
├── tools/
│   └── xp-analyzer.js    # User preference analyzer
├── downloads/            # Downloaded artworks
├── package.json
└── README.md
```

---

## 🔧 Advanced Features

### XP Analysis

Analyze user Pixiv collection to generate preference reports:

```bash
node tools/xp-analyzer.js /path/to/collection.json
```

Generates detailed reports including:
- Favorite artists
- Preferred tags
- Content distribution
- Time-based trends

### Daemon Mode

Background download service:

```bash
bash pixiv-daemon.sh
```

---

## 📊 XP Analysis Report Example

```markdown
# MaDing's Pixiv XP Analysis

Total Bookmarks: 2,922
Top Artists: Silver(111), ももこ(61), Hiten(60)
Top Tags: 足(57%), 黒タイツ(38%), 水着(24%)
Top Characters: 星見雅(33), 芙宁娜(31), 調月リオ(29)
```

---

## 🤝 Integration with OpenClaw

This skill is designed to work seamlessly with OpenClaw:

```javascript
// In your OpenClaw agent
const pixivPath = path.join(__dirname, '../../pixiv-pro');
const result = execSync(
  `cd ${pixivPath} && node src/index.js search "keyword"`,
  { encoding: 'utf-8' }
);
```

---

## 📝 TODO

- [ ] Add R-18 filter toggle
- [ ] Support ugoira (animated illustrations)
- [ ] Add proxy support
- [ ] Implement caching for search results
- [ ] Add GUI interface

---

## 📄 License

MIT License — See [LICENSE](LICENSE) for details

---

## 🙏 Acknowledgments

- [Pixiv](https://www.pixiv.net) for the amazing platform
- [OpenClaw](https://github.com/openclaw/openclaw) for the agent framework

---

**Enjoy your Pixiv journey!** 🎨✨
