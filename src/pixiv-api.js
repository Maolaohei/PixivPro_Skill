const axios = require('axios');

/**
 * Pixiv Pro API V3.1 - 智能直连进化版
 * 策略：能正常访问就不切换，出问题才启动直连
 */
class PixivApiV3 {
  constructor(config = {}) {
    this.phpSessId = config.phpSessId || process.env.PIXIV_PHPSESSID;
    this.accessToken = config.accessToken || process.env.PIXIV_ACCESS_TOKEN;
    
    // 直连 IP 映射 (学习自 PixEz)
    this.directHosts = {
      'www.pixiv.net': '210.140.131.223',
      'app-api.pixiv.net': '210.140.131.225'
    };
    
    this.useDirect = false; // 默认不走直连
    this.setupClient();
  }

  setupClient() {
    const baseURL = this.useDirect 
      ? `https://${this.directHosts['www.pixiv.net']}/ajax`
      : 'https://www.pixiv.net/ajax';
    
    this.client = axios.create({
      baseURL,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Referer': 'https://www.pixiv.net/',
        'Cookie': `PHPSESSID=${this.phpSessId}`,
        'Authorization': `Bearer ${this.accessToken}`,
        'Host': 'www.pixiv.net' // 直连时必须带 Host 头
      },
      timeout: 10000,
      httpsAgent: this.useDirect ? new (require('https').Agent)({ rejectUnauthorized: false }) : undefined
    });

    // 智能拦截器：失败时自动切换直连
    this.client.interceptors.response.use(
      res => res,
      async (err) => {
        if (!err.config._isRetry && (err.code === 'ECONNABORTED' || err.response?.status >= 500)) {
          if (!this.useDirect) {
            console.log('⚠️ 常规访问受阻，正在启动“怪异之王”直连引擎...');
            this.useDirect = true;
            this.setupClient(); // 重建 client 走直连
            err.config._isRetry = true;
            return this.client(err.config);
          }
        }
        throw err;
      }
    );
  }

  async search(keyword, page = 1, options = {}) {
    const response = await this.client.get(`/search/artworks/${encodeURIComponent(keyword)}`, {
      params: { 
        word: keyword, 
        p: page, 
        lang: 'zh',
        order: options.sort || 'date_d'
      }
    });
    return response.data.body.illustManga;
  }

  async getDetail(illustId) {
    const response = await this.client.get(`/illust/${illustId}`);
    return response.data.body;
  }

  async getUgoiraMeta(illustId) {
    const response = await this.client.get(`/illust/${illustId}/ugoira_meta`);
    return response.data.body;
  }

  async getRecommended() {
    const response = await this.client.get('/top/illust', { params: { mode: 'all', lang: 'zh' } });
    return response.data.body;
  }

  /**
   * 获取用户收藏夹 (带分页)
   */
  async getBookmarks(userId, offset = 0) {
    try {
      const response = await this.client.get(`/user/${userId}/illusts/bookmarks`, {
        params: { 
          tag: '', 
          offset, 
          limit: 48, 
          rest: 'show', 
          lang: 'zh' 
        }
      });
      return response.data.body;
    } catch (e) {
      throw new Error(`获取收藏夹失败: ${e.message}`);
    }
  }

  /**
   * 收藏作品
   */
  async addBookmark(illustId, restrict = 'public') {
    try {
      // 使用 bookmark_add.php 端点 (ajax API 已废弃)
      const response = await this.client.post(
        'https://www.pixiv.net/bookmark_add.php',
        new URLSearchParams({
          mode: 'add_illust_bookmark_by_id',
          illust_id: illustId,
          restrict: restrict === 'private' ? 1 : 0
        }).toString(),
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Referer': `https://www.pixiv.net/en/artworks/${illustId}`
          }
        }
      );
      return response.data;
    } catch (e) {
      throw new Error(`收藏失败: ${e.message}`);
    }
  }
}

module.exports = { PixivApiV3 };
