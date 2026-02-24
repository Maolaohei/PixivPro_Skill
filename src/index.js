const { PixivApiV3 } = require('./pixiv-api');
const { PixivDownloader } = require('./downloader');
const path = require('path');

async function main() {
  const args = process.argv.slice(2);
  const action = args[0];
  const param = args[1];

  const api = new PixivApiV3();
  const downloader = new PixivDownloader(path.join(__dirname, '../downloads'));

  try {
    console.log(`🌀 Pixiv Pro 3.1: Absolute Zero - 运行指令: ${action}`);
    
    if (action === 'search') {
      const minBookmarks = args.includes('--min') ? parseInt(args[args.indexOf('--min')+1]) : 0;
      const maxResults = args.includes('--limit') ? parseInt(args[args.indexOf('--limit')+1]) : 10;
      const sortBy = args.includes('--sort') ? args[args.indexOf('--sort')+1] : 'date_d';
      
      const illustsData = await api.search(param, 1, { sort: sortBy });
      let illusts = illustsData.data || [];
      
      if (minBookmarks > 0) {
        illusts = illusts.filter(img => img.bookmarkCount >= minBookmarks);
      }

      console.log(`✅ 搜索完成！(找到 ${illusts.length} 条符合条件, 排序: ${sortBy})`);
      illusts.slice(0, maxResults).forEach(img => {
        const isAI = img.aiType === 2 ? '🤖' : '🎨';
        console.log(`- [${isAI} ${img.id}] ${img.title} | ❤️ ${img.bookmarkCount} | by ${img.userName}`);
      });
    } else if (action === 'recommend') {
      const result = await api.getRecommended();
      console.log('✨ 为汝精选的 5 张大作：');
      result.thumbnails.illust.slice(0, 5).forEach(img => console.log(`- [${img.id}] ${img.title}`));
    } else if (action === 'follow') {
      const result = await api.getFollowLatest();
      console.log('🔔 关注画师最新动态：');
      result.thumbnails.illust.slice(0, 5).forEach(img => console.log(`- [${img.id}] ${img.title}`));
    } else if (action === 'bookmarks') {
      const userId = param || '17615640';
      const limit = args.includes('--limit') ? parseInt(args[args.indexOf('--limit')+1]) : 10;
      const result = await api.getBookmarks(userId);
      console.log(`📂 收藏夹精选 (安全模式已开启，显示 ${limit} 张)：`);
      result.works.filter(img => img.xRestrict === 0).slice(0, limit).forEach((img, idx) => {
        console.log(`${idx + 1}. [${img.id}] ${img.title} | ❤️ ${img.bookmarkCount} | 🏷️ ${img.tags.slice(0, 3).join(', ')}${img.tags.length > 3 ? '...' : ''}`);
      });
    } else if (action === 'detail') {
      const img = await api.getDetail(param);
      console.log('🖼️ 深度详情：');
      console.log(`✨ 标题: ${img.title} | ❤️ ${img.bookmarkCount} | 🏷️ ${img.tags.tags.map(t=>t.tag).join(', ')}`);
    } else if (action === 'download') {
      const detail = await api.getDetail(param);
      if (detail.illustType === 2) {
        console.log(`🎞️ 检测到动图 (Ugoira: ${param}), 正在获取元数据...`);
        const meta = await api.getUgoiraMeta(param);
        console.log(`⬇️ 准备下载原始 ZIP 并转换为 GIF...`);
        const gifPath = await downloader.convertUgoira(param, meta.src, meta.frames);
        if (gifPath) {
          console.log(`✅ 转换完成: ${gifPath}`);
          console.log(`MEDIA:${path.resolve(gifPath)}`);
        }
      } else {
        const url = detail.urls.original;
        console.log(`⬇️ 正在下载静态原图: ${param}...`);
        const filePath = await downloader.download(param, url);
        console.log(`✅ 下载完成: ${filePath}`);
        console.log(`MEDIA:${path.resolve(filePath)}`);
      }
    } else {
      console.log('用法: node src/index.js [search|recommend|follow|detail|download] <参数>');
    }
  } catch (e) {
    console.error(`❌ V3 运行失败: ${e.message}`);
  }
}

main();
