/**
 * AI 作品软过滤器（改良版）
 * 策略：优先非 AI，标注 🎨，不足时补充高质量 AI
 * 修正：避免将 hair 等包含“ai”的普通单词误判为 AI
 */
class AiFilter {
  constructor() {
    // 精确匹配（小写）
    this.aiExact = new Set([
      'ai',
      'aiart',
      'ai イラスト',
      'aiイラスト',
      'ai 生成',
      'ai生成',
      'ai-generated',
      'ai generated',
      'stable diffusion',
      'stable-diffusion',
      'novelai',
      'novel ai',
      'midjourney',
      'dall-e',
      '人工智能',
      'ai绘画',
      'ai 绘画'
    ]);

    // 短语包含（小写，长度>2，避免单字母误判）
    this.aiPhrases = [
      'stable diffusion',
      'novelai',
      'midjourney',
      'dall-e',
      'ai-generated',
      'ai イラスト',
      'aiイラスト',
      'ai 生成',
      'ai生成',
      '人工智能',
      'ai绘画',
      'ai 绘画'
    ];
  }

  normalizeTag(s) {
    return String(s || '').trim().toLowerCase();
  }

  /**
   * 标签命中判定（避免子串误判）
   */
  tagHitsAi(tagName) {
    const t = this.normalizeTag(tagName);
    if (!t) return false;
    if (this.aiExact.has(t)) return true; // 完全匹配
    // 仅对明确短语做包含匹配
    return this.aiPhrases.some(p => t.includes(p));
  }

  /**
   * 检测作品是否为 AI 生成
   * @param {object} illust - 作品对象
   * @returns {boolean}
   */
  isAi(illust) {
    // 方法1：检查 tags（优先，且仅精确或明确短语）
    const tagsArray = illust?.tags?.tags || illust?.tags;
    if (Array.isArray(tagsArray)) {
      for (const tag of tagsArray) {
        const tagName = tag?.tag || tag?.name || tag;
        if (this.tagHitsAi(tagName)) return true;
      }
    }

    // 方法2：检查 tools 字段
    const tools = illust?.tools;
    if (Array.isArray(tools)) {
      for (const tool of tools) {
        if (this.tagHitsAi(tool)) return true;
      }
    }

    // 方法3：标题/描述仅对明确短语匹配，不对单词 "ai" 做匹配
    const text = this.normalizeTag(`${illust?.title || ''} ${illust?.caption || ''}`);
    if (this.aiPhrases.some(p => text.includes(p))) return true;

    return false;
  }

  /**
   * 分类作品：非 AI vs AI
   * @param {object[]} illusts - 作品列表
   * @returns {{ nonAi: object[], ai: object[] }}
   */
  classify(illusts) {
    const nonAi = [];
    const ai = [];

    for (const illust of illusts) {
      if (this.isAi(illust)) {
        ai.push({ ...illust, isAi: true });
      } else {
        nonAi.push({ ...illust, isAi: false });
      }
    }

    return { nonAi, ai };
  }

  /**
   * 软过滤：优先非 AI，不足时补充高质量 AI
   * @param {object[]} illusts - 作品列表
   * @param {number} targetCount - 目标数量
   * @param {object} options - 选项
   */
  softFilter(illusts, targetCount = 3, options = {}) {
    const { minAiBookmark = 5000 } = options;
    const { nonAi, ai } = this.classify(illusts);
    const result = [];

    for (const illust of nonAi) {
      if (result.length >= targetCount) break;
      result.push(illust);
    }

    if (result.length < targetCount && ai.length > 0) {
      const sortedAi = ai.sort((a, b) => (b.total_bookmarks || 0) - (a.total_bookmarks || 0));
      for (const illust of sortedAi) {
        if (result.length >= targetCount) break;
        if ((illust.total_bookmarks || 0) >= minAiBookmark) {
          result.push(illust);
        }
      }
    }

    return result;
  }

  formatWithAiTag(illust) {
    const aiTag = illust.isAi ? ' 🎨' : '';
    return {
      id: illust.id,
      title: illust.title,
      author: illust.user?.name || 'Unknown',
      bookmarks: illust.total_bookmarks || 0,
      isAi: illust.isAi,
      displayTag: aiTag
    };
  }
}

module.exports = { AiFilter };
