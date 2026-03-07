const { ApiClient } = require('./api/client');
const { SearchApi } = require('./api/search');
const { ArtworkApi } = require('./api/artwork');
const { RankingApi } = require('./api/ranking');
const { UserApi } = require('./api/user');
const { BookmarkApi } = require('./api/bookmark');
const { DanbooruApi } = require('./api/danbooru');
const { AiFilter } = require('./filter/ai-filter');
const { QualityFilter } = require('./filter/quality');
const { Formatter } = require('./utils/formatter');
const { FileCache, TTL } = require('./cache/file-cache');
const path = require('path');

/**
 * Pixiv Pro - 重构版入口
 */
class PixivPro {
  constructor(config = {}) {
    this.config = {
      cacheDir: config.cacheDir || path.join(__dirname, '../../cache'),
      phpSessId: config.phpSessId || process.env.PIXIV_PHPSESSID,
      accessToken: config.accessToken || process.env.PIXIV_ACCESS_TOKEN,
      ...config
    };

    // 初始化组件
    this.client = new ApiClient(this.config);
    this.cache = new FileCache(this.config.cacheDir);
    this.danbooru = new DanbooruApi(config.danbooru||{});
    
    // API 模块
    this.search = new SearchApi(this.client);
    this.artwork = new ArtworkApi(this.client);
    this.ranking = new RankingApi(this.client);
    this.user = new UserApi(this.client);
    this.bookmark = new BookmarkApi(this.client);
    
    // 过滤器
    this.aiFilter = new AiFilter();
    this.qualityFilter = new QualityFilter();
  }

  /**
   * 智能搜索（核心方法）
   * @param {string} keyword - 关键词
   * @param {object} options - 选项
   */
  async smartSearch(keyword, options = {}) {
    const {
      minBookmark = 0,  // 默认不过滤，因为搜索结果没有收藏数
      batchSize = 3,
      order = 'date_d',
      mode = 'all',
      chatId = 'default',
      fallback = true
    } = options;

    // 1. 搜索
    const searchData = await this.search.search(keyword, { order, mode });
    let illusts = searchData.data || [];

    // 兜底：Danbooru
    if ((!illusts || illusts.length === 0) && fallback) {
      const dbq = `${keyword} genshin_impact`;
      const posts = await this.danbooru.search({ tags: [dbq], limit: batchSize*3 });
      illusts = posts;
    }

    if (illusts.length === 0) {
      return { 
        illusts: [], 
        hasMore: false, 
        message: '未找到结果',
        stats: { total: 0, nonAi: 0, ai: 0 }
      };
    }

    // 2. 标准化字段名
    illusts = illusts.map(i => ({
      id: i.id,
      title: i.title,
      userName: i.userName,
      userId: i.userId,
      url: i.url,
      tags: i.tags,
      pageCount: i.pageCount,
      xRestrict: i.xRestrict,
      isAi: this.aiFilter.isAi({ tags: i.tags, title: i.title })
    }));

    // 3. AI 分类
    const { nonAi, ai } = this.aiFilter.classify(illusts);

    // 4. 软过滤：优先非 AI
    const result = this.aiFilter.softFilter(illusts, batchSize, { minAiBookmark: 0 });

    // 5. 保存分批状态（包含 cursor 维度）
    const batchKey = `${chatId}:${keyword}:${order}:${mode}`;
    this.cache.set('batch', batchKey, {
      nonAi,
      ai,
      currentIndex: batchSize,
      keyword,
      order,
      mode,
      minBookmark,
      batchSize,
      createdAt: Date.now()
    }, TTL.BATCH);

    return {
      illusts: result,
      hasMore: nonAi.length > batchSize || ai.length > 0,
      stats: {
        total: illusts.length,
        nonAi: nonAi.length,
        ai: ai.length
      },
      cursor: { chatId, keyword, order, mode }
    };
  }

  /**
   * 获取下一批结果（基于上次搜索缓存 + 简易 cursor）
   */
  async getNextBatch(chatId, keyword, options = {}) {
    const { order = 'date_d', mode = 'all' } = options;
    const newKey = `${chatId}:${keyword}:${order}:${mode}`;
    const legacyKey = `${chatId}:${keyword}`;

    let batch = this.cache.get('batch', newKey) || this.cache.get('batch', legacyKey);
    if (!batch) {
      return { illusts: [], hasMore: false, message: '分批状态已过期，请重新搜索' };
    }

    const { nonAi = [], ai = [], minBookmark = 0 } = batch;
    const batchSize = batch.batchSize || 3;
    const currentIndex = typeof batch.currentIndex === 'number' ? batch.currentIndex : 0;

    // 获取下一批（优先非 AI）
    const nextNonAi = nonAi.slice(currentIndex, currentIndex + batchSize);

    let result = nextNonAi;
    // 如果非 AI 不足，补充 AI（按最小收藏阈值）
    if (result.length < batchSize && ai.length > 0) {
      const needed = batchSize - result.length;
      const highQualityAi = ai
        .filter(i => (i.bookmarkCount || i.total_bookmarks || 0) >= minBookmark)
        .slice(0, needed);
      result = [...result, ...highQualityAi];
    }

    // 更新索引
    const nextIndex = currentIndex + batchSize;
    batch.currentIndex = nextIndex;
    batch.order = batch.order || order;
    batch.mode = batch.mode || mode;
    this.cache.set('batch', newKey, batch, TTL.BATCH);

    const remainingNonAi = Math.max(0, (nonAi.length - nextIndex));
    const hasMore = remainingNonAi > 0 || ai.length > 0;

    return {
      illusts: result,
      hasMore,
      remaining: remainingNonAi,
      cursor: { chatId, keyword, order: batch.order, mode: batch.mode }
    };
  }

  /** 其余 API 不变 **/
  async getRanking(mode = 'daily', limit = 10) {
    const data = await this.ranking.getIllustRanking(mode);
    let illusts = data.artworks || [];
    illusts = illusts.slice(0, limit);
    
    illusts = illusts.map(i => ({
      id: i.id,
      title: i.title,
      userName: i.userName,
      userId: i.userId,
      url: i.url,
      urls: i.urls,
      tags: i.tags,
      aiType: i.aiType,
      isAi: i.aiType === 1
    }));
    
    return illusts;
  }

  async getArtistWorks(userId, options = {}) {
    const { limit = 10, minBookmark = 0 } = options;
    const allData = await this.user.getAllIllustIds(userId);
    const illustIds = Object.keys(allData.illusts || {}).slice(0, 30);
    const details = await this.artwork.getDetails(illustIds);
    let illusts = details.filter(d => d);
    if (minBookmark > 0) {
      illusts = this.qualityFilter.filter(illusts, { minBookmark, sortBy: 'bookmark' });
    } else {
      illusts = this.qualityFilter.sort(illusts, 'bookmark');
    }
    illusts = illusts.map(i => ({ ...i, isAi: this.aiFilter.isAi(i) }));
    return illusts.slice(0, limit);
  }

  async getRelated(illustId, limit = 10) {
    const illusts = await this.artwork.getRelated(illustId, { limit });
    return illusts.map(i => ({ ...i, isAi: this.aiFilter.isAi(i) }));
  }

  async addBookmark(illustId, isPrivate = false, tags = []) { return this.bookmark.add(illustId, isPrivate, tags); }
  getCacheStats() { return this.client.getCacheStats(); }
  async download(illustId, options = {}) { return this.artwork.download(illustId, options); }
  cleanCache() { return this.client.cleanCache(); }
}

// CLI 入口保持不变
async function main() {
  const args = process.argv.slice(2);
  const action = args[0];
  const param = args[1];
  const options = { chatId: 'cli' };
  for (let i = 2; i < args.length; i += 2) {
    const key = args[i]?.replace(/^--/, '');
    const value = args[i + 1];
    if (key && value !== undefined) {
      options[key] = isNaN(value) ? value : Number(value);
    }
  }
  const pixiv = new PixivPro();
  try {
    switch (action) {
      case 'search': {
        console.log(`🔍 搜索: ${param}`);
        const result = await pixiv.smartSearch(param, options);
        console.log(Formatter.formatSearchSummary(param, result.illusts, result.stats));
        console.log('\n' + Formatter.formatIllustList(result.illusts));
        const remaining = (result.stats?.total || 0) - (result.illusts?.length || 0);
        console.log(Formatter.formatBatchHint(0, result.stats?.total || 0, remaining));
        break;
      }
      case 'next': {
        const keyword = param;
        const next = await pixiv.getNextBatch(options.chatId || 'cli', keyword, { order: options.order || 'date_d', mode: options.mode || 'all' });
        if (next.message) { console.log(next.message); break; }
        console.log(Formatter.formatIllustList(next.illusts));
        console.log(Formatter.formatBatchHint(0, 0, next.remaining || 0));
        break;
      }
      case 'ranking': {
        const mode = param || 'daily';
        const limit = options.limit || 10;
        console.log(`📊 排行榜: ${mode}`);
        const illusts = await pixiv.getRanking(mode, limit);
        console.log(Formatter.formatRanking(illusts, mode));
        break;
      }
      case 'artist': {
        const userId = Number(param);
        console.log(`👤 画师作品: ${userId}`);
        const illusts = await pixiv.getArtistWorks(userId, options);
        console.log(Formatter.formatIllustList(illusts));
        break;
      }
      case 'related': {
        const illustId = Number(param);
        console.log(`🔗 相关作品: ${illustId}`);
        const illusts = await pixiv.getRelated(illustId, options.limit || 10);
        console.log(Formatter.formatIllustList(illusts));
        break;
      }
      case 'detail': {
        const illustId = Number(param);
        const illust = await pixiv.artwork.getDetail(illustId);
        illust.isAi = pixiv.aiFilter.isAi(illust);
        console.log(Formatter.formatIllustDetail(illust));
        break;
      }
      case 'download': {
        const illustId = Number(param);
        console.log(`⬇️ 下载作品: ${illustId}`);
        const files = await pixiv.download(illustId, { dir: options.dir || './downloads' });
        console.log(`\n✅ 下载完成！共 ${files.length} 张图片`);
        files.forEach(f => console.log(`  📁 ${f}`));
        break;
      }
      case 'bookmark': {
        const illustId = Number(param);
        const isPrivate = options.private === 'true' || options.private === true;
        await pixiv.addBookmark(illustId, isPrivate);
        console.log(`✅ 已收藏作品 ${illustId}`);
        break;
      }
      case 'cache-stats': { const stats = pixiv.getCacheStats(); console.log('📦 缓存统计:', stats); break; }
      case 'cache-clean': { const cleaned = pixiv.cleanCache(); console.log(`🧹 已清理 ${cleaned} 个过期缓存`); break; }
      default:
        console.log(`
Pixiv Pro - 重构版（含 Danbooru 兜底）

用法:
  node src/index.js search <关键词> [--order date_d|popular_d] [--mode all|safe|r18] [--batchSize 3] [--fallback true]
  node src/index.js next <关键词> [--order date_d|popular_d] [--mode all|safe|r18]
  node src/index.js ranking <daily|weekly|monthly> [--limit 10]
  node src/index.js artist <画师ID> [--limit 10] [--minBookmark 1000]
  node src/index.js related <作品ID> [--limit 10]
  node src/index.js detail <作品ID>
  node src/index.js download <作品ID> [--dir ./downloads]
  node src/index.js bookmark <作品ID> [--private true]
  node src/index.js cache-stats
  node src/index.js cache-clean
        `);
    }
  } catch (e) {
    console.error(Formatter.formatError(e, action));
    process.exit(1);
  }
}

module.exports = { PixivPro, Formatter };

if (require.main === module) { main(); }
