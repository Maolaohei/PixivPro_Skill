const { ApiClient } = require('./client');
const { TTL } = require('../cache/file-cache');

/**
 * 作品详情 API (Web API)
 */
class ArtworkApi {
  constructor(client) {
    this.client = client;
  }

  /**
   * 获取作品详情
   * @param {number} illustId - 作品 ID
   */
  async getDetail(illustId) {
    const data = await this.client.get(`/illust/${illustId}`, {
      lang: 'zh'
    }, {
      useCache: true,
      cacheType: 'artwork',
      cacheKey: String(illustId),
      cacheTTL: TTL.ARTWORK
    });

    return data.body;
  }

  /**
   * 批量获取作品详情
   * @param {number[]} illustIds - 作品 ID 列表
   */
  async getDetails(illustIds) {
    const results = [];
    
    for (const id of illustIds) {
      try {
        const detail = await this.getDetail(id);
        results.push(detail);
      } catch (e) {
        console.error(`获取作品 ${id} 失败: ${e.message}`);
      }
    }
    
    return results;
  }

  /**
   * 获取相关作品
   * @param {number} illustId - 作品 ID
   */
  async getRelated(illustId, options = {}) {
    const { limit = 18 } = options;

    const data = await this.client.get(`/illust/${illustId}/recommend/init`, {
      limit,
      lang: 'zh'
    }, {
      useCache: true,
      cacheType: 'artwork',
      cacheKey: `related_${illustId}`,
      cacheTTL: TTL.SEARCH
    });

    return data.body?.illusts || [];
  }

  /**
   * 获取作品评论
   */
  async getComments(illustId, options = {}) {
    const { offset = 0, limit = 50 } = options;

    const data = await this.client.get(`/illusts/comments/${illustId}`, {
      offset,
      limit,
      lang: 'zh'
    });

    return data.body;
  }

  /**
   * 获取动图信息
   */
  async getUgoiraMetadata(illustId) {
    const data = await this.client.get(`/illust/${illustId}/ugoira_meta`, {
      lang: 'zh'
    }, {
      useCache: true,
      cacheType: 'artwork',
      cacheKey: `ugoira_${illustId}`,
      cacheTTL: TTL.ARTWORK
    });

    return data.body;
  }

  /**
   * 获取作品页面数据（包含所有尺寸图片）
   */
  async getPages(illustId) {
    const data = await this.client.get(`/illust/${illustId}/pages`, {
      lang: 'zh'
    }, {
      useCache: true,
      cacheType: 'artwork',
      cacheKey: `pages_${illustId}`,
      cacheTTL: TTL.ARTWORK
    });

    return data.body;
  }

  /**
   * 下载作品图片
   * @param {number} illustId - 作品 ID
   * @param {object} options - 下载选项
   * @param {string} options.dir - 下载目录
   * @param {string} options.size - 图片尺寸 (original, regular, small)
   * @returns {Promise<string[]>} 下载的文件路径列表
   */
  async download(illustId, options = {}) {
    const axios = require('axios');
    const fs = require('fs');
    const path = require('path');
    
    const { dir = './downloads', size = 'original' } = options;
    
    // 获取作品详情
    const detail = await this.getDetail(illustId);
    if (!detail) {
      throw new Error(`作品 ${illustId} 不存在`);
    }
    
    // 创建下载目录
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    
    // 获取图片 URL
    let urls = [];
    if (detail.pageCount === 1) {
      // 单图
      urls = [{
        url: detail.urls[size] || detail.urls.original,
        page: 0
      }];
    } else {
      // 多图
      const pages = await this.getPages(illustId);
      urls = pages.map((p, i) => ({
        url: p.urls[size] || p.urls.original,
        page: i
      }));
    }
    
    // 下载图片
    const downloaded = [];
    for (const { url, page } of urls) {
      const ext = url.split('.').pop().split('?')[0];
      const fileName = `${illustId}_p${page}.${ext}`;
      const filePath = path.join(dir, fileName);
      
      // 检查是否已存在
      if (fs.existsSync(filePath)) {
        console.log(`  ⏭️ 已存在: ${fileName}`);
        downloaded.push(filePath);
        continue;
      }
      
      console.log(`  ⬇️ 下载: ${fileName}`);
      
      const response = await axios({
        method: 'GET',
        url,
        responseType: 'arraybuffer',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Referer': 'https://www.pixiv.net/'
        }
      });
      
      fs.writeFileSync(filePath, response.data);
      downloaded.push(filePath);
    }
    
    return downloaded;
  }
}

module.exports = { ArtworkApi };