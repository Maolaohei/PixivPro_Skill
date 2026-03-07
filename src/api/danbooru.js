const axios = require('axios');
const fs = require('fs');
const path = require('path');

class DanbooruApi {
  constructor(config = {}) {
    this.baseURL = config.baseURL || 'https://danbooru.donmai.us';
    this.timeout = config.timeout || 15000;
    this.client = axios.create({ baseURL: this.baseURL, timeout: this.timeout, headers: { 'User-Agent': 'pixiv-pro/1.0 (+https://github.com/Maolaohei/nanobot)' }});
  }

  buildTagsQuery(tags = []){
    const arr = Array.isArray(tags) ? tags.slice() : String(tags||'').split(/\s+/);
    // 默认安全、去 AI、去 R18
    const guards = ['rating:safe','-ai-generated','-loli','-shota'];
    const set = new Set([...arr.filter(Boolean), ...guards]);
    return Array.from(set).join(' ');
  }

  async search({ tags = [], page = 1, limit = 20 } = {}){
    const q = this.buildTagsQuery(tags);
    const { data } = await this.client.get('/posts.json', { params: { tags: q, page, limit, only: 'id,tag_string,tag_string_character,tag_string_artist,file_url,large_file_url,preview_file_url,media_asset,score,rating' } });
    return (data || []).map(p => this.normalizePost(p));
  }

  normalizePost(p){
    const tags = (p.tag_string||'').split(' ').filter(Boolean);
    const tagsChar = (p.tag_string_character||'').split(' ').filter(Boolean);
    const tagsArtist = (p.tag_string_artist||'').split(' ').filter(Boolean);
    const url = p.large_file_url || p.file_url || (p.media_asset && p.media_asset.variants && p.media_asset.variants[0] && p.media_asset.variants[0].url) || null;
    return {
      source: 'danbooru',
      id: p.id,
      title: tagsChar.length ? tagsChar.join(', ') : `post ${p.id}`,
      userName: tagsArtist.join(', '),
      userId: null,
      url,
      urls: { original: p.file_url, large: p.large_file_url, preview: p.preview_file_url },
      tags: { tags, characters: tagsChar, artists: tagsArtist },
      pageCount: 1,
      xRestrict: p.rating === 's' ? 0 : 1,
      isAi: tags.includes('ai-generated'),
      bookmarkCount: p.score || 0
    };
  }

  async download(postId, { dir = './downloads/danbooru' } = {}){
    const posts = await this.search({ tags: [`id:${postId}`], limit: 1 });
    if (!posts.length || !posts[0].url) return [];
    const url = posts[0].url;
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const ext = path.extname(new URL(url).pathname) || '.jpg';
    const file = path.join(dir, `${postId}${ext}`);
    const res = await this.client.get(url, { responseType: 'arraybuffer' });
    fs.writeFileSync(file, res.data);
    return [file];
  }
}

module.exports = { DanbooruApi };
