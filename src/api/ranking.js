const { ApiClient } = require('./client');
const { TTL } = require('../cache/file-cache');

/**
 * 排行榜 API (Web API)
 * 
 * 注意：Pixiv Web API 的排行榜端点需要进一步研究
 * 当前实现可能不可用
 */
class RankingApi {
  constructor(client) {
    this.client = client;
  }

  /**
   * 获取插画排行榜
   * 使用 discovery 端点作为替代
   * @param {string} mode - 排行榜类型
   * @param {string} date - 日期 (YYYYMMDD)
   * @param {string} content - 内容类型
   */
  async getIllustRanking(mode = 'daily', date = null, content = 'all') {
    // 使用 discovery 端点获取推荐作品
    const data = await this.client.get('/discovery/artworks', {
      mode: 'all',
      limit: 30,
      lang: 'zh'
    }, {
      useCache: true,
      cacheType: 'ranking',
      cacheKey: `discovery_${mode}_${date || 'today'}`,
      cacheTTL: TTL.RANKING
    });

    // 返回 thumbnails.illust
    const illusts = data.body?.thumbnails?.illust || [];
    return { artworks: illusts };
  }

  /**
   * 获取推荐作品（作为排行榜替代）
   */
  async getTodayTop(limit = 10) {
    const data = await this.getIllustRanking('daily');
    return (data.artworks || []).slice(0, limit);
  }

  /**
   * 获取推荐作品
   */
  async getWeekTop(limit = 10) {
    return this.getTodayTop(limit);
  }

  /**
   * 获取推荐作品
   */
  async getMonthTop(limit = 10) {
    return this.getTodayTop(limit);
  }
}

module.exports = { RankingApi };