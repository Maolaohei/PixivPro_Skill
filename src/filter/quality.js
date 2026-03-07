/**
 * 质量过滤器
 * 按收藏数、浏览量等指标过滤
 */
class QualityFilter {
  constructor() {
    // 默认阈值
    this.defaultThresholds = {
      masterpiece: 10000,  // 神作
      excellent: 5000,     // 优秀
      good: 1000,          // 良好
      normal: 100          // 普通
    };
  }

  /**
   * 按收藏数过滤
   * @param {object[]} illusts - 作品列表
   * @param {number} minBookmark - 最小收藏数
   */
  filterByBookmark(illusts, minBookmark = 1000) {
    return illusts.filter(illust => 
      (illust.total_bookmarks || 0) >= minBookmark
    );
  }

  /**
   * 按收藏率过滤（收藏数/浏览数）
   * @param {object[]} illusts - 作品列表
   * @param {number} minRatio - 最小比率（如 0.1 = 10%）
   */
  filterByBookmarkRatio(illusts, minRatio = 0.05) {
    return illusts.filter(illust => {
      const views = illust.total_view || 1;
      const bookmarks = illust.total_bookmarks || 0;
      return bookmarks / views >= minRatio;
    });
  }

  /**
   * 按质量等级过滤
   * @param {object[]} illusts - 作品列表
   * @param {string} level - 质量等级 (masterpiece/excellent/good/normal)
   */
  filterByQuality(illusts, level = 'excellent') {
    const threshold = this.defaultThresholds[level] || 1000;
    return this.filterByBookmark(illusts, threshold);
  }

  /**
   * 排序作品
   * @param {object[]} illusts - 作品列表
   * @param {string} sortBy - 排序字段 (bookmark/view/date)
   * @param {string} order - 排序方向 (desc/asc)
   */
  sort(illusts, sortBy = 'bookmark', order = 'desc') {
    const sorted = [...illusts];
    
    const compareFn = {
      bookmark: (a, b) => (b.total_bookmarks || 0) - (a.total_bookmarks || 0),
      view: (a, b) => (b.total_view || 0) - (a.total_view || 0),
      date: (a, b) => new Date(b.create_date || 0) - new Date(a.create_date || 0),
      ratio: (a, b) => {
        const ratioA = (a.total_bookmarks || 0) / (a.total_view || 1);
        const ratioB = (b.total_bookmarks || 0) / (b.total_view || 1);
        return ratioB - ratioA;
      }
    };

    sorted.sort(compareFn[sortBy] || compareFn.bookmark);
    
    if (order === 'asc') {
      sorted.reverse();
    }
    
    return sorted;
  }

  /**
   * 综合过滤：收藏数 + 排序
   * @param {object[]} illusts - 作品列表
   * @param {object} options - 选项
   */
  filter(illusts, options = {}) {
    const {
      minBookmark = 1000,
      sortBy = 'bookmark',
      order = 'desc',
      limit = null
    } = options;

    let result = illusts;
    
    // 过滤
    if (minBookmark > 0) {
      result = this.filterByBookmark(result, minBookmark);
    }
    
    // 排序
    result = this.sort(result, sortBy, order);
    
    // 限制数量
    if (limit && limit > 0) {
      result = result.slice(0, limit);
    }
    
    return result;
  }

  /**
   * 获取作品质量等级
   * @param {object} illust - 作品对象
   */
  getQualityLevel(illust) {
    const bookmarks = illust.total_bookmarks || 0;
    
    if (bookmarks >= this.defaultThresholds.masterpiece) return 'masterpiece';
    if (bookmarks >= this.defaultThresholds.excellent) return 'excellent';
    if (bookmarks >= this.defaultThresholds.good) return 'good';
    if (bookmarks >= this.defaultThresholds.normal) return 'normal';
    return 'low';
  }

  /**
   * 统计作品质量分布
   * @param {object[]} illusts - 作品列表
   */
  getQualityStats(illusts) {
    const stats = {
      total: illusts.length,
      masterpiece: 0,
      excellent: 0,
      good: 0,
      normal: 0,
      low: 0,
      avgBookmark: 0,
      maxBookmark: 0
    };

    let totalBookmark = 0;
    
    for (const illust of illusts) {
      const level = this.getQualityLevel(illust);
      stats[level]++;
      
      const bookmark = illust.total_bookmarks || 0;
      totalBookmark += bookmark;
      stats.maxBookmark = Math.max(stats.maxBookmark, bookmark);
    }
    
    stats.avgBookmark = Math.round(totalBookmark / (illusts.length || 1));
    
    return stats;
  }
}

module.exports = { QualityFilter };
