const { ApiClient } = require('./client');
const { TTL } = require('../cache/file-cache');

/**
 * 用户/画师 API (Web API)
 */
class UserApi {
  constructor(client) {
    this.client = client;
  }

  /**
   * 获取用户详情
   * @param {number} userId - 用户 ID
   */
  async getDetail(userId) {
    const data = await this.client.get(`/user/${userId}`, {
      full: 1,
      lang: 'zh'
    }, {
      useCache: true,
      cacheType: 'user',
      cacheKey: String(userId),
      cacheTTL: TTL.USER
    });

    return data.body;
  }

  /**
   * 获取画师作品列表
   * @param {number} userId - 画师 ID
   * @param {object} options - 选项
   */
  async getIllusts(userId, options = {}) {
    const { type = 'illusts', offset = 0, limit = 30 } = options;

    const data = await this.client.get(`/user/${userId}/profile/${type}`, {
      offset,
      limit,
      lang: 'zh'
    }, {
      useCache: true,
      cacheType: 'user',
      cacheKey: `illusts_${userId}_${type}_${offset}`,
      cacheTTL: TTL.USER
    });

    return data.body || { works: [] };
  }

  /**
   * 获取画师所有作品 ID
   */
  async getAllIllustIds(userId) {
    const data = await this.client.get(`/user/${userId}/profile/all`, {
      lang: 'zh'
    }, {
      useCache: true,
      cacheType: 'user',
      cacheKey: `all_${userId}`,
      cacheTTL: TTL.USER
    });

    return data.body || { illusts: [], manga: [] };
  }

  /**
   * 获取画师小说列表
   */
  async getNovels(userId, options = {}) {
    const { offset = 0, limit = 30 } = options;

    const data = await this.client.get(`/user/${userId}/novels`, {
      offset,
      limit,
      lang: 'zh'
    }, {
      useCache: true,
      cacheType: 'user',
      cacheKey: `novels_${userId}_${offset}`,
      cacheTTL: TTL.USER
    });

    return data.body || { novels: [] };
  }

  /**
   * 关注用户
   * @param {number} userId - 要关注的用户 ID
   * @param {boolean} isPrivate - 是否私密关注
   */
  async follow(userId, isPrivate = false) {
    const data = await this.client.post('/user/follow/add', {
      user_id: userId,
      restrict: isPrivate ? 1 : 0
    });

    return data;
  }

  /**
   * 取消关注
   */
  async unfollow(userId) {
    const data = await this.client.post('/user/follow/delete', {
      user_id: userId
    });

    return data;
  }
}

module.exports = { UserApi };