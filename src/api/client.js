const axios = require('axios');
const https = require('https');
const { FileCache, TTL } = require('../cache/file-cache');

/**
 * HTTP 客户端 - 限流 + 重试 + 直连切换
 * 使用 Pixiv Web API (www.pixiv.net/ajax)
 */
class ApiClient {
  constructor(config = {}) {
    this.phpSessId = config.phpSessId || process.env.PIXIV_PHPSESSID;
    this.accessToken = config.accessToken || process.env.PIXIV_ACCESS_TOKEN;
    
    // 直连 IP 映射 (学习自 PixEz)
    this.directHosts = {
      'www.pixiv.net': '210.140.131.223',
      'app-api.pixiv.net': '210.140.131.225'
    };
    
    this.useDirect = false;
    this.cache = new FileCache(config.cacheDir || './cache');
    
    // 限流配置：保守策略 20 次/分钟 = 3 秒/次
    this.rateLimit = {
      minInterval: 3000,  // 最小间隔 3 秒
      lastRequest: 0
    };
    
    // 重试配置
    this.retry = {
      maxAttempts: 3,
      baseDelay: 1000
    };
    
    this.setupClient();
  }

  setupClient() {
    const baseURL = this.useDirect 
      ? `https://${this.directHosts['www.pixiv.net']}/ajax`
      : 'https://www.pixiv.net/ajax';
    
    this.client = axios.create({
      baseURL,
      timeout: 15000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://www.pixiv.net/',
        'Cookie': `PHPSESSID=${this.phpSessId}`,
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8'
      },
      httpsAgent: this.useDirect 
        ? new https.Agent({ rejectUnauthorized: false }) 
        : undefined
    });

    // 智能拦截器：失败时自动切换直连
    this.client.interceptors.response.use(
      res => res,
      async (err) => {
        if (!err.config._isRetry && 
            (err.code === 'ECONNABORTED' || 
             err.code === 'ECONNREFUSED' ||
             err.response?.status >= 500)) {
          if (!this.useDirect) {
            console.log('⚠️ 常规访问受阻，启动直连引擎...');
            this.useDirect = true;
            this.setupClient();
            err.config._isRetry = true;
            err.config.baseURL = `https://${this.directHosts['www.pixiv.net']}/ajax`;
            return this.client(err.config);
          }
        }
        throw err;
      }
    );
  }

  /**
   * 限流等待
   */
  async waitForRateLimit() {
    const now = Date.now();
    const elapsed = now - this.rateLimit.lastRequest;
    
    if (elapsed < this.rateLimit.minInterval) {
      const waitTime = this.rateLimit.minInterval - elapsed;
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
    
    this.rateLimit.lastRequest = Date.now();
  }

  /**
   * 指数退避
   */
  async sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 核心请求方法
   */
  async request(method, path, params = {}, options = {}) {
    const { useCache = false, cacheType = 'search', cacheKey = null, cacheTTL = TTL.SEARCH } = options;
    
    // 检查缓存
    if (useCache && cacheKey) {
      const cached = this.cache.get(cacheType, cacheKey);
      if (cached) {
        console.log(`[Cache Hit] ${cacheType}:${cacheKey}`);
        return cached;
      }
    }

    // 限流等待
    await this.waitForRateLimit();

    let lastError = null;
    
    for (let attempt = 1; attempt <= this.retry.maxAttempts; attempt++) {
      try {
        const config = {
          method,
          url: path,
          params: method === 'GET' ? params : undefined,
          data: method === 'POST' ? params : undefined
        };

        const response = await this.client.request(config);
        
        // 成功则缓存
        if (useCache && cacheKey) {
          this.cache.set(cacheType, cacheKey, response.data, cacheTTL);
        }
        
        return response.data;
        
      } catch (error) {
        lastError = error;
        
        // 429 限流错误
        if (error.response?.status === 429) {
          console.log(`[Rate Limited] 等待 ${attempt * 5} 秒...`);
          await this.sleep(attempt * 5000);
          continue;
        }
        
        // 网络错误
        if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') {
          console.log(`[Network Error] 切换直连模式...`);
          this.useDirect = true;
          this.setupClient();
          await this.sleep(this.retry.baseDelay * attempt);
          continue;
        }
        
        // 客户端错误 (4xx) - 不重试，直接抛出
        if (error.response?.status >= 400 && error.response?.status < 500) {
          throw error;
        }
        
        // 服务器错误 (5xx) - 重试
        if (error.response?.status >= 500) {
          console.log(`[Server Error ${error.response.status}] 重试 ${attempt}/${this.retry.maxAttempts}`);
          await this.sleep(this.retry.baseDelay * Math.pow(2, attempt - 1));
          continue;
        }
        
        // 其他未知错误 - 重试一次
        if (attempt < 2) {
          console.log(`[Unknown Error] 重试 ${attempt}/${this.retry.maxAttempts}`);
          await this.sleep(this.retry.baseDelay);
          continue;
        }
        
        throw error;
      }
    }

    throw lastError || new Error('请求失败');
  }

  /**
   * GET 请求
   */
  async get(path, params = {}, options = {}) {
    return this.request('GET', path, params, options);
  }

  /**
   * POST 请求
   */
  async post(path, data = {}, options = {}) {
    return this.request('POST', path, data, options);
  }

  /**
   * 清理过期缓存
   */
  cleanCache() {
    return this.cache.cleanExpired();
  }

  /**
   * 获取缓存统计
   */
  getCacheStats() {
    return this.cache.getStats();
  }
}

module.exports = { ApiClient };