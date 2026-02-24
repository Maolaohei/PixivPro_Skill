const axios = require('axios');
const fs = require('fs');
const path = require('path');
const v8 = require('v8');
const { execSync } = require('child_process');

class PixivDownloader {
  constructor(downloadDir = './downloads', options = {}) {
    this.downloadDir = downloadDir;
    this.options = {
      maxConcurrent: options.maxConcurrent || 3,
      memoryLimitPercent: options.memoryLimitPercent || 0.85, // 85% 内存占用警告
      timeout: options.timeout || 30000,
      ...options
    };
    if (!fs.existsSync(downloadDir)) fs.mkdirSync(downloadDir, { recursive: true });
    this.activeDownloads = 0;
  }

  /**
   * 检查系统内存状态，防止 OOM
   */
  async checkHealth() {
    const stats = v8.getHeapStatistics();
    const used = stats.used_heap_size;
    const total = stats.heap_size_limit;
    const ratio = used / total;

    if (ratio > this.options.memoryLimitPercent) {
      console.warn(`⚠️ 内存告急 (${(ratio * 100).toFixed(1)}%)，正在排队等待回收...`);
      await new Promise(r => setTimeout(r, 2000)); // 等待 2 秒让 GC 干活
      return this.checkHealth(); 
    }
    return true;
  }

  /**
   * 媒体 URL 预检机制 (HEAD 请求)
   */
  async precheckUrl(url, headers) {
    try {
      console.log(`🔍 正在预检媒体链路: ${url.substring(0, 60)}...`);
      const response = await axios({
        url,
        method: 'HEAD',
        headers,
        timeout: 8000 // 预检限时 8 秒
      });
      return response.status === 200;
    } catch (e) {
      console.error(`❌ 预检失败 (404/Timeout): ${e.message}`);
      return false;
    }
  }

  async download(illustId, url, referer = 'https://www.pixiv.net/') {
    // 1. 内存防护
    await this.checkHealth();

    const headers = { 
      'Referer': referer, 
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' 
    };

    // 2. 媒体预检
    const isAlive = await this.precheckUrl(url, headers);
    if (!isAlive) {
      throw new Error(`MediaFetchError: URL ${url} is invalid (404 or Timeout)`);
    }

    // 3. 并发控制
    while (this.activeDownloads >= this.options.maxConcurrent) {
      await new Promise(r => setTimeout(r, 1000));
    }
    this.activeDownloads++;

    try {
      const fileName = `${illustId}_${path.basename(new URL(url).pathname)}`;
      const savePath = path.join(this.downloadDir, fileName);

      console.log(`⬇️ 开始下载: ${fileName} (当前并发: ${this.activeDownloads})`);
      const response = await axios({
        url,
        method: 'GET',
        responseType: 'stream',
        headers,
        timeout: this.options.timeout
      });

      const writer = fs.createWriteStream(savePath);
      response.data.pipe(writer);

      return await new Promise((resolve, reject) => {
        writer.on('finish', () => {
          this.activeDownloads--;
          resolve(savePath);
        });
        writer.on('error', (err) => {
          this.activeDownloads--;
          reject(err);
        });
      });
    } catch (e) {
      this.activeDownloads--;
      throw e;
    }
  }

  /**
   * 真正的动图转换
   */
  async convertUgoira(illustId, zipUrl, framesMeta) {
    const zipPath = await this.download(illustId, zipUrl);
    const extractDir = path.join(this.downloadDir, illustId);
    
    console.log(`📦 正在解压动图包: ${illustId}`);
    if (!fs.existsSync(extractDir)) fs.mkdirSync(extractDir);
    execSync(`unzip -o ${zipPath} -d ${extractDir}`);

    const gifPath = path.join(this.downloadDir, `${illustId}.gif`);
    
    const delay = (framesMeta && framesMeta[0]) ? framesMeta[0].delay : 50;
    console.log(`🎞️ 正在使用 FFmpeg 合并为 GIF (延迟: ${delay}ms)`);
    
    try {
      // 增加内存预检
      await this.checkHealth();
      execSync(`ffmpeg -f image2 -framerate ${1000/delay} -i ${extractDir}/%06d.jpg -y ${gifPath}`, { stdio: 'ignore' });
      console.log(`✅ 动图转换成功: ${gifPath}`);
      return gifPath;
    } catch (e) {
      console.error(`❌ FFmpeg 转换失败: ${e.message}`);
      return null;
    }
  }
}

module.exports = { PixivDownloader };
