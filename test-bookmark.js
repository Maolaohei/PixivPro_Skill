const axios = require('axios');

async function addBookmark(illustId, restrict = 0) {
  const phpSessId = process.env.PIXIV_PHPSESSID;
  
  if (!phpSessId) {
    throw new Error('PIXIV_PHPSESSID not set');
  }

  try {
    // 使用 bookmark_add.php 端点
    const response = await axios.post(
      'https://www.pixiv.net/bookmark_add.php',
      new URLSearchParams({
        mode: 'add_illust_bookmark_by_id',
        illust_id: illustId,
        restrict: restrict
      }).toString(),
      {
        headers: {
          'Cookie': `PHPSESSID=${phpSessId}`,
          'Referer': `https://www.pixiv.net/en/artworks/${illustId}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        },
        maxRedirects: 0,
        validateStatus: (status) => status >= 200 && status < 400
      }
    );
    
    return response.data;
  } catch (e) {
    if (e.response) {
      console.log('Status:', e.response.status);
      console.log('Headers:', JSON.stringify(e.response.headers, null, 2));
      console.log('Data:', e.response.data);
    }
    throw e;
  }
}

const illustId = process.argv[2];
const restrict = process.argv[3] === 'private' ? 1 : 0;

if (!illustId) {
  console.log('Usage: node test-bookmark.js <illust_id> [public|private]');
  process.exit(1);
}

addBookmark(illustId, restrict)
  .then(data => {
    console.log('✅ 收藏成功:', data);
  })
  .catch(err => {
    console.log('❌ 收藏失败:', err.message);
  });
