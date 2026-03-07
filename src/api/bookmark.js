const { ApiClient } = require('./client');
const { TTL } = require('../cache/file-cache');

/**
 * 收藏 API (Web API)
 */
class BookmarkApi {
  constructor(client) {
    this.client = client;
  }

  /**
   * 添加收藏
   * @param {number} illustId - 作品 ID
   * @param {boolean} isPrivate - 是否私密收藏
   * @param {string[]} tags - 收藏标签
   */
  async add(illustId, isPrivate = false, tags = []) {
    // 使用 bookmark_add.php 端点
    const data = await this.client.post(
      'https://www.pixiv.net/bookmark_add.php',
      new URLSearchParams({
        mode: 'add_illust_bookmark_by_id',
        illust_id: illustId,
        restrict: isPrivate ? 1 : 0,
        tags: tags.join(' ')
      }).toString(),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Referer': `https://www.pixiv.net/en/artworks/${illustId}`
        }
      }
    );

    return data;
  }

  /**
   * 取消收藏
   */
  async remove(illustId) {
    const data = await this.client.post('/rpc/delete_bookmark.php', {
      id: illustId
    });

    return data;
  }

  /**
   * 获取用户收藏列表
   * @param {number} userId - 用户 ID
   * @param {object} options - 选项
   */
  async getUserBookmarks(userId, options = {}) {
    const { 
      restrict = 'show',  // show: 公开, hide: 私密
      tag = '',
      offset = 0, 
      limit = 48 
    } = options;

    const data = await this.client.get(`/user/${userId}/illusts/bookmarks`, {
      tag,
      offset,
      limit,
      rest: restrict,
      lang: 'zh'
    }, {
      useCache: true,
      cacheType: 'user',
      cacheKey: `bookmarks_${userId}_${restrict}_${tag || 'all'}_${offset}`,
      cacheTTL: TTL.USER
    });

    return data.body || { bookmarks: [] };
  }

  /**
   * 获取收藏标签列表
   */
  async getBookmarkTags(userId, options = {}) {
    const { offset = 0, limit = 30 } = options;

    const data = await this.client.get(`/user/${userId}/bookmark-tags/illust`, {
      offset,
      limit,
      lang: 'zh'
    });

    return data.body || { tags: [] };
  }

  /**
   * 获取推荐作品（基于收藏）
   */
  async getRecommended(options = {}) {
    const { 
      limit = 18,
      content = 'illust'
    } = options;

    const data = await this.client.get('/top/illust', {
      mode: 'all',
      lang: 'zh'
    }, {
      useCache: true,
      cacheType: 'search',
      cacheKey: `recommended_${content}`,
      cacheTTL: TTL.SEARCH
    });

    return data.body?.thumbnails?.illust || [];
  }
}

module.exports = { BookmarkApi };