const { PixivApiV3 } = require('./src/pixiv-api');
const { PixivDownloader } = require('./src/downloader');
const path = require('path');
const fs = require('fs');

async function downloadAllBookmarks() {
  const userId = '17615640';
  const api = new PixivApiV3();
  const downloadDir = path.join(__dirname, 'pixiv-collection');
  
  // 创建下载目录
  if (!fs.existsSync(downloadDir)) {
    fs.mkdirSync(downloadDir, { recursive: true });
  }
  
  console.log('🌀 开始批量下载收藏夹...');
  console.log(`📁 下载目录: ${downloadDir}`);
  
  let offset = 0;
  let totalDownloaded = 0;
  let hasMore = true;
  
  while (hasMore && totalDownloaded < 200) { // 限制最多200张
    try {
      const result = await api.getBookmarks(userId, offset);
      const works = result.works || [];
      
      if (works.length === 0) {
        hasMore = false;
        break;
      }
      
      // 只下载安全模式 (xRestrict === 0)
      const safeWorks = works.filter(img => img.xRestrict === 0);
      
      for (const work of safeWorks) {
        try {
          const detail = await api.getDetail(work.id);
          const artistName = detail.userName.replace(/[\\/:*?"<>|]/g, '_'); // 清理非法字符
          const workTitle = work.title.replace(/[\\/:*?"<>|]/g, '_');
          const fileName = `${workTitle} - ${artistName} - ${work.id}`;
          
          console.log(`⬇️ 下载: ${fileName}`);
          
          if (detail.illustType === 2) {
            // 动图跳过或特殊处理
            console.log(`  ⚠️ 跳过动图: ${workTitle}`);
          } else {
            const url = detail.urls.original;
            const ext = url.split('.').pop();
            const filePath = path.join(downloadDir, `${fileName}.${ext}`);
            
            // 检查是否已存在
            if (fs.existsSync(filePath)) {
              console.log(`  ⏭️ 已存在，跳过`);
            } else {
              const downloader = new PixivDownloader(downloadDir);
              // 修改下载器以使用自定义文件名
              await downloadWithCustomName(downloader, work.id, url, filePath);
              console.log(`  ✅ 完成`);
              totalDownloaded++;
            }
          }
          
          // 小延迟避免触发速率限制
          await new Promise(r => setTimeout(r, 1000));
          
        } catch (e) {
          console.error(`  ❌ 下载失败 [${work.id}]: ${e.message}`);
        }
      }
      
      offset += works.length;
      console.log(`📊 进度: ${totalDownloaded} 张已下载`);
      
    } catch (e) {
      console.error(`❌ 获取收藏夹失败: ${e.message}`);
      break;
    }
  }
  
  console.log(`\n✅ 批量下载完成！共 ${totalDownloaded} 张`);
  console.log(`📁 保存位置: ${downloadDir}`);
  
  return downloadDir;
}

async function downloadWithCustomName(downloader, illustId, url, customPath) {
  const axios = require('axios');
  const fs = require('fs');
  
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
  
  const writer = fs.createWriteStream(customPath);
  response.data.pipe(writer);
  
  return new Promise((resolve, reject) => {
    writer.on('finish', resolve);
    writer.on('error', reject);
  });
}

downloadAllBookmarks().catch(console.error);