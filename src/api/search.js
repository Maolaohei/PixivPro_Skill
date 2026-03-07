const { ApiClient } = require('./client');
const { TTL } = require('../cache/file-cache');

/**
 * 搜索 API (Web API)
 */
class SearchApi {
  constructor(client) {
    this.client = client;
  }

  /**
   * 搜索插画/漫画
   * @param {string} keyword - 关键词
   * @param {object} options - 搜索选项
   */
  async search(keyword, options = {}) {
    const {
      order = 'date_d',  // date_d: 新到旧, date: 旧到新, popular_d: 热门
      page = 1,
      mode = 'all'       // all, safe, r18
    } = options;

    const data = await this.client.get(`/search/artworks/${encodeURIComponent(keyword)}`, {
      word: keyword,
      p: page,
      lang: 'zh',
      order,
      mode
    }, {
      useCache: true,
      cacheType: 'search',
      cacheKey: `${keyword}_${order}_${page}`,
      cacheTTL: TTL.SEARCH
    });

    return data.body?.illustManga || data.body || { data: [] };
  }

  /**
   * 搜索用户
   */
  async searchUser(keyword, options = {}) {
    const { page = 1 } = options;

    const data = await this.client.get(`/search/user/${encodeURIComponent(keyword)}`, {
      nick: keyword,
      p: page,
      lang: 'zh'
    }, {
      useCache: true,
      cacheType: 'search',
      cacheKey: `user_${keyword}_${page}`,
      cacheTTL: TTL.SEARCH
    });

    return data.body || { users: [] };
  }

  /**
   * 搜索小说
   */
  async searchNovel(keyword, options = {}) {
    const {
      order = 'date_d',
      page = 1
    } = options;

    const data = await this.client.get(`/search/novels/${encodeURIComponent(keyword)}`, {
      word: keyword,
      p: page,
      lang: 'zh',
      order
    }, {
      useCache: true,
      cacheType: 'search',
      cacheKey: `novel_${keyword}_${page}`,
      cacheTTL: TTL.SEARCH
    });

    return data.body?.novel || { data: [] };
  }
}

module.exports = { SearchApi };