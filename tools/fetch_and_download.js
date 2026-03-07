#!/usr/bin/env node
const path = require('path');
const fs = require('fs');
const { PixivPro } = require('../src/index');
const { FileCache } = require('../src/cache/file-cache');

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = {
    keywords: [],
    order: 'popular_d',
    mode: 'safe',
    pages: 2,
    minBookmark: 10000,
    fallbackMinBookmark: 5000,
    floorMinBookmark: 1000,
    limit: 6,
    dir: path.join(__dirname, '..', 'downloads', 'hot'),
    chatId: 'cli',
    size: 'regular'
  };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--kw' || a === '--keyword' || a === '--keywords') {
      const v = args[++i] || '';
      opts.keywords.push(...v.split(',').map(s => s.trim()).filter(Boolean));
    } else if (a === '--order') {
      opts.order = args[++i] || 'popular_d';
    } else if (a === '--mode') {
      opts.mode = args[++i] || 'safe';
    } else if (a === '--pages') {
      opts.pages = Number(args[++i] || 2);
    } else if (a === '--minBookmark') {
      opts.minBookmark = Number(args[++i] || 10000);
    } else if (a === '--fallbackMinBookmark') {
      opts.fallbackMinBookmark = Number(args[++i] || 5000);
    } else if (a === '--floorMinBookmark') {
      opts.floorMinBookmark = Number(args[++i] || 1000);
    } else if (a === '--limit') {
      opts.limit = Number(args[++i] || 6);
    } else if (a === '--dir') {
      opts.dir = args[++i] || opts.dir;
    } else if (a === '--chatId') {
      opts.chatId = args[++i] || 'cli';
    } else if (a === '--size') {
      opts.size = args[++i] || 'regular';
    }
  }
  return opts;
}

function uniqBy(arr, keyFn) {
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    const k = keyFn(item);
    if (!seen.has(k)) { seen.add(k); out.push(item); }
  }
  return out;
}

function isR18(illust) {
  const xr = illust.xRestrict ?? illust.x_restrict;
  if (xr === 1 || xr === 2) return true;
  const tags = illust.tags?.tags || illust.tags || [];
  const names = Array.isArray(tags) ? tags.map(t => t.tag || t.name || String(t)) : [];
  return names.some(n => /\bR[- ]?18\b/i.test(n));
}

async function collectCandidates(pixiv, keywords, order, mode, pages) {
  const all = [];
  for (const kw of keywords) {
    for (let p = 1; p <= pages; p++) {
      try {
        const res = await pixiv.search.search(kw, { order, mode, page: p });
        const illusts = res.data || res.illusts || res || [];
        for (const i of illusts) {
          const id = i.id || i.illustId || i.illust_id;
          if (id) all.push({ id });
        }
      } catch (e) {
        console.error(`[search] ${kw}#${p} 失败: ${e.message}`);
      }
    }
  }
  return uniqBy(all, x => String(x.id));
}

function getBM(x){ return x.total_bookmarks || x.bookmarkCount || x.bookmarks || 0; }

function applyFilters(details, pixiv){
  return details
    .filter(Boolean)
    .map(d => ({ ...d, isAi: pixiv.aiFilter.isAi(d) }))
    .filter(d => !d.isAi)
    .filter(d => !isR18(d));
}

async function main() {
  const opts = parseArgs();
  const pixiv = new PixivPro();
  // 降低每请求最小间隔以适配 60s 限时
  if (pixiv.client && pixiv.client.rateLimit) {
    pixiv.client.rateLimit.minInterval = Math.min(800, pixiv.client.rateLimit.minInterval || 800);
  }
  const cache = new FileCache(path.join(__dirname, '..', 'cache'));

  const sentKey = `sent_${opts.chatId}`;
  const sentState = cache.get('sent', sentKey) || { ids: [] };
  const sentIds = new Set(sentState.ids || []);

  // 基础候选
  let candidates = await collectCandidates(pixiv, opts.keywords, opts.order, opts.mode, opts.pages);
  let ids = candidates.map(c => Number(c.id)).filter(Boolean).slice(0, 60);
  let details = await pixiv.artwork.getDetails(ids);
  let filtered = applyFilters(details, pixiv);

  // 阈值尝试
  let thresholdUsed = opts.minBookmark;
  let top = filtered.filter(d => getBM(d) >= opts.minBookmark);

  // 若不足，尝试 10000users入り/5000users入り 增强查询（各1页，加速）
  if (top.length < opts.limit) {
    const aug10k = opts.keywords.map(k => `${k} 10000users入り`);
    const aug5k = opts.keywords.map(k => `${k} 5000users入り`);
    const augKw = [...aug10k, ...aug5k];
    const augCandidates = await collectCandidates(pixiv, augKw, 'date_d', opts.mode, 1);
    const allIds = uniqBy([...ids.map(id=>({id})), ...augCandidates], x=>String(x.id)).map(x=>Number(x.id)).filter(Boolean).slice(0,80);
    const augDetails = await pixiv.artwork.getDetails(allIds);
    filtered = applyFilters(augDetails, pixiv);
    top = filtered.filter(d => getBM(d) >= opts.minBookmark);
  }

  if (top.length < opts.limit) {
    thresholdUsed = opts.fallbackMinBookmark;
    top = filtered.filter(d => getBM(d) >= opts.fallbackMinBookmark);
  }
  if (top.length < opts.limit) {
    thresholdUsed = opts.floorMinBookmark;
    top = filtered.filter(d => getBM(d) >= opts.floorMinBookmark);
  }

  // 去掉已发送
  top = top.filter(d => !sentIds.has(String(d.id || d.illustId)));

  // 排序与截断
  top.sort((a, b) => getBM(b) - getBM(a));
  top = top.slice(0, opts.limit);

  // 下载首图
  if (!fs.existsSync(opts.dir)) fs.mkdirSync(opts.dir, { recursive: true });
  const firstFiles = [];
  for (const illust of top) {
    try {
      const files = await pixiv.download(Number(illust.id || illust.illustId), { dir: opts.dir, size: opts.size });
      if (Array.isArray(files) && files.length > 0) {
        firstFiles.push(files[0]);
      }
    } catch (e) {
      console.error(`[download] ${illust.id} 失败: ${e.message}`);
    }
  }

  // 更新已发送集合
  const newSent = [...sentIds];
  for (const illust of top) {
    const id = String(illust.id || illust.illustId);
    if (!newSent.includes(id)) newSent.push(id);
  }
  cache.set('sent', sentKey, { ids: newSent }, 30 * 24 * 3600);

  const summary = {
    count: firstFiles.length,
    thresholdUsed,
    picked: top.map(i => ({ id: i.id || i.illustId, bookmarks: getBM(i) })),
    files: firstFiles
  };
  console.log(JSON.stringify(summary));
}

main().catch(e => {
  console.error(`ERR: ${e.message}`);
  process.exit(1);
});
