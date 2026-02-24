#!/usr/bin/env node
/**
 * Pixiv XP Analyzer - 收藏标签分析工具
 * 忍野荣誉出品
 */

const { PixivApiV3 } = require('./src/pixiv-api');
const fs = require('fs');
const path = require('path');

class PixivXPAnalyzer {
  constructor(userId) {
    this.userId = userId || '17615640';
    this.api = new PixivApiV3();
    this.dataFile = '/tmp/pixiv_xp_data.json';
    this.reportFile = '/tmp/pixiv_xp_report.json';
    this.delay = 500; // 默认延迟500ms，避免429
  }

  async analyze(options = {}) {
    const { 
      limit = 3000, 
      saveProgress = true,
      verbose = true 
    } = options;

    if (verbose) console.log('🎨 Pixiv XP Analyzer 启动...');
    
    // 加载已有进度
    let allWorks = this.loadProgress();
    let offset = allWorks.length;
    
    if (verbose && offset > 0) {
      console.log(`📂 从第 ${offset} 张继续分析...`);
    }

    let hasMore = true;
    let consecutiveErrors = 0;

    while (hasMore && allWorks.length < limit) {
      try {
        const result = await this.api.getBookmarks(this.userId, offset);
        const works = result.works || [];
        
        if (works.length === 0) {
          hasMore = false;
          break;
        }

        for (const work of works) {
          // 跳过已存在的
          if (allWorks.find(w => w.id === work.id)) continue;

          try {
            const detail = await this.api.getDetail(work.id);
            
            allWorks.push({
              id: work.id,
              title: work.title,
              artist: detail.userName,
              artistId: detail.userId,
              tags: detail.tags.tags.map(t => t.name),
              date: detail.createDate,
              bookmarkCount: detail.bookmarkCount,
              viewCount: detail.viewCount,
              xRestrict: detail.xRestrict
            });

            // 进度显示
            if (allWorks.length % 50 === 0 && verbose) {
              console.log(`📊 已分析: ${allWorks.length} 张`);
            }

            // 保存进度
            if (saveProgress && allWorks.length % 100 === 0) {
              this.saveProgress(allWorks);
            }

            // 延迟避免429
            await this.sleep(this.delay);
            consecutiveErrors = 0;

          } catch (e) {
            if (e.message?.includes('429')) {
              console.log('⚠️  请求过于频繁，增加延迟...');
              this.delay = Math.min(this.delay * 2, 5000); // 最大5秒
              await this.sleep(3000);
            } else {
              consecutiveErrors++;
              if (consecutiveErrors > 5) {
                console.log('❌ 连续错误过多，暂停分析');
                break;
              }
            }
          }
        }

        offset += works.length;

      } catch (e) {
        console.error('❌ 获取收藏列表失败:', e.message);
        break;
      }
    }

    // 最终保存
    this.saveProgress(allWorks);
    
    // 生成报告
    const report = this.generateReport(allWorks);
    
    if (verbose) {
      console.log('\n✅ 分析完成!');
      console.log(`📊 总计: ${allWorks.length} 张作品`);
      console.log(`🏷️ 标签统计: ${Object.keys(report.tagStats).length} 个唯一标签`);
    }

    return { data: allWorks, report };
  }

  generateReport(data) {
    const stats = {
      total: data.length,
      tagStats: {},
      artistStats: {},
      gameStats: {},
      r18Count: 0,
      typeDistribution: {
        games: 0,
        original: 0,
        r18: 0
      }
    };

    data.forEach(work => {
      // 标签统计
      work.tags.forEach(tag => {
        stats.tagStats[tag] = (stats.tagStats[tag] || 0) + 1;
      });

      // 画师统计
      stats.artistStats[work.artist] = (stats.artistStats[work.artist] || 0) + 1;

      // R-18统计
      if (work.xRestrict === 1) stats.r18Count++;

      // 游戏分类
      const games = ['原神', '崩壊スターレイル', 'ブルーアーカイブ', 'ゼンレス', 'FGO'];
      let isGame = false;
      games.forEach(g => {
        if (work.tags.some(t => t.includes(g))) {
          stats.gameStats[g] = (stats.gameStats[g] || 0) + 1;
          isGame = true;
        }
      });
      
      if (!isGame && work.tags.includes('オリジナル')) {
        stats.typeDistribution.original++;
      }
    });

    // 排序
    stats.topTags = Object.entries(stats.tagStats)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 100);
    
    stats.topArtists = Object.entries(stats.artistStats)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 50);

    // 保存报告
    fs.writeFileSync(this.reportFile, JSON.stringify(stats, null, 2));
    
    return stats;
  }

  loadProgress() {
    if (fs.existsSync(this.dataFile)) {
      try {
        return JSON.parse(fs.readFileSync(this.dataFile));
      } catch (e) {
        return [];
      }
    }
    return [];
  }

  saveProgress(data) {
    fs.writeFileSync(this.dataFile, JSON.stringify(data));
  }

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // 生成人类可读报告
  generateReadableReport() {
    const report = JSON.parse(fs.readFileSync(this.reportFile));
    
    let output = '# Pixiv XP 分析报告\n\n';
    output += `分析时间: ${new Date().toISOString()}\n`;
    output += `总作品数: ${report.total}\n\n`;
    
    output += '## Top 50 标签\n\n';
    report.topTags.slice(0, 50).forEach(([tag, count], i) => {
      output `${i+1}. ${tag}: ${count}\n`;
    });
    
    output += '\n## 游戏分布\n\n';
    Object.entries(report.gameStats).forEach(([game, count]) => {
      output += `- ${game}: ${count}\n`;
    });
    
    output += `\n## R-18 统计\n`;
    output += `- R-18作品: ${report.r18Count} (${(report.r18Count/report.total*100).toFixed(1)}%)\n`;
    
    return output;
  }
}

// CLI 入口
async function main() {
  const analyzer = new PixivXPAnalyzer(process.argv[2]);
  
  console.log('🎨 Pixiv XP Analyzer');
  console.log('====================\n');
  
  const result = await analyzer.analyze({
    limit: 3000,
    verbose: true
  });
  
  console.log('\n📁 报告文件:');
  console.log('- 原始数据: /tmp/pixiv_xp_data.json');
  console.log('- 统计报告: /tmp/pixiv_xp_report.json');
  
  // 显示关键洞察
  console.log('\n🔍 关键发现:');
  const top5 = result.report.topTags.slice(0, 5);
  top5.forEach(([tag, count], i) => {
    console.log(`  ${i+1}. ${tag}: ${count}次`);
  });
}

if (require.main === module) {
  main().catch(console.error);
}

module.exports = { PixivXPAnalyzer };