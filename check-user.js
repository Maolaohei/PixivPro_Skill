const { PixivApiV3 } = require('./src/pixiv-api');

async function getUserId() {
  const api = new PixivApiV3();
  
  try {
    // 尝试获取推荐页面，通常包含当前用户信息
    const result = await api.getRecommended();
    console.log('✅ 连接成功!');
    
    // 尝试查找用户信息
    if (result.pickup && result.pickup.user) {
      console.log('🎨 用户ID:', result.pickup.user.id);
      console.log('👤 用户名:', result.pickup.user.name);
    } else {
      console.log('ℹ️ 响应结构:', Object.keys(result));
    }
  } catch (e) {
    console.error('❌ 获取失败:', e.message);
  }
}

getUserId();