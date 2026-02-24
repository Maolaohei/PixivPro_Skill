const { PixivApiV3 } = require('./src/pixiv-api');
const path = require('path');
const fs = require('fs');
const axios = require('axios');
const { execSync } = require('child_process');

// WebDAV 配置
const WEBDAV_URL = 'https://alist.mlx001.de/dav/115/shinobu_backup/pixiv-collection-20260223-files';
const WEBDAV_USER = 'MLX';
const WEBDAV_PASS = 'ypr6BNB8zch2wge-pgc';

async function downloadAndUploadAll() {
  const userId = '17615640';
  const api = new PixivApiV3();
  const downloadDir = path.join(__dirname, 'pixiv-collection');
  
  // 确保下载目录存在
  if (!fs.existsSync(downloadDir)) {
    fs.mkdirSync(downloadDir, { recursive: true });
  }
  
  console.log('🌀 开始批量下载并直接上传收藏夹...');
  console.log(`📁 下载目录: ${downloadDir}`);
  console.log(`☁️  WebDAV: ${WEBDAV_URL}`);
  
  // 创建 WebDAV 目录
  await createWebDAVDir();
  
  let offset = 0;
  let totalDownloaded = 0;
  let totalUploaded = 0;
  let hasMore = true;
  
  while (hasMore) {
    try {
      console.log(`\n📖 获取收藏夹页面 (offset: ${offset})...`);
      const result = await api.getBookmarks(userId, offset);
      const works = result.works || [];
      
      if (works.length === 0) {
        hasMore = false;
        console.log('✅ 已获取全部收藏！');
        break;
      }
      
      // 只下载安全模式 (xRestrict === 0)
      const safeWorks = works.filter(img => img.xRestrict === 0);
      console.log(`🎨 本页 ${works.length} 张，安全模式 ${safeWorks.length} 张`);
      
      for (const work of safeWorks) {
        try {
          const detail = await api.getDetail(work.id);
          const artistName = detail.userName.replace(/[\\/:*?"<>|]/g, '_');
          const workTitle = work.title.replace(/[\\/:*?"<>|]/g, '_');
          const fileName = `${workTitle} - ${artistName} - ${work.id}`;
          
          if (detail.illustType === 2) {
            console.log(`  ⏭️ 跳过动图: ${fileName}`);
            continue;
          }
          
          const url = detail.urls.original;
          const ext = url.split('.').pop();
          const localPath = path.join(downloadDir, `${fileName}.${ext}`);
          const remoteFileName = `${fileName}.${ext}`;
          
          // 检查本地是否已存在
          if (fs.existsSync(localPath)) {
            const stats = fs.statSync(localPath);
            if (stats.size > 1000) {
              console.log(`  ⏭️ 本地已存在: ${fileName}`);
              // 直接上传
              await uploadToWebDAV(localPath, remoteFileName);
              totalUploaded++;
              continue;
            }
          }
          
          // 下载
          console.log(`  ⬇️ 下载: ${fileName}`);
          await downloadFile(url, localPath);
          totalDownloaded++;
          
          // 直接上传到 WebDAV
          console.log(`  ⬆️ 上传: ${fileName}`);
          await uploadToWebDAV(localPath, remoteFileName);
          totalUploaded++;
          
          // 小延迟避免触发速率限制
          await new Promise(r => setTimeout(r, 500));
          
        } catch (e) {
          console.error(`  ❌ 处理失败 [${work.id}]: ${e.message}`);
        }
      }
      
      offset += works.length;
      console.log(`📊 累计: ${totalUploaded} 张已上传`);
      
      // 每10张暂停一下
      if (offset % 48 === 0) {
        console.log('⏸️  暂停 3 秒避免触发限制...');
        await new Promise(r => setTimeout(r, 3000));
      }
      
    } catch (e) {
      console.error(`❌ 获取收藏夹失败: ${e.message}`);
      break;
    }
  }
  
  console.log(`\n✅ 全部完成！`);
  console.log(`📊 新下载: ${totalDownloaded} 张`);
  console.log(`📊 总上传: ${totalUploaded} 张`);
  console.log(`☁️  WebDAV: ${WEBDAV_URL}/`);
}

async function downloadFile(url, localPath) {
  const response = await axios({
    method: 'GET',
    url: url,
    headers: {
      'Referer': 'https://www.pixiv.net/',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    },
    responseType: 'stream',
    timeout: 60000
  });
  
  const writer = fs.createWriteStream(localPath);
  response.data.pipe(writer);
  
  return new Promise((resolve, reject) => {
    writer.on('finish', resolve);
    writer.on('error', reject);
  });
}

async function createWebDAVDir() {
  try {
    await axios({
      method: 'MKCOL',
      url: WEBDAV_URL,
      auth: { username: WEBDAV_USER, password: WEBDAV_PASS },
      timeout: 10000
    });
    console.log('✅ WebDAV 目录已创建');
  } catch (e) {
    // 目录可能已存在
  }
}

async function uploadToWebDAV(localPath, remoteFileName) {
  const remoteUrl = `${WEBDAV_URL}/${encodeURIComponent(remoteFileName)}`;
  
  try {
    await axios({
      method: 'PUT',
      url: remoteUrl,
      data: fs.createReadStream(localPath),
      auth: { username: WEBDAV_USER, password: WEBDAV_PASS },
      headers: {
        'Content-Type': 'application/octet-stream'
      },
      timeout: 60000,
      maxBodyLength: Infinity,
      maxContentLength: Infinity
    });
    console.log(`    ✅ 上传成功`);
  } catch (e) {
    console.error(`    ❌ 上传失败: ${e.message}`);
    throw e;
  }
}

downloadAndUploadAll().catch(e => {
  console.error('❌ 脚本执行失败:', e);
  process.exit(1);
});