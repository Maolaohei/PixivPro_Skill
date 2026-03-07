/**
 * 输出格式化工具
 * 适配 Pixiv Web API 字段
 */
class Formatter {
  /**
   * 获取收藏数（兼容多种字段名）
   */
  static getBookmarkCount(illust) {
    return illust.bookmarkCount || illust.total_bookmarks || illust.bookmarks || 0;
  }

  /**
   * 获取浏览数
   */
  static getViewCount(illust) {
    return illust.viewCount || illust.total_view || illust.views || 0;
  }

  /**
   * 获取标题
   */
  static getTitle(illust) {
    return illust.title || illust.illustTitle || illust.illust_title || '无标题';
  }

  /**
   * 获取作者名
   */
  static getAuthor(illust) {
    return illust.userName || illust.user?.name || illust.user_name || 'Unknown';
  }

  /**
   * 获取 ID
   */
  static getId(illust) {
    return illust.id || illust.illustId || illust.illust_id;
  }

  /**
   * 格式化作品信息（简洁版）
   */
  static formatIllustBrief(illust) {
    const aiTag = illust.isAi ? ' 🎨' : '';
    const bookmark = this.getBookmarkCount(illust).toLocaleString();
    const title = this.getTitle(illust);
    const author = illust.userName || this.getAuthor(illust);
    const id = this.getId(illust);
    
    // 如果有收藏数才显示
    const bookmarkLine = this.getBookmarkCount(illust) > 0 
      ? `\n  收藏: ${bookmark}` 
      : '';
    
    return [
      `【${title}】${aiTag}`,
      `  作者: ${author}${bookmarkLine}`,
      `  ID: ${id}`
    ].join('\n');
  }

  /**
   * 格式化作品信息（详细版）
   */
  static formatIllustDetail(illust) {
    const aiTag = illust.isAi ? ' 🎨 AI作品' : '';
    const bookmark = this.getBookmarkCount(illust).toLocaleString();
    const view = this.getViewCount(illust).toLocaleString();
    const title = this.getTitle(illust);
    const author = this.getAuthor(illust);
    const id = this.getId(illust);
    const userId = illust.userId || illust.user?.id || illust.user_id || '?';
    
    // 标签
    let tags = '无';
    try {
      const tagsData = illust.tags?.tags || illust.tags;
      if (Array.isArray(tagsData)) {
        tags = tagsData.map(t => t.tag || t.name || t).filter(Boolean).join(', ');
      }
    } catch (e) {
      tags = '无';
    }
    
    // 日期
    const date = illust.createDate || illust.create_date 
               ? new Date(illust.createDate || illust.create_date).toLocaleDateString('zh-CN') 
               : '未知';
    
    return [
      `【${title}】${aiTag}`,
      `  作者: ${author} (ID: ${userId})`,
      `  收藏: ${bookmark} | 浏览: ${view}`,
      `  发布: ${date}`,
      `  标签: ${tags}`,
      `  链接: https://www.pixiv.net/artworks/${id}`
    ].join('\n');
  }

  /**
   * 格式化作品列表
   */
  static formatIllustList(illusts, options = {}) {
    const { detailed = false, showIndex = true } = options;
    
    const lines = illusts.map((illust, index) => {
      const prefix = showIndex ? `${index + 1}. ` : '';
      const content = detailed 
        ? this.formatIllustDetail(illust)
        : this.formatIllustBrief(illust);
      return prefix + content;
    });
    
    return lines.join('\n\n');
  }

  /**
   * 格式化用户信息
   */
  static formatUser(user) {
    return [
      `【${user.name || user.userName}】`,
      `  ID: ${user.userId || user.id}`,
      `  作品数: ${user.illusts || user.illustCount || 0}`,
      `  关注: ${user.following || user.followingCount || 0} | 粉丝: ${user.follower || user.followerCount || 0}`,
      `  简介: ${user.comment || user.userComment || '无'}`
    ].join('\n');
  }

  /**
   * 格式化排行榜
   */
  static formatRanking(illusts, mode = 'daily') {
    const modeNames = {
      daily: '日榜',
      weekly: '周榜',
      monthly: '月榜',
      daily_r18: 'R18日榜',
      weekly_r18: 'R18周榜',
      daily_ai: 'AI日榜',
      male: '男性向',
      female: '女性向',
      rookie: '新人榜',
      original: '原创榜'
    };

    const header = `📊 Pixiv ${modeNames[mode] || mode} 排行榜\n`;
    
    const lines = illusts.map((illust, index) => {
      const rank = illust.rank || index + 1;
      const aiTag = illust.isAi ? ' [AI]' : '';
      const title = this.getTitle(illust);
      const author = this.getAuthor(illust);
      const bookmark = this.getBookmarkCount(illust);
      
      // 收藏数为0时不显示
      const bookmarkStr = bookmark > 0 ? ` | 收藏: ${bookmark.toLocaleString()}` : '';
      
      return `${rank}. 【${title}】${aiTag}\n   作者: ${author}${bookmarkStr}`;
    });
    
    return header + '\n' + lines.join('\n\n');
  }

  /**
   * 格式化搜索结果摘要
   */
  static formatSearchSummary(keyword, results, stats = {}) {
    const { total = 0, nonAi = 0, ai = 0 } = stats;
    
    return [
      `🔍 搜索「${keyword}」`,
      `  找到 ${total} 个结果`,
      `  非AI: ${nonAi} | AI: ${ai}`,
      `  当前显示前 ${results.length} 个`
    ].join('\n');
  }

  /**
   * 格式化分批提示
   */
  static formatBatchHint(current, total, remaining) {
    if (remaining <= 0) {
      return '\n✅ 已显示全部结果';
    }
    return `\n💡 还有 ${remaining} 个结果，发送「继续」查看下一批`;
  }

  /**
   * 格式化错误信息
   */
  static formatError(error, context = '') {
    const prefix = context ? `[${context}] ` : '';
    return `❌ ${prefix}${error.message || error}`;
  }
}

module.exports = { Formatter };