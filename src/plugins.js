/**
 * plugins.js — 择日 APP 插件化规则系统（纯函数，无 DOM）
 *
 * 只新增本文件，不改动任何现有文件。复用 packio.js 的 validatePack 思路：
 * 规则包本体仍由 packio.validatePack 校验，本模块只增加「manifest 规范 +
 * 加载/启用/禁用/冲突检测」这一层，并把 registry 当作纯函数闭包管理。
 *
 * 诚实声明：插件化为文化规则扩展机制，第三方规则包需自行甄别，不宣称权威。
 */

import { validatePack } from './packio.js';

/** 当前规则引擎版本，用于 manifest.requires.engineVersion 的最低版本比较 */
export const ENGINE_VERSION = '1.0.0';

/** manifest 字段规范（仅作文档/校验用，不是强制 schema 执行器） */
export const PLUGIN_MANIFEST_SCHEMA = {
  type: 'object',
  description: '择日 APP 插件清单：规则包或模块的自描述信息',
  required: ['id', 'name', 'version', 'kind', 'entry'],
  properties: {
    id: {
      type: 'string',
      pattern: '^[a-zA-Z0-9_\\u4e00-\\u9fa5-]{1,60}$',
      description: '插件唯一标识（字母数字下划线汉字或连字符，1-60 位）'
    },
    name: { type: 'string', minLength: 1, description: '显示名称' },
    version: { type: 'string', pattern: '^\\d+\\.\\d+\\.\\d+$', description: '语义化版本 x.y.z' },
    author: { type: 'string', description: '作者（可选）' },
    description: { type: 'string', description: '简介（可选）' },
    kind: { type: 'string', enum: ['rule-pack', 'module'], description: '插件种类' },
    entry: { type: 'string', minLength: 1, description: '入口标识：规则包 id 或模块入口名' },
    enabled: { type: 'boolean', default: true, description: '是否启用（缺省 true）' },
    requires: {
      type: 'object',
      description: '依赖声明（可选）',
      properties: {
        engineVersion: {
          type: 'string',
          pattern: '^\\d+\\.\\d+\\.\\d+$',
          description: '所需最低引擎版本（语义化 x.y.z）'
        }
      },
      additionalProperties: false
    },
    affairs: {
      type: 'array',
      items: { type: 'string' },
      description: '适用事项（可选，事项 id 数组）'
    },
    sources: {
      type: 'array',
      items: { type: 'string' },
      description: '依据来源（可选，文献/流派字符串数组）'
    }
  },
  additionalProperties: false,
  boundaryNote: '插件化为文化规则扩展机制，第三方规则包需自行甄别，不宣称权威。'
};

/** 合法的插件种类 */
const KINDS = ['rule-pack', 'module'];

/** 把非数组安全转成字符串数组（manifest 可选字段规范化用） */
function toStringArray(v) {
  if (!Array.isArray(v)) return [];
  return v.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim());
}

/** 规范化 manifest：补齐可选字段，去除未知字段（保留原始副本在 _raw 供追溯） */
function normalizeManifest(input) {
  const m = {
    id: String(input.id || ''),
    name: String(input.name || ''),
    version: String(input.version || ''),
    kind: input.kind,
    entry: String(input.entry || ''),
    author: String(input.author || ''),
    description: String(input.description || ''),
    enabled: input.enabled !== false,
    affairs: toStringArray(input.affairs),
    sources: toStringArray(input.sources)
  };
  // requires 缺省不写入字段，避免空串在反序列化时被当作非法版本
  const reqVer =
    input.requires && typeof input.requires === 'object' && input.requires.engineVersion;
  if (reqVer) m.requires = { engineVersion: String(reqVer) };
  return m;
}

/**
 * 校验 manifest。
 * @returns {{ok:boolean, errors:string[], manifest:object|null}}
 */
export function validateManifest(m) {
  const errors = [];
  if (!m || typeof m !== 'object' || Array.isArray(m)) {
    return { ok: false, errors: ['manifest 须为对象'], manifest: null };
  }
  for (const key of ['id', 'name', 'version', 'kind', 'entry']) {
    if (m[key] === undefined || m[key] === null || String(m[key]).trim() === '') {
      errors.push(`${key}: 必填`);
    }
  }
  if (errors.length) return { ok: false, errors, manifest: null };

  if (!/^[a-zA-Z0-9_\u4e00-\u9fa5-]{1,60}$/.test(String(m.id))) {
    errors.push('id: 须为 1-60 位字母数字下划线汉字或连字符');
  }
  if (typeof m.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(m.version)) {
    errors.push('version: 须为语义化版本 x.y.z（如 1.0.0）');
  }
  if (!KINDS.includes(m.kind)) errors.push(`kind: 须为 ${KINDS.join(' 或 ')} 之一`);
  if (m.enabled !== undefined && typeof m.enabled !== 'boolean') errors.push('enabled: 须为布尔值');
  if (m.requires !== undefined) {
    if (!m.requires || typeof m.requires !== 'object' || Array.isArray(m.requires)) {
      errors.push('requires: 须为对象');
    } else if (
      m.requires.engineVersion !== undefined &&
      m.requires.engineVersion !== '' &&
      (typeof m.requires.engineVersion !== 'string' ||
        !/^\d+\.\d+\.\d+$/.test(m.requires.engineVersion))
    ) {
      errors.push('requires.engineVersion: 须为语义化版本 x.y.z');
    }
  }
  if (m.affairs !== undefined && !Array.isArray(m.affairs)) errors.push('affairs: 须为字符串数组');
  if (m.sources !== undefined && !Array.isArray(m.sources)) errors.push('sources: 须为字符串数组');

  return {
    ok: errors.length === 0,
    errors,
    manifest: errors.length === 0 ? normalizeManifest(m) : null
  };
}

/** 语义化版本三段数字比较：a > b 返回正数，a < b 返回负数，相等返回 0 */
function compareVersions(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** 规则包的规范化表达（仅保留 packio 认可的字段 + imported 由 registry 管理） */
function normalizePack(input) {
  const p = input || {};
  return {
    id: String(p.id || ''),
    name: String(p.name || ''),
    source: String(p.source || ''),
    version: String(p.version || ''),
    note: String(p.note || ''),
    rules: Array.isArray(p.rules) ? p.rules : []
  };
}

/**
 * 创建插件注册表（纯函数闭包，不触碰 DOM / localStorage）。
 * @param {Array<{manifest:object, pack:object}>} initial 初始插件列表
 */
export function createRegistry(initial = []) {
  /** @type {Map<string, {manifest:object, pack:object}>} */
  const store = new Map();

  function keyOf(id) {
    return String(id || '');
  }

  function add(entry) {
    if (!entry || typeof entry !== 'object') return { ok: false, errors: ['插件项须为对象'], id: '' };
    const vr = validateManifest(entry.manifest);
    const errors = vr.errors.map((e) => `manifest.${e}`);
    if (!vr.ok) return { ok: false, errors, id: String((entry.manifest && entry.manifest.id) || '') };

    const m = vr.manifest;
    let pack = null;
    if (m.kind === 'rule-pack') {
      const pr = validatePack(entry.pack);
      if (!pr.ok) {
        return { ok: false, errors: pr.errors.map((e) => `pack.${e}`), id: m.id };
      }
      // 先让 packio.validatePack 校验原始包（保留 imported/importedAt 等字段），
      // 再仅保留规范字段；注意不能用已规范化的 pack 再校验一次——packio 的 id
      // 正则不接受连字符，而 validatePack 自身会为内部字段补上该正则不接受的元数据。
      pack = normalizePack(pr.pack);
      // entry 必须与规则包 id 对齐：防止 manifest 指向未提供的包
      if (m.entry !== pack.id) {
        errors.push(`entry: 须与规则包 id 一致（entry=${m.entry}, pack.id=${pack.id}）`);
        return { ok: false, errors, id: m.id };
      }
    } else {
      // module：不强制提供规则包，但如提供则做基本对象检查
      if (entry.pack !== undefined && entry.pack !== null && typeof entry.pack !== 'object') {
        errors.push('pack: 模块插件的 pack 须为对象或省略');
        return { ok: false, errors, id: m.id };
      }
      pack = entry.pack ? normalizePack(entry.pack) : null;
    }
    // 同 id 覆盖（与 packio.mergePack 语义一致）
    store.set(m.id, { manifest: m, pack });
    return { ok: true, errors: [], id: m.id };
  }

  // 初始化：静默跳过非法项，保证注册表始终处于可用状态
  if (Array.isArray(initial)) {
    for (const entry of initial) add(entry);
  }

  const api = {
    version: ENGINE_VERSION,

    /** 列出全部插件（含禁用项），返回浅拷贝的 {manifest, pack} 数组 */
    list() {
      return Array.from(store.values()).map((e) => ({ manifest: { ...e.manifest }, pack: e.pack }));
    },

    /** 按 id 取单个插件（含 manifest 与 pack），不存在返回 null */
    get(id) {
      const e = store.get(keyOf(id));
      if (!e) return null;
      return { manifest: { ...e.manifest }, pack: e.pack };
    },

    /** 注册插件：校验 manifest + pack，返回 {ok, errors, id} */
    register(manifest, pack) {
      return add({ manifest, pack });
    },

    /** 注销插件，返回是否确实移除了一个 */
    unregister(id) {
      return store.delete(keyOf(id));
    },

    /** 启用插件，返回是否找到该 id */
    enable(id) {
      const e = store.get(keyOf(id));
      if (!e) return false;
      e.manifest.enabled = true;
      return true;
    },

    /** 禁用插件，返回是否找到该 id */
    disable(id) {
      const e = store.get(keyOf(id));
      if (!e) return false;
      e.manifest.enabled = false;
      return true;
    },

    /** 仅列出已启用插件 */
    enabled() {
      return api.list().filter((e) => e.manifest.enabled === true);
    },

    /** 序列化为 JSON 字符串 */
    toJSON() {
      return JSON.stringify({ version: ENGINE_VERSION, plugins: api.list() });
    },

    /**
     * 从 JSON 字符串/对象恢复注册表（容错：非法项跳过）。
     * 返回本 registry 实例，便于链式调用。
     */
    fromJSON(json) {
      let parsed = json;
      if (typeof json === 'string') {
        try {
          parsed = JSON.parse(json || '{}');
        } catch {
          return api; // 坏 JSON：保持现状，不抛错
        }
      }
      const items =
        parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? parsed.plugins
          : parsed;
      store.clear();
      if (Array.isArray(items)) {
        for (const entry of items) add(entry);
      }
      return api;
    }
  };

  return api;
}

/**
 * 冲突检测：只列事实，不裁决。
 * @returns {Array<{type:'id'|'affair-overlap'|'version', detail:string, ids:string[]}>}
 */
export function detectConflicts(registry) {
  const out = [];
  if (!registry || typeof registry.list !== 'function') return out;
  const all = registry.list();
  const active = all.filter((e) => e.manifest.enabled === true);

  // 1) id 冲突：list 中出现重复 id（正常由 register 覆盖避免，但反序列化历史数据可能重复）
  const seen = new Map();
  for (const e of all) {
    const id = e.manifest.id;
    seen.set(id, (seen.get(id) || 0) + 1);
  }
  for (const [id, n] of seen) {
    if (n > 1) {
      out.push({
        type: 'id',
        detail: `插件 id「${id}」出现 ${n} 次，注册时应保持唯一（同 id 会覆盖）`,
        ids: [id]
      });
    }
  }

  // 2) 同一事项多包结论冲突：仅列出门槛加重叠事实，不判断谁对谁错
  const byAffair = new Map();
  for (const e of active) {
    const { id, affairs } = e.manifest;
    const packAffairs = new Set(Array.isArray(affairs) ? affairs : []);
    const rules = e.pack && Array.isArray(e.pack.rules) ? e.pack.rules : [];
    // 该事项下各规则的权重集合（仅作事实陈列，不裁决）
    const weightsByAffair = new Map();
    for (const r of rules) {
      if (r && typeof r.affair === 'string') {
        packAffairs.add(r.affair);
        if (!weightsByAffair.has(r.affair)) weightsByAffair.set(r.affair, new Set());
        weightsByAffair.get(r.affair).add(String(r.weight || ''));
      }
    }
    for (const a of packAffairs) {
      if (!byAffair.has(a)) byAffair.set(a, new Map());
      const m = byAffair.get(a);
      if (!m.has(id)) m.set(id, new Set());
      const wset = weightsByAffair.get(a);
      if (wset) {
        for (const w of wset) m.get(id).add(w);
      }
    }
  }
  for (const [affair, m] of byAffair) {
    if (m.size < 2) continue;
    const ids = Array.from(m.keys());
    const detailParts = ids.map((id) => `${id}(权重门槛:${Array.from(m.get(id)).join(',') || '-'})`);
    out.push({
      type: 'affair-overlap',
      detail: `事项「${affair}」被 ${m.size} 个已启用规则包覆盖：${detailParts.join('；')}；仅列事实，不裁决结论`,
      ids
    });
  }

  // 3) 版本过低：requires.engineVersion > 当前 ENGINE_VERSION
  for (const e of active) {
    const req = e.manifest.requires && e.manifest.requires.engineVersion;
    if (req && compareVersions(req, ENGINE_VERSION) > 0) {
      out.push({
        type: 'version',
        detail: `插件「${e.manifest.id}」要求引擎 ${req}，高于当前 ${ENGINE_VERSION}，可能无法正常工作`,
        ids: [e.manifest.id]
      });
    }
  }

  return out;
}

/**
 * 从 localStorage 字符串恢复注册表（容错）：坏 JSON / 空值均不抛错。
 * @param {string} json localStorage.getItem 得到的字符串
 * @param {{localStorage?:object, key?:string, storageKey?:string}} deps 依赖注入
 */
export function loadFromStorage(json, deps = {}) {
  const registry = createRegistry();
  let raw = json;
  const storage = deps.localStorage;
  if ((raw === undefined || raw === null) && storage && typeof storage.getItem === 'function') {
    const key = deps.storageKey || deps.key || 'plugins';
    try {
      raw = storage.getItem(key);
    } catch {
      raw = null;
    }
  }
  if (typeof raw !== 'string' || raw.trim() === '') return registry;
  return registry.fromJSON(raw);
}

/** 诚实说明插件边界：文化规则扩展，不宣称权威 */
export function boundaryNote() {
  return (
    '插件化仅为择日文化规则的扩展机制，方便加载第三方规则包与模块；' +
    '第三方规则包由作者自行署名与解释，内容需用户自行甄别，' +
    '本系统不对任何规则的真实性、权威性或准确性作出保证，也不宣称权威。'
  );
}

export const Plugins = {
  ENGINE_VERSION,
  PLUGIN_MANIFEST_SCHEMA,
  validateManifest,
  createRegistry,
  detectConflicts,
  loadFromStorage,
  boundaryNote
};

export default Plugins;
