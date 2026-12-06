/* Hob 社区 · 公开网页（零依赖）
   读同目录的 index.json，做搜索 / 筛选 / 排序，用 hash 路由进详情：#/p/<id>。
   索引字段见仓库 README 的 packages 数组；skills / models 是可选扩展字段，有就展示。 */
(() => {
  'use strict';

  const INDEX_URL = 'index.json';
  const REPO_URL = 'https://github.com/ldt471146/hob-packages';
  const README_URL = REPO_URL + '/blob/main/README.md';
  const KIND_LABEL = { assistant: '助手', group: '群' };
  const STATUS_LABEL = { withdrawn: '已下架', revoked: '已撤销' };
  const MODEL_USE_LABEL = { conversation: '对话', work: '工作', allowed: '可选' };

  const state = {
    loading: true,
    error: '',
    index: null,
    query: '',
    kind: 'all',
    category: 'all',
    sort: 'new',
  };

  const view = document.getElementById('view');
  const controls = document.getElementById('controls');
  const qInput = document.getElementById('q');
  const sortSelect = document.getElementById('sort');
  const kindPills = document.getElementById('kind-pills');
  const catPills = document.getElementById('cat-pills');
  const countLine = document.getElementById('count');
  const descMeta = document.querySelector('meta[name="description"]');
  const ogTitle = document.querySelector('meta[property="og:title"]');
  const ogDesc = document.querySelector('meta[property="og:description"]');

  /* ---------- 小工具 ---------- */

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
      if (value === null || value === undefined || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key === 'value') node.value = value;
      else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
      else node.setAttribute(key, value === true ? '' : String(value));
    }
    for (const child of children.flat(Infinity)) {
      if (child === null || child === undefined || child === false) continue;
      node.append(child.nodeType ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const ICONS = {
    download: ['M12 3v12', 'm7 10 5 5 5-5', 'M4 20h16'],
    clock: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 7.5V12l3 2'],
    archive: ['m12 3 8 4.5v9L12 21l-8-4.5v-9z', 'M4 7.5l8 4.5 8-4.5', 'M12 12v9'],
    layers: ['m12 3 9 5-9 5-9-5z', 'm3 12 9 5 9-5', 'm3 16 9 5 9-5'],
    alert: ['M12 3 2 21h20z', 'M12 9.5V14', 'M12 17.5h.01'],
    left: ['M15 5l-7 7 7 7'],
    copy: ['M9 9h11v11H9z', 'M5 15H4V4h11v1'],
    user: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4 21c0-4 3.6-6 8-6s8 2 8 6'],
    users: ['M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M2 21c0-4 3.1-6 7-6s7 2 7 6', 'M16 4.5a4 4 0 0 1 0 7', 'M18 15c2.3.6 4 2.4 4 6'],
    info: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 11v5', 'M12 7.5h.01'],
  };

  function icon(name, size = 14) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    for (const d of ICONS[name] || []) {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', d);
      svg.append(path);
    }
    return svg;
  }

  function str(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function fmtBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return '';
    if (bytes < 1024) return `${Math.round(bytes)} B`;
    const units = ['KB', 'MB', 'GB'];
    let value = bytes / 1024;
    let unit = 0;
    while (value >= 1024 && unit < units.length - 1) {
      value /= 1024;
      unit += 1;
    }
    return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)} ${units[unit]}`;
  }

  function fmtInstalls(value) {
    if (!Number.isFinite(value) || value <= 0) return null;
    if (value < 1000) return String(Math.round(value));
    const k = value / 1000;
    return `${k < 10 ? k.toFixed(1) : String(Math.round(k))}k`;
  }

  function when(iso) {
    if (!iso) return '';
    const time = Date.parse(iso);
    if (!Number.isFinite(time)) return '';
    const mins = Math.max(0, Math.round((Date.now() - time) / 60000));
    if (mins < 1) return '刚刚';
    if (mins < 60) return `${mins} 分钟前`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} 小时前`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days} 天前`;
    if (days < 30) return `${Math.floor(days / 7)} 周前`;
    if (days < 365) return `${Math.floor(days / 30)} 个月前`;
    return `${Math.floor(days / 365)} 年前`;
  }

  function fmtDate(iso) {
    if (!iso) return '';
    const time = Date.parse(iso);
    if (!Number.isFinite(time)) return '';
    try {
      return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }).format(time);
    } catch {
      return iso;
    }
  }

  function versionParts(version) {
    return String(version || '').replace(/^v/i, '').split(/[.+-]/).map((part) => {
      const match = /^(\d+)/.exec(part);
      return match ? Number(match[1]) : 0;
    });
  }

  function compareVersions(a, b) {
    const left = versionParts(a);
    const right = versionParts(b);
    const length = Math.max(left.length, right.length);
    for (let index = 0; index < length; index += 1) {
      const diff = (left[index] || 0) - (right[index] || 0);
      if (diff) return diff;
    }
    return 0;
  }

  function isNewer(candidate, current) {
    const byVersion = compareVersions(candidate.version, current.version);
    if (byVersion) return byVersion > 0;
    return (Date.parse(candidate.publishedAt) || 0) > (Date.parse(current.publishedAt) || 0);
  }

  function normalizeSkills(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.map((skill) => {
      if (typeof skill === 'string') return { name: skill.trim(), title: '', description: '', files: 0, scripts: 0 };
      if (!skill || typeof skill !== 'object') return null;
      const name = str(skill.name);
      const title = str(skill.title);
      if (!name && !title) return null;
      return {
        name,
        title,
        description: str(skill.description),
        files: Number.isFinite(skill.files) ? skill.files : 0,
        scripts: Number.isFinite(skill.scripts) ? skill.scripts : 0,
      };
    }).filter(Boolean);
  }

  function normalizeModels(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.map((model) => {
      if (typeof model === 'string') return { ref: model.trim(), uses: [] };
      if (!model || typeof model !== 'object' || typeof model.ref !== 'string') return null;
      return {
        ref: model.ref,
        uses: Array.isArray(model.uses) ? model.uses.filter((use) => typeof use === 'string') : [],
      };
    }).filter((model) => model && model.ref);
  }

  /* ---------- 数据 ---------- */

  function normalizeIndex(json) {
    if (!json || typeof json !== 'object' || !Array.isArray(json.packages)) {
      throw new Error('索引格式不对：缺少 packages 数组。');
    }
    const byId = new Map();
    for (const raw of json.packages) {
      if (!raw || typeof raw !== 'object') continue;
      const id = str(raw.id);
      const name = str(raw.name);
      if (!id || !name) continue;
      const item = {
        id,
        name,
        kind: raw.kind === 'group' ? 'group' : 'assistant',
        summary: str(raw.summary),
        author: raw.author && typeof raw.author.name === 'string' ? raw.author.name.trim() : '',
        version: str(raw.version),
        category: str(raw.category),
        tags: Array.isArray(raw.tags) ? raw.tags.filter((tag) => typeof tag === 'string' && tag.trim()).map((tag) => tag.trim()).slice(0, 12) : [],
        downloadUrl: str(raw.downloadUrl),
        size: Number.isFinite(raw.size) ? raw.size : null,
        sha256: str(raw.sha256),
        minHobVersion: str(raw.minHobVersion),
        license: str(raw.license),
        status: raw.status === 'withdrawn' || raw.status === 'revoked' ? raw.status : 'published',
        publishedAt: str(raw.publishedAt),
        updatedAt: str(raw.updatedAt) || str(raw.publishedAt),
        installs: Number.isFinite(raw.installs) ? raw.installs : null,
        sourceUrl: str(raw.sourceUrl),
        releaseNotes: str(raw.releaseNotes),
        description: str(raw.description),
        skills: normalizeSkills(raw.skills),
        models: normalizeModels(raw.models),
      };
      const previous = byId.get(id);
      if (!previous || isNewer(item, previous)) byId.set(id, item);
    }
    const packages = [...byId.values()];
    if (json.packages.length > 0 && packages.length === 0) {
      throw new Error('索引里的条目都缺少 id 或名称，没法显示。');
    }
    return {
      name: str(json.name) || 'Hob 社区',
      updatedAt: str(json.updatedAt),
      packages,
      byId,
    };
  }

  function describeError(error) {
    if (error instanceof SyntaxError) return 'index.json 不是有效的 JSON，可能是索引更新到一半，稍后再试。';
    if (error instanceof TypeError) return '网络请求失败：可能是断网，或者站点还没部署好。';
    return error && error.message ? error.message : String(error);
  }

  async function loadIndex() {
    state.loading = true;
    state.error = '';
    render();
    try {
      const response = await fetch(INDEX_URL, { cache: 'no-cache', headers: { accept: 'application/json' } });
      if (!response.ok) throw new Error(`读取 index.json 失败（HTTP ${response.status}）。`);
      const json = await response.json();
      state.index = normalizeIndex(json);
    } catch (error) {
      state.error = describeError(error);
    } finally {
      state.loading = false;
      render();
    }
  }

  function publishedPackages() {
    return state.index ? state.index.packages.filter((pkg) => pkg.status === 'published') : [];
  }

  function filteredPackages() {
    const terms = state.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return publishedPackages()
      .filter((pkg) => {
        if (state.kind !== 'all' && pkg.kind !== state.kind) return false;
        if (state.category !== 'all' && pkg.category !== state.category) return false;
        if (!terms.length) return true;
        const haystack = [pkg.name, pkg.summary, pkg.author, pkg.category, pkg.id, ...pkg.tags].join('\n').toLowerCase();
        return terms.every((term) => haystack.includes(term));
      })
      .sort(state.sort === 'name'
        ? (a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN')
        : (a, b) => (Date.parse(b.publishedAt || b.updatedAt) || 0) - (Date.parse(a.publishedAt || a.updatedAt) || 0));
  }

  /* ---------- 列表 ---------- */

  function pill(label, count, active, onSelect) {
    const button = el('button', {
      type: 'button',
      class: `pill${active ? ' on' : ''}`,
      'aria-pressed': active ? 'true' : 'false',
    }, label);
    if (count !== null && count !== undefined) button.append(el('span', { class: 'n', text: String(count) }));
    button.addEventListener('click', onSelect);
    return button;
  }

  function renderControls(all) {
    const kindBase = all.filter((pkg) => state.category === 'all' || pkg.category === state.category);
    const kindCounts = { all: kindBase.length, assistant: 0, group: 0 };
    for (const pkg of kindBase) kindCounts[pkg.kind] += 1;
    kindPills.replaceChildren(
      pill('全部', kindCounts.all, state.kind === 'all', () => setKind('all')),
      pill('助手', kindCounts.assistant, state.kind === 'assistant', () => setKind('assistant')),
      pill('群', kindCounts.group, state.kind === 'group', () => setKind('group')),
    );

    const catBase = all.filter((pkg) => state.kind === 'all' || pkg.kind === state.kind);
    const categories = new Map();
    for (const pkg of catBase) {
      if (!pkg.category) continue;
      categories.set(pkg.category, (categories.get(pkg.category) || 0) + 1);
    }
    if (state.category !== 'all' && !categories.has(state.category)) state.category = 'all';
    const entries = [...categories.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hans-CN'));
    catPills.hidden = entries.length === 0;
    catPills.replaceChildren(
      pill('全部分类', null, state.category === 'all', () => setCategory('all')),
      ...entries.map(([name, count]) => pill(name, count, state.category === name, () => setCategory(name))),
    );
  }

  function setKind(kind) {
    state.kind = kind;
    renderList();
  }

  function setCategory(category) {
    state.category = category;
    renderList();
  }

  function resetFilters() {
    state.query = '';
    state.kind = 'all';
    state.category = 'all';
    qInput.value = '';
    renderList();
  }

  function countText(total, shown) {
    const base = `共 ${total} 个包`;
    const filtered = shown === total ? base : `${base} · 筛出 ${shown} 个`;
    const stamp = state.index && state.index.updatedAt ? ` · 索引更新于 ${fmtDate(state.index.updatedAt)}` : '';
    return filtered + stamp;
  }

  function renderList() {
    const all = publishedPackages();
    const showControls = !state.error && (state.loading || all.length > 0);
    controls.hidden = !showControls;
    if (showControls) renderControls(all);

    if (state.loading) {
      if (showControls) countLine.textContent = '正在读取社区索引…';
      view.replaceChildren(skeletonGrid());
      return;
    }
    if (state.error) {
      view.replaceChildren(errorState());
      return;
    }
    if (!all.length) {
      view.replaceChildren(emptyState());
      return;
    }
    const list = filteredPackages();
    countLine.textContent = countText(all.length, list.length);
    if (!list.length) {
      view.replaceChildren(noMatchState());
      return;
    }
    view.replaceChildren(el('div', { class: 'grid' }, list.map(card)));
  }

  function kindIcon(pkg, extraClass) {
    const first = Array.from(pkg.name.trim())[0] || (pkg.kind === 'group' ? '群' : '助');
    return el('span', {
      class: `pkg-icon k-${pkg.kind}${extraClass ? ` ${extraClass}` : ''}`,
      'aria-hidden': 'true',
      text: first,
    });
  }

  function card(pkg) {
    const tags = pkg.tags.slice(0, 3);
    const rest = pkg.tags.length - tags.length;
    const installs = fmtInstalls(pkg.installs);
    const updated = when(pkg.updatedAt || pkg.publishedAt);
    return el('a', { class: 'card', href: `#/p/${encodeURIComponent(pkg.id)}` },
      el('div', { class: 'card-top' },
        kindIcon(pkg),
        el('div', { class: 'card-title' },
          el('div', { class: 'card-name', text: pkg.name }),
          el('div', { class: 'card-meta', text: [pkg.author || '未署名', pkg.version ? `v${pkg.version}` : ''].filter(Boolean).join(' · ') }),
        ),
        el('span', { class: 'kind-chip', text: KIND_LABEL[pkg.kind] }),
      ),
      el('p', { class: 'card-desc', text: pkg.summary || '没有写简介。' }),
      el('div', { class: 'card-foot' },
        el('span', { class: 'tags' },
          tags.map((tag) => el('span', { class: 'tag', text: tag })),
          rest > 0 ? el('span', { class: 'tag more', text: `+${rest}` }) : null,
        ),
        el('span', { class: 'stats' },
          el('span', { class: 'stat' }, icon('download', 12), installs || '暂无统计'),
          updated ? el('span', { class: 'stat' }, icon('clock', 12), updated) : null,
        ),
      ),
    );
  }

  function skeletonGrid() {
    const cards = [];
    for (let index = 0; index < 6; index += 1) {
      cards.push(el('div', { class: 'card skel-card', 'aria-hidden': 'true' },
        el('div', { class: 'card-top' },
          el('span', { class: 'skel-icon' }),
          el('div', { class: 'skel-lines' },
            el('span', { class: 'skel-line w60' }),
            el('span', { class: 'skel-line w40' }),
          ),
        ),
        el('span', { class: 'skel-line w90' }),
        el('span', { class: 'skel-line w75' }),
      ));
    }
    return el('div', { class: 'grid', 'aria-busy': 'true', 'aria-label': '正在加载' }, cards);
  }

  function step(number, title, desc, className) {
    return el('li', { class: className },
      el('span', { class: 'step-n', text: String(number) }),
      el('div', { class: 'step-body' },
        el('div', { class: 'step-t', text: title }),
        desc ? el('div', { class: 'step-d', text: desc }) : null,
      ),
    );
  }

  function emptyState() {
    return el('div', { class: 'state' },
      el('div', { class: 'state-icon' }, icon('layers', 26)),
      el('div', { class: 'state-title', text: '社区还没有内容' }),
      el('p', { class: 'state-desc', text: '有人把助手或群分享出来之后，就会出现在这里。你可以当第一个。' }),
      el('ol', { class: 'state-steps' },
        step(1, '在 Hob 里选中一个助手或群', '主助手、普通助手和群都能分享。', 'state-step'),
        step(2, '打开「分享到社区」', '预检通过后填名称、简介、分类、标签和许可证。', 'state-step'),
        step(3, '提交', '包会传到仓库的 Release，索引更新后这里就能看到。', 'state-step'),
      ),
      el('div', { class: 'state-actions' },
        el('a', { class: 'btn primary', href: README_URL, target: '_blank', rel: 'noopener' }, '看投稿说明'),
        el('a', { class: 'btn', href: REPO_URL, target: '_blank', rel: 'noopener' }, '打开仓库'),
      ),
      el('p', { class: 'state-hint' }, '索引 ', el('a', { href: 'index.json', text: 'index.json' }), ' 现在是空的；有包之后这里会自动变成列表。'),
    );
  }

  function noMatchState() {
    return el('div', { class: 'state slim' },
      el('div', { class: 'state-title', text: state.query.trim() ? `没有找到「${state.query.trim()}」相关的助手或群。` : '这个筛选下还没有内容。' }),
      el('div', { class: 'state-actions' },
        el('button', { type: 'button', class: 'btn', onclick: resetFilters }, '清除筛选'),
      ),
    );
  }

  function errorState() {
    return el('div', { class: 'state', role: 'alert' },
      el('div', { class: 'state-icon bad' }, icon('alert', 26)),
      el('div', { class: 'state-title', text: '读不到社区索引' }),
      el('p', { class: 'state-desc', text: state.error }),
      el('div', { class: 'state-actions' },
        el('button', { type: 'button', class: 'btn primary', onclick: () => loadIndex() }, '重试'),
        el('a', { class: 'btn', href: REPO_URL, target: '_blank', rel: 'noopener' }, '打开仓库'),
      ),
      el('p', { class: 'state-hint' }, '如果一直失败，多半是断网，或者站点刚更新还没生效；也可以直接看仓库里的 ', el('a', { href: `${REPO_URL}/blob/main/index.json`, target: '_blank', rel: 'noopener' }, 'index.json'), '。'),
    );
  }

  /* ---------- 详情 ---------- */

  function backLink() {
    return el('a', { class: 'back', href: '#/' }, icon('left', 15), '返回社区');
  }

  function metaItem(name, text) {
    return el('span', {}, icon(name, 13), text);
  }

  function kvRow(key, value, options) {
    return el('div', { class: 'kv-row' },
      el('span', { class: 'kv-k', text: key }),
      el('span', { class: `kv-v${options && options.mono ? ' mono' : ''}` }, value),
    );
  }

  function copyButton(text) {
    const button = el('button', { type: 'button', class: 'copy', text: '复制' });
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(text);
        button.textContent = '已复制';
      } catch {
        button.textContent = '复制失败';
      }
      window.setTimeout(() => { button.textContent = '复制'; }, 1600);
    });
    return button;
  }

  function shaBlock(sha) {
    return el('details', { class: 'sha' },
      el('summary', { text: 'SHA-256 校验值' }),
      el('div', { class: 'sha-row' },
        el('code', { text: sha }),
        navigator.clipboard ? copyButton(sha) : null,
      ),
    );
  }

  function skillsSection(skills) {
    const scriptCount = skills.filter((skill) => skill.scripts > 0).length;
    const count = scriptCount ? `${skills.length} 个 · 其中 ${scriptCount} 个带脚本` : `${skills.length} 个`;
    return el('section', { class: 'sec' },
      el('h2', {}, '技能', el('span', { class: 'sec-count', text: count })),
      el('div', { class: 'rows' }, skills.map((skill) => el('div', { class: 'row' },
        el('div', { class: 'row-main' },
          el('div', { class: 'row-name', text: skill.title || skill.name }),
          el('div', { class: 'row-sub', text: skill.description || skill.name }),
        ),
        el('span', { class: 'row-tags' },
          skill.files > 1 ? el('span', { class: 'chip', text: `${skill.files} 个文件` }) : null,
          skill.scripts ? el('span', { class: 'chip script', text: '脚本' }) : null,
        ),
      ))),
      el('p', { class: 'note', text: '技能随包导入，默认停用；在 Hob 里确认过内容再逐项启用。' }),
    );
  }

  function modelsSection(models) {
    return el('section', { class: 'sec' },
      el('h2', {}, '需要的模型', el('span', { class: 'sec-count', text: `${models.length} 个` })),
      el('div', { class: 'rows' }, models.map((model) => el('div', { class: 'row' },
        el('div', { class: 'row-main' }, el('div', { class: 'row-name mono', text: model.ref })),
        el('span', { class: 'row-tags' }, model.uses.map((use) => el('span', { class: 'chip', text: MODEL_USE_LABEL[use] || use }))),
      ))),
      el('p', { class: 'note', text: '装好后用你自己的模型，这里只是包里用到的模型引用。' }),
    );
  }

  function installSection(pkg) {
    return el('section', { class: 'sec' },
      el('h2', { text: '怎么装' }),
      el('ol', { class: 'steps' },
        step(1, '装好 Hob', '在电脑或手机上打开 Hob。', 'step'),
        step(2, '打开「市场」→「助手与群」', `搜索「${pkg.name}」。`, 'step'),
        step(3, '点安装', '也可以下载 .hobpack，在 Hob 里选择导入文件。', 'step'),
      ),
      el('p', { class: 'note', text: '导入后技能默认停用，确认内容后再启用。包来源由 Hob 校验，作者名由分享者填写。' }),
    );
  }

  function infoSection(pkg) {
    const rows = [
      kvRow('版本', pkg.version ? `v${pkg.version}` : '未声明'),
      kvRow('作者', pkg.author || '未署名'),
      kvRow('类型', KIND_LABEL[pkg.kind]),
      kvRow('分类', pkg.category || '未分类'),
      kvRow('许可证', pkg.license || '未声明'),
      kvRow('体积', pkg.size ? fmtBytes(pkg.size) : '未声明'),
      kvRow('最低 Hob 版本', pkg.minHobVersion || '没有要求'),
      kvRow('发布时间', fmtDate(pkg.publishedAt) || '未声明'),
      kvRow('更新时间', fmtDate(pkg.updatedAt) || '未声明'),
      kvRow('标识', pkg.id, { mono: true }),
    ];
    if (pkg.sourceUrl) {
      rows.push(kvRow('来源', el('a', { href: pkg.sourceUrl, target: '_blank', rel: 'noopener noreferrer', text: pkg.sourceUrl })));
    }
    return el('section', { class: 'sec' },
      el('h2', { text: '包信息' }),
      el('div', { class: 'kv' }, rows),
      pkg.sha256 ? shaBlock(pkg.sha256) : null,
    );
  }

  function notesSection(notes) {
    return el('section', { class: 'sec' },
      el('h2', { text: '更新日志' }),
      el('p', { class: 'desc', text: notes }),
    );
  }

  function detailBody(pkg) {
    const installs = fmtInstalls(pkg.installs);
    const meta = [];
    if (installs) meta.push(metaItem('download', `${installs} 次安装`));
    if (pkg.size) meta.push(metaItem('archive', fmtBytes(pkg.size)));
    const updated = when(pkg.updatedAt || pkg.publishedAt);
    if (updated) meta.push(metaItem('clock', `${updated}更新`));

    const download = pkg.downloadUrl
      ? el('a', { class: 'btn primary', href: pkg.downloadUrl, rel: 'noopener', download: '' }, icon('download', 15), '下载 .hobpack')
      : el('span', { class: 'btn', 'aria-disabled': 'true' }, '没有下载地址');

    const sections = [];
    if (pkg.description && pkg.description !== pkg.summary) {
      sections.push(el('section', { class: 'sec' },
        el('h2', { text: '简介' }),
        el('p', { class: 'desc', text: pkg.description }),
      ));
    }
    if (pkg.skills.length) sections.push(skillsSection(pkg.skills));
    if (pkg.models.length) sections.push(modelsSection(pkg.models));
    sections.push(installSection(pkg));
    sections.push(infoSection(pkg));
    if (pkg.releaseNotes) sections.push(notesSection(pkg.releaseNotes));

    return el('div', { class: 'detail' },
      backLink(),
      el('header', { class: 'hero' },
        kindIcon(pkg),
        el('div', { class: 'hero-main' },
          el('h1', { class: 'hero-name', text: pkg.name, tabindex: '-1' }),
          el('p', { class: 'hero-sub', text: [pkg.author || '未署名', KIND_LABEL[pkg.kind], pkg.version ? `v${pkg.version}` : ''].filter(Boolean).join(' · ') }),
          pkg.summary ? el('p', { class: 'hero-desc', text: pkg.summary }) : null,
          meta.length ? el('div', { class: 'hero-meta' }, meta) : null,
        ),
        el('div', { class: 'hero-actions' }, download),
      ),
      sections,
    );
  }

  function notFoundState(id) {
    return el('div', { class: 'detail' },
      backLink(),
      el('div', { class: 'state slim' },
        el('div', { class: 'state-icon' }, icon('info', 26)),
        el('div', { class: 'state-title', text: '没有找到这个包' }),
        el('p', { class: 'state-desc', text: `社区里没有标识为「${id}」的助手或群，可能已经被作者下架，或者链接不对。` }),
        el('div', { class: 'state-actions' }, el('a', { class: 'btn', href: '#/' }, '返回社区')),
      ),
    );
  }

  function withdrawnState(pkg) {
    return el('div', { class: 'detail' },
      backLink(),
      el('div', { class: 'state slim' },
        el('div', { class: 'state-icon bad' }, icon('alert', 26)),
        el('div', { class: 'state-title', text: `${pkg.name} 已下架` }),
        el('p', { class: 'state-desc', text: `这个包已从来源移除（${STATUS_LABEL[pkg.status] || pkg.status}），不能再安装。` }),
        el('div', { class: 'state-actions' }, el('a', { class: 'btn', href: '#/' }, '返回社区')),
      ),
    );
  }

  function renderDetail(id) {
    controls.hidden = true;
    if (state.loading) {
      view.replaceChildren(el('div', { class: 'detail' }, backLink(), skeletonGrid()));
      return;
    }
    if (state.error) {
      view.replaceChildren(el('div', { class: 'detail' }, backLink(), errorState()));
      return;
    }
    const pkg = state.index.byId.get(id);
    if (!pkg) {
      view.replaceChildren(notFoundState(id));
      return;
    }
    if (pkg.status !== 'published') {
      view.replaceChildren(withdrawnState(pkg));
      return;
    }
    view.replaceChildren(detailBody(pkg));
  }

  /* ---------- 路由 ---------- */

  function currentRoute() {
    const hash = location.hash || '#/';
    const match = /^#\/p\/(.+?)\/?$/.exec(hash);
    if (match) {
      let id = match[1];
      try { id = decodeURIComponent(id); } catch { /* 保留原文 */ }
      return { name: 'detail', id };
    }
    return { name: 'list' };
  }

  function updateTitle(route) {
    const pkg = route.name === 'detail' && state.index ? state.index.byId.get(route.id) : null;
    if (route.name === 'detail') {
      const title = pkg ? `${pkg.name} · Hob 社区` : '没有找到这个包 · Hob 社区';
      const description = pkg
        ? `${pkg.name}：${pkg.summary || 'Hob 社区的助手 / 群'}。作者 ${pkg.author || '未署名'}，v${pkg.version || '—'}。下载 .hobpack 导入 Hob 就能用。`
        : '这个包可能已经下架。';
      document.title = title;
      if (descMeta) descMeta.setAttribute('content', description);
      if (ogTitle) ogTitle.setAttribute('content', title);
      if (ogDesc) ogDesc.setAttribute('content', description);
    } else {
      const title = 'Hob 社区 · 助手与群';
      const description = '浏览 Hob 社区里的助手与群：看简介、技能和安装要求，下载 .hobpack 导入 Hob 就能用。';
      document.title = title;
      if (descMeta) descMeta.setAttribute('content', description);
      if (ogTitle) ogTitle.setAttribute('content', title);
      if (ogDesc) ogDesc.setAttribute('content', description);
    }
  }

  function render() {
    const route = currentRoute();
    if (route.name === 'detail') renderDetail(route.id);
    else renderList();
    updateTitle(route);
  }

  function focusView() {
    const heading = view.querySelector('h1');
    if (heading) {
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    } else {
      document.getElementById('main').focus({ preventScroll: true });
    }
  }

  /* ---------- 启动 ---------- */

  qInput.addEventListener('input', () => {
    state.query = qInput.value;
    if (currentRoute().name === 'detail') {
      location.hash = '#/';
      return;
    }
    renderList();
  });

  sortSelect.addEventListener('change', () => {
    state.sort = sortSelect.value === 'name' ? 'name' : 'new';
    renderList();
  });

  window.addEventListener('hashchange', () => {
    render();
    window.scrollTo(0, 0);
    focusView();
  });

  render();
  loadIndex();
})();
