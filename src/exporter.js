/**
 * exporter.js — 报告多格式导出（打印友好 HTML / Word .doc HTML）
 * 纯函数生成 HTML 字符串；浏览器下载由调用方或 download 函数处理。
 */

/** 转义 HTML 文本 */
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** 摘要段 */
function summaryBlock(rep) {
  const s = (rep && rep.summary) || {};
  const sub = (rep && rep.subject) || {};
  return `<h1>${esc((rep && rep.meta && rep.meta.title) || '择日专业报告')}</h1>
<p class="meta">生成时间：${esc((rep && rep.meta && rep.meta.generatedAt) || '')} ｜ 引擎版本：${esc((rep && rep.meta && rep.meta.engineVersion) || '')}</p>
<table class="kv"><tr><th>事项</th><td>${esc(sub.affairName || '')}</td></tr><tr><th>日期</th><td>${esc(sub.date || '')}</td></tr><tr><th>综合结论</th><td>${esc(s.verdict || '')}</td></tr><tr><th>得分 / 等级</th><td>${esc(s.score || '')} / ${esc(s.grade || '')}</td></tr></table>
<p><strong>一句话：</strong>${esc(s.oneLiner || '')}</p>`;
}

/** 各章节 */
function sectionsBlock(rep) {
  const sections = (rep && rep.sections) || [];
  if (!sections.length) return '';
  return sections.map((sec) => {
    const rows = (sec.items || []).map((it) => `<tr><td>${esc(it.label)}</td><td>${esc(it.verdict || '')}</td><td>${esc(it.value || '')}</td><td>${esc(it.note || '')}</td><td>${esc(it.source || '')}</td></tr>`).join('');
    return `<h2>${esc(sec.title)} <small>（${esc(sec.verdict || '')}，${esc(sec.score != null ? sec.score : '—')} 分）</small></h2>
<table class="data"><thead><tr><th>条目</th><th>结论</th><th>说明</th><th>备注</th><th>来源</th></tr></thead><tbody>${rows}</tbody></table>`;
  }).join('\n');
}

/** 依据链 / 结论 / 免责 */
function tailBlock(rep) {
  const chain = (rep && rep.evidenceChain) || [];
  const concl = (rep && rep.conclusion) || {};
  const chainRows = chain.map((e) => `<tr><td>${esc(e.layer)}</td><td>${esc(e.rule)}</td><td>${esc(e.verdict)}</td><td>${esc(e.reason)}</td><td>${esc(e.source)}</td></tr>`).join('');
  const caveats = (concl.caveats || []).map((c) => `<li>${esc(c)}</li>`).join('');
  return `<h2>依据链</h2>
<table class="data"><thead><tr><th>层</th><th>规则/要点</th><th>结论</th><th>理由</th><th>来源</th></tr></thead><tbody>${chainRows}</tbody></table>
<h2>结论</h2><p>${esc(concl.text || '')}</p>
<h3>诚实边界</h3><ul>${caveats}</ul>
<h3>免责声明</h3><p class=" disclaimer">${esc((rep && rep.disclaimer) || '')}</p>`;
}

/** 打印友好 HTML（A4、白底黑字、表格分页友好） */
export function toPrintHtml(report) {
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>${esc((report && report.meta && report.meta.title) || '择日报告')}</title>
<style>
@page{size:A4;margin:18mm}body{font-family:"Songti SC","SimSun",serif;color:#111;background:#fff;font-size:12px;line-height:1.6}
h1{font-size:22px;text-align:center;border-bottom:2px solid #333;padding-bottom:10px}h2{font-size:15px;border-left:4px solid #333;padding-left:8px;margin-top:20px;page-break-after:avoid}h3{font-size:13px;margin-top:14px}
table{width:100%;border-collapse:collapse;margin:8px 0}th,td{border:1px solid #999;padding:5px 7px;vertical-align:top;text-align:left}
th{background:#f0f0f0}table.kv th{width:100px;background:#f7f7f7}table.data{font-size:10px}table.data th,table.data td{word-break:break-word}
.meta{text-align:center;color:#555;font-size:10px}.disclaimer{font-size:10px;color:#444;background:#f7f7f7;padding:8px}
thead{display:table-header-group}tr{page-break-inside:avoid}
@media print{button{display:none}}
</style></head><body>
${summaryBlock(report)}${sectionsBlock(report)}${tailBlock(report)}
<p style="text-align:center;margin-top:24px;font-size:10px;color:#777">— 择日专业报告 · 民俗文化层参考 —</p>
</body></html>`;
}

/** Word .doc 可打开的 HTML（application/msword） */
export function toDocHtml(report) {
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8">
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>90</w:Zoom></w:WordDocument></xml><![endif]-->
<style>body{font-family:"SimSun",serif;font-size:12px}h1{font-size:20px;text-align:center}h2{font-size:15px;border-bottom:1px solid #999}table{border-collapse:collapse;width:100%}th,td{border:1px solid #666;padding:4px 6px;font-size:10px}.disclaimer{color:#555}</style>
</head><body>${summaryBlock(report)}${sectionsBlock(report)}${tailBlock(report)}</body></html>`;
}

/** 浏览器下载（打印HTML 或 Word 文档），Node 返回字符串 */
export function downloadHtml(html, filename, mime = 'text/html') {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return html;
  try {
    const blob = new Blob([html], { type: mime + ';charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click();
    document.body.removeChild(a); setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch (e) { return html; }
}

export function boundaryNote() {
  return '报告格式为结构化结果的呈现层，内容属民俗文化层参考，不构成现实决策依据。';
}

export const Exporter = { toPrintHtml, toDocHtml, downloadHtml, boundaryNote };
export default Exporter;
