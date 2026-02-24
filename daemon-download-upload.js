const { PixivApiV3 } = require('./src/pixiv-api');
const path = require('path');
const fs = require('fs');
const axios = require('axios');

// 配置
const CONFIG = {
  userId: '17615640',
  downloadDir: path.join(__dirname, 'pixiv-collection'),
  logFile: '/var/log/pixiv-upload.log',
  progressFile: '/tmp/pixiv-progress.json',
  webdav: {
    url: 'https://alist.mlx001.de/dav/115/shinobu_backup/pixiv-collection-20260223-files',
    user: 'MLX',
    pass: 'ypr6BNB8zch2wge-pgc'
  }
};

// 日志函数
function log(message, type = 'info') {
  const timestamp = new Date().toISOString();
  const line = `[${timestamp}] [${type.toUpperCase()}] ${message}\n`;
  fs.appendFileSync(CONFIG.logFile, line);
  console.log(line.trim());
}

// 保存进度
function saveProgress(data) {
  fs.writeFileSync(CONFIG.progressFile, JSON.stringify(data, null, 2));
}

// 读取进度
function loadProgress() {
  if (fs.existsSync(CONFIG.progressFile)) {
    return JSON.parse(fs.readFileSync(CONFIG.progressFile, 'utf8'));
  }
  return { offset: 0, totalDownloaded: 0, totalUploaded: 0, failed: [] };
}

// 创建 WebDAV 目录
async function createWebDAVDir() {
  try {
    await axios({
      method: 'MKCOL',
      url: CONFIG.webdav.url,
      auth: { username: CONFIG.webdav.user, password: CONFIG.webdav.pass },
      timeout: 30000
    });
    log('WebDAV 目录已创建');
  } catch (e) {
    // 目录可能已存在
  }
}

// 下载文件
async function downloadFile(url, localPath) {
  const response = await axios({
    method: 'GET',
    url: url,
    headers: {
      'Referer': 'https://www.pixiv.net/',
      'User-Agent': 'Mozilla/5.0'
    },
    responseType: 'stream',
    timeout: 120000
  });
  
  const writer = fs.createWriteStream(localPath);
  response.data.pipe(writer);
  
  return new Promise((resolve, reject) => {
    writer.on('finish', resolve);
    writer.on('error', reject);
  });
}

// 上传到 WebDAV
async function uploadToWebDAV(localPath, remoteFileName) {
  const remoteUrl = `${CONFIG.webdav.url}/${encodeURIComponent(remoteFileName)}`;
  
  await axios({
    method: 'PUT',
    url: remoteUrl,
    data: fs.createReadStream(localPath),
    auth: { username: CONFIG.webdav.user, password: CONFIG.webdav.pass },
    headers: { 'Content-Type': 'application/octet-stream' },
    timeout: 120000,
    maxBodyLength: Infinity,
    maxContentLength: Infinity
  });
}

// 主循环
async function main() {
  const api = new PixivApiV3();
  const progress = loadProgress();
  
  // 确保目录存在
  if (!fs.existsSync(CONFIG.downloadDir)) {
    fs.mkdirSync(CONFIG.downloadDir, { recursive: true });
  }
  
  await createWebDAVDir();
  
  log('========================================');
  log('🌀 Pixiv 全量收藏下载上传守护进程启动');
  log(`📁 下载目录: ${CONFIG.downloadDir}`);
  log(`☁️  WebDAV: ${CONFIG.webdav.url}`);
  log(`📊 当前进度: 已处理 ${progress.offset} 张, 已上传 ${progress.totalUploaded} 张`);
  log('========================================');
  
  let hasMore = true;
  let pageCount = 0;
  
  while (hasMore) {
    try {
      pageCount++;
      log(`📖 获取第 ${pageCount} 页 (offset: ${progress.offset})...`);
      
      const result = await api.getBookmarks(CONFIG.userId, progress.offset);
      const works = result.works || [];
      
      if (works.length === 0) {
        hasMore = false;
        log('✅ 已获取全部收藏！');
        break;
      }
      
      const safeWorks = works.filter(img => img.xRestrict === 0);
      log(`🎨 本页 ${works.length} 张作品，安全模式 ${safeWorks.length} 张`);
      
      for (const work of safeWorks) {
        try {
          const detail = await api.getDetail(work.id);
          const artistName = detail.userName.replace(/[\\/:*?"<>|]/g, '_');
          const workTitle = work.title.replace(/[\\/:*?"<>|]/g, '_');
          const fileName = `${workTitle} - ${artistName} - ${work.id}`;
          
          if (detail.illustType === 2) {
            log(`  ⏭️ 跳过动图: ${fileName}`);
            continue;
          }
          
          const url = detail.urls.original;
          const ext = url.split('.').pop();
          const localPath = path.join(CONFIG.downloadDir, `${fileName}.${ext}`);
          
          // 检查是否已下载
          let needDownload = true;
          if (fs.existsSync(localPath)) {
            const stats = fs.statSync(localPath);
            if (stats.size > 1000) {
              needDownload = false;
            }
          }
          
          // 下载
          if (needDownload) {
            log(`  ⬇️ 下载: ${fileName}`);
            await downloadFile(url, localPath);
            progress.totalDownloaded++;
          } else {
            log(`  ⏭️ 本地已存在: ${fileName}`);
          }
          
          // 上传
          log(`  ⬆️ 上传: ${fileName}`);
          await uploadToWebDAV(localPath, `${fileName}.${ext}`);
          progress.totalUploaded++;
          log(`  ✅ 上传成功 (累计: ${progress.totalUploaded} 张)`);
          
          // 保存进度
          saveProgress(progress);
          
          // 延迟避免触发限制
          await new Promise(r => setTimeout(r, 800));
          
        } catch (e) {
          log(`  ❌ 处理失败 [${work.id}]: ${e.message}`, 'error');
          progress.failed.push({ id: work.id, error: e.message });
          saveProgress(progress);
        }
      }
      
      progress.offset += works.length;
      saveProgress(progress);
      
      log(`📊 第 ${pageCount} 页完成，累计上传: ${progress.totalUploaded} 张`);
      
      // 每页完成后暂停一下
      await new Promise(r => setTimeout(r, 2000));
      
    } catch (e) {
      log(`❌ 获取收藏夹失败: ${e.message}`, 'error');
      // 等待后重试
      await new Promise(r => setTimeout(r, 10000));
    }
  }
  
  log('========================================');
  log('✅ 全部完成！');
  log(`📊 总下载: ${progress.totalDownloaded} 张`);
  log(`📊 总上传: ${progress.totalUploaded} 张`);
  log(`❌ 失败: ${progress.failed.length} 张`);
  log('========================================');
}

// 启动
main().catch(e => {
  log(`❌ 致命错误: ${e.message}`, 'error');
  process.exit(1);
});