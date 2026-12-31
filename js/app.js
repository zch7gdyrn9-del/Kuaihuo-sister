/* 界面与交互。所有数据只在本机 IndexedDB,不发起任何网络请求。 */
(function () {
  'use strict';
  const { CATS, IN_CATS, CAT_ICON } = Logic;
  const $app = document.getElementById('app');

  const S = {
    txs: [], settings: { budgets: {}, goals: [], rules: {}, lastBackup: 0 },
    tab: 'home', planTab: 'budget', month: '', type: 'all', allMonths: false, q: '', limit: 120,
    sheet: null, toast: '',
  };

  // ---------- 小工具 ----------
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = x => '¥' + Math.round(x).toLocaleString('zh-CN');
  const money2 = x => '¥' + (Math.round(x * 100) / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const short = x => x >= 10000 ? (x / 10000).toFixed(1) + '万' : Math.round(x).toLocaleString('zh-CN');
  const todayStr = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
  const ymLabel = ym => `${ym.slice(0, 4)}年${Number(ym.slice(5))}月`;
  const catColor = id => (CATS.find(c => c.id === id) || {}).color || 'var(--c9)';
  const SRC = { wx: '微信', ali: '支付宝', boc: '中国银行' };

  let saveT;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => { DB.set('txs', S.txs); DB.set('settings', S.settings); }, 150);
  }
  function toast(msg) {
    S.toast = msg; render();
    setTimeout(() => { if (S.toast === msg) { S.toast = ''; render(); } }, 2400);
  }

  // ---------- 派生数据 ----------
  function derived() {
    const mm = Logic.byMonth(S.txs);
    const keys = Object.keys(mm).sort();
    if (!S.month || (!keys.includes(S.month) && keys.length)) S.month = keys.length ? keys[keys.length - 1] : todayStr().slice(0, 7);
    const sg = Logic.suggest(S.txs, todayStr());
    const budgets = {};
    for (const c of CATS) budgets[c.id] = S.settings.budgets[c.id] != null ? S.settings.budgets[c.id] : (sg.cats[c.id] || 0);
    return { mm, keys, sg, budgets };
  }
  function lastMonths(mm, endYm, n) {
    const [y, m] = endYm.split('-').map(Number), out = [];
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(y, m - 1 - i, 1), key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const o = mm[key] || { in: 0, out: 0 };
      out.push({ key, in: o.in, out: o.out });
    }
    return out;
  }

  // ---------- 吉祥物(小兔) ----------
  const MASCOT = '<svg class="mascot" viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="22" cy="14" rx="7" ry="13" fill="#fff" stroke="#f3b6cb" stroke-width="2.5"/><ellipse cx="22" cy="15" rx="3.2" ry="8" fill="#ffd3e1"/><ellipse cx="42" cy="14" rx="7" ry="13" fill="#fff" stroke="#f3b6cb" stroke-width="2.5"/><ellipse cx="42" cy="15" rx="3.2" ry="8" fill="#ffd3e1"/><circle cx="32" cy="38" r="22" fill="#fff" stroke="#f3b6cb" stroke-width="2.5"/><circle cx="24" cy="38" r="2.6" fill="#3b2f3a"/><circle cx="40" cy="38" r="2.6" fill="#3b2f3a"/><ellipse cx="18" cy="44" rx="4.2" ry="2.8" fill="#ffc2d6"/><ellipse cx="46" cy="44" rx="4.2" ry="2.8" fill="#ffc2d6"/><path d="M28.5 44.5q3.5 3.6 7 0" fill="none" stroke="#3b2f3a" stroke-width="2" stroke-linecap="round"/><path d="M30.6 41.2h2.8l-1.4 1.8z" fill="#f08aa9"/></svg>';
  const GREET = ['今天也要好好存钱呀', '每一笔都有去处', '小金库在慢慢变大', '花得开心,存得安心'];

  // ---------- 图标 ----------
  const ICON = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>',
    plan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    set: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2.1-1.2L14 3h-4l-.5 2.7a7 7 0 0 0-2.1 1.2l-2.3-1-2 3.4 2 1.5A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2.1 1.2L10 21h4l.5-2.7a7 7 0 0 0 2.1-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z"/></svg>',
  };

  // ---------- 页面:概览 ----------
  function pageHome(D) {
    if (!S.txs.length) return emptyState();
    const cur = D.mm[S.month] || { in: 0, out: 0, cats: {} };
    const net = cur.in - cur.out;
    const rate = cur.in > 0 ? Math.round((net / cur.in) * 100) : null;
    const plan = Logic.spendPlan(S.txs, D.budgets, S.month, todayStr());
    const items = CATS.map(c => ({ id: c.id, color: c.color, value: cur.cats[c.id] || 0 })).filter(i => i.value > 0).sort((a, b) => b.value - a.value);
    const bud = plan.rows.filter(r => r.budget > 0).sort((a, b) => b.ratio - a.ratio).slice(0, 4);
    const months = lastMonths(D.mm, D.keys[D.keys.length - 1] || S.month, 12);
    const pct = plan.totalBudget ? Math.min(100, (plan.totalSpent / plan.totalBudget) * 100) : 0;
    const bst = plan.totalBudget === 0 ? '' : plan.totalSpent > plan.totalBudget ? 'over' : plan.totalSpent / plan.totalBudget > .8 ? 'warn' : '';
    return `
    <div class="grid two">
      <section class="card hero span2">
        <div class="label">${ymLabel(S.month)} 结余</div>
        <div class="big num ${net < 0 ? 'neg' : ''}">${net < 0 ? '-' : ''}${money(Math.abs(net))}</div>
        <div class="row">
          <div class="cell"><i><span class="dot" style="background:var(--s1)"></span>收入</i><b class="num">${money(cur.in)}</b></div>
          <div class="cell"><i><span class="dot" style="background:var(--s2)"></span>支出</i><b class="num">${money(cur.out)}</b></div>
          <div class="cell"><i>储蓄率</i><b class="num">${rate == null ? '–' : rate + '%'}</b></div>
        </div>
      </section>
      <section class="card">
        <h2>本月预算 <span class="chip ${bst === 'over' ? 'over' : bst === 'warn' ? 'warn' : 'ok'}">${plan.totalBudget ? (bst === 'over' ? '😱 已超支' : bst === 'warn' ? '😟 接近上限' : '😊 正常') : '未设置'}</span></h2>
        ${plan.totalBudget ? `
          <div class="brow"><span class="nm">总预算 ${money(plan.totalBudget)}</span><b class="num">${money(plan.totalSpent)}</b><div class="pb ${bst}"><i style="width:${pct}%"></i></div></div>
          ${bud.map(r => `<div class="brow"><span class="nm"><span class="dot" style="background:${catColor(r.id)}"></span>${r.id}</span><span class="sub num">${money(r.spent)} / ${money(r.budget)}</span><div class="pb ${r.status === 'over' ? 'over' : r.status === 'warn' ? 'warn' : ''}"><i style="width:${Math.min(100, r.ratio * 100)}%"></i></div></div>`).join('')}
        ` : '<p class="hint">还没有预算。到「计划」页点“采用历史建议”,一键生成。</p>'}
      </section>
      <section class="card">
        <h2>支出分类</h2>
        <div class="donutwrap">
          <div class="donutbox">${Charts.donut(items, cur.out)}<div class="mid"><b class="num">${money(cur.out)}</b><span>总支出</span></div></div>
          <div class="legend">${items.slice(0, 8).map(i => `<div class="li"><span class="dot" style="background:${i.color}"></span><span>${i.id}</span><b class="num">${money(i.value)}</b><em class="num">${Math.round(i.value / cur.out * 100)}%</em></div>`).join('') || '<p class="hint">本月暂无支出</p>'}</div>
        </div>
      </section>
      ${staleBanner()}
      <section class="card span2">
        <h2>近 12 个月 <span class="key"><span><i class="dot" style="background:var(--s1)"></i>收入</span><span><i class="dot" style="background:var(--s2)"></i>支出</span></span></h2>
        ${Charts.bars(months, S.month, short, window.innerWidth >= 820)}
        <p class="hint" style="margin:6px 0 0">点柱子切换月份</p>
      </section>
    </div>`;
  }

  // 首页提醒:某个来源超过 35 天没导入
  function staleBanner() {
    const cov = coverage(), today = todayStr(), stale = [];
    for (const s of ['wx', 'ali', 'boc']) {
      const c = cov[s]; if (!c) continue;
      const age = Math.round((Date.parse(today) - Date.parse(c.to)) / 864e5);
      if (age > 35) stale.push(`${SRC[s]}(到 ${c.to.slice(5)})`);
    }
    return stale.length ? `<section class="card span2" style="display:flex;gap:12px;align-items:center"><span style="font-size:26px">📮</span><div style="flex:1"><b>该导入新账单啦</b><div class="hint">${stale.join('、')} 已超过一个月没更新</div></div><button class="chip" data-act="import">去导入</button></section>` : '';
  }

  function emptyState() {
    return `<section class="card empty">${MASCOT}<h3>从导入账单开始吧~</h3>
      <p class="hint">微信 / 支付宝 / 中国银行的流水,选文件即可。<br>全部在本机解析,不联网、不上传。</p>
      <div class="btns" style="margin-top:16px"><button class="btn block" data-act="import">选择账单文件</button>
      <button class="btn ghost block" data-act="demo">先看看示例数据</button></div></section>`;
  }

  // ---------- 页面:流水 ----------
  function filteredTxs() {
    const q = S.q.trim().toLowerCase();
    let a = S.txs.filter(t => S.allMonths || t.date.startsWith(S.month));
    if (S.type === 'out') a = a.filter(t => !t.skip && t.dir === 'out');
    else if (S.type === 'in') a = a.filter(t => !t.skip && t.dir === 'in');
    else if (S.type === 'skip') a = a.filter(t => t.skip);
    if (q) a = a.filter(t => (t.party + t.item + t.cat + t.amt).toLowerCase().includes(q));
    return a.sort((x, y) => (y.date + y.time).localeCompare(x.date + x.time));
  }
  function pageTxs() {
    const a = filteredTxs(), shown = a.slice(0, S.limit);
    let html = '', day = '', dsum = 0;
    const groups = [];
    for (const t of shown) {
      if (t.date !== day) { day = t.date; groups.push({ day, rows: [] }); }
      groups[groups.length - 1].rows.push(t);
    }
    for (const g of groups) {
      const out = g.rows.filter(t => !t.skip && t.dir === 'out').reduce((s, t) => s + t.amt, 0);
      html += `<div class="dayhead"><span>${g.day.slice(5)}</span><span class="num">${out ? '支出 ' + money(out) : ''}</span></div><div class="card" style="padding:4px 14px"><div class="list">` +
        g.rows.map(t => `<button class="tx ${t.skip ? 'skipped' : ''}" data-act="edit" data-id="${esc(t.id)}">
          <span class="ic">${CAT_ICON[t.cat] || '📦'}</span>
          <span style="min-width:0"><div class="t1">${esc(t.party || t.item || '(无说明)')}</div><div class="t2">${t.skip ? '不计入 · ' + esc(t.skip) : esc(t.cat)} · ${SRC[t.src] || ''}${t.item && t.party ? ' · ' + esc(t.item) : ''}</div></span>
          <span class="amt num ${t.dir === 'in' && !t.skip ? 'in' : ''}">${t.dir === 'in' ? '+' : '-'}${money2(t.amt)}</span></button>`).join('') + '</div></div>';
    }
    return `<input class="search" type="search" placeholder="搜索商户、分类、金额" value="${esc(S.q)}" data-in="q">
      <div class="chips">${[['all', '全部'], ['out', '支出'], ['in', '收入'], ['skip', '已排除']].map(([k, n]) => `<button class="${S.type === k ? 'on' : ''}" data-act="type" data-v="${k}">${n}</button>`).join('')}
      <button class="${S.allMonths ? 'on' : ''}" data-act="allm">全部月份</button></div>
      ${html || '<div class="card empty" style="margin-top:14px"><p class="hint">没有符合条件的流水</p></div>'}
      ${a.length > shown.length ? `<button class="btn ghost block" style="margin-top:14px" data-act="more">显示更多(还有 ${a.length - shown.length} 条)</button>` : ''}`;
  }

  // ---------- 页面:计划 ----------
  function pagePlan(D) {
    const seg = `<div class="seg">${[['budget', '预算'], ['save', '存款'], ['spend', '消费']].map(([k, n]) => `<button class="${S.planTab === k ? 'on' : ''}" data-act="ptab" data-v="${k}">${n}</button>`).join('')}</div>`;
    if (!S.txs.length) return seg + '<div class="card empty"><p class="hint">导入账单后,这里会根据历史自动给出建议</p></div>';
    if (S.planTab === 'budget') {
      const total = Object.values(D.budgets).reduce((a, b) => a + b, 0);
      return seg + `<section class="card"><h2>每月预算 <span class="num" style="color:var(--ink)">${money(total)}</span></h2>
        ${CATS.map(c => `<div class="field"><div><span class="nm" style="display:flex;align-items:center;gap:8px"><span class="dot" style="background:${c.color}"></span>${c.id}</span><div class="hint">历史月均 ${money(D.sg.rawAvg ? D.sg.rawAvg[c.id] : 0)}</div></div>
          <input type="number" inputmode="numeric" min="0" step="10" value="${D.budgets[c.id]}" data-in="budget" data-id="${c.id}"></div>`).join('')}
        <div class="btns" style="margin-top:14px"><button class="btn ghost block" data-act="adopt">全部采用历史建议</button></div>
        <p class="hint" style="margin-top:10px">建议值 = 历史月均(≥6 个月时去掉最高月,避免一次性大额拉高),可变支出再留 10% 缓冲,向上取整到 10 元。基于 ${D.sg.months} 个完整月。</p></section>`;
    }
    if (S.planTab === 'save') {
      const sp = Logic.savePlan(D.sg, D.budgets, S.settings.goals);
      return seg + `<section class="card hero"><div class="label">按预算生活,每月可存</div>
        <div class="big num ${sp.capacity < 0 ? 'neg' : ''}">${money(sp.capacity)}</div>
        <div class="row"><div class="cell"><i>月均收入</i><b class="num">${money(D.sg.income)}</b></div><div class="cell"><i>预算合计</i><b class="num">${money(sp.totalBudget)}</b></div><div class="cell"><i>历史平均结余</i><b class="num">${money(sp.history)}</b></div></div></section>
        <section class="card" style="margin-top:14px"><h2>应急金目标</h2><div class="field"><div>6 个月支出<div class="hint">建议先存够这一笔再做其他目标</div></div><b class="num">${money(sp.emergency)}</b></div>
          <div class="field"><div>按当前每月可存,需要<div class="hint">${sp.capacity > 0 ? '' : '先调整预算,让每月有结余'}</div></div><b class="num">${sp.capacity > 0 ? Math.ceil(sp.emergency / sp.capacity) + ' 个月' : '–'}</b></div></section>
        <section class="card" style="margin-top:14px"><h2>我的目标 <button class="chip" data-act="addgoal">＋ 添加</button></h2>
          ${sp.goals.map((g, i) => `<div class="field"><div>${esc(g.name)}<div class="hint">目标 ${money(g.target)} · 已存 ${money(g.saved || 0)} · ${g.months} 个月</div></div><div style="text-align:right"><b class="num">${money(g.monthly)}/月</b><div><button class="hint" data-act="delgoal" data-i="${i}">删除</button></div></div></div>`).join('') || '<p class="hint">还没有目标。添加后会反推每月该存多少。</p>'}
          ${sp.goals.length ? `<p class="chip ${sp.feasible ? 'ok' : 'over'}" style="margin-top:12px">${sp.feasible ? '😊 可行' : '🥺 不够'}:目标合计每月 ${money(sp.goalTotal)},可存 ${money(Math.max(0, sp.capacity))}</p>` : ''}</section>`;
    }
    const pl = Logic.spendPlan(S.txs, D.budgets, S.month, todayStr());
    const stTxt = { ok: '😊 正常', warn: '😟 接近', over: '😱 超支', none: '未设' };
    return seg + `<section class="card hero"><div class="label">${ymLabel(S.month)} 还能花</div>
      <div class="big num ${pl.remain < 0 ? 'neg' : ''}">${pl.remain < 0 ? '-' : ''}${money(Math.abs(pl.remain))}</div>
      <div class="row"><div class="cell"><i>已花</i><b class="num">${money(pl.totalSpent)}</b></div><div class="cell"><i>剩余天数</i><b class="num">${pl.daysLeft} 天</b></div><div class="cell"><i>每天可花</i><b class="num">${pl.daysLeft ? money(pl.perDay) : '–'}</b></div></div></section>
      <section class="card" style="margin-top:14px"><h2>分类消费计划</h2>${pl.rows.filter(r => r.budget > 0 || r.spent > 0).map(r => `<div class="brow"><span class="nm"><span class="dot" style="background:${catColor(r.id)}"></span>${r.id} <span class="chip ${r.status === 'over' ? 'over' : r.status === 'warn' ? 'warn' : r.status === 'ok' ? 'ok' : ''}">${stTxt[r.status]}</span></span><span class="sub num">${r.remain >= 0 ? '剩 ' + money(r.remain) : '超 ' + money(-r.remain)}${r.perDay > 0 ? ' · 日均 ' + money(r.perDay) : ''}</span><div class="pb ${r.status === 'over' ? 'over' : r.status === 'warn' ? 'warn' : ''}"><i style="width:${Math.min(100, (isFinite(r.ratio) ? r.ratio : 1) * 100)}%"></i></div></div>`).join('')}</section>`;
  }

  // ---------- 页面:设置 ----------
  function coverageCard() {
    const cov = coverage(), today = todayStr();
    const rows = ['wx', 'ali', 'boc'].map(s => {
      const c = cov[s];
      if (!c) return `<div class="field"><span>${SRC[s]}</span><span class="hint">还没导入</span></div>`;
      const age = Math.round((Date.parse(today) - Date.parse(c.to)) / 864e5);
      const stale = age > 35;
      return `<div class="field"><div>${SRC[s]}<div class="hint num">${c.from} ~ ${c.to} · ${c.n} 条</div></div>
        <span class="chip ${stale ? 'warn' : 'ok'}">${stale ? '😟 ' + age + ' 天没更新' : '😊 最新'}</span></div>`;
    }).join('');
    const log = (S.settings.imports || []).slice(0, 6).map(i => `<div class="hint num" style="padding:3px 0">${new Date(i.at).toLocaleDateString('zh-CN')} · ${SRC[i.src]} · ${i.from}~${i.to} · 新增 ${i.added}/${i.total}</div>`).join('');
    return `<section class="card"><h2>数据覆盖</h2>${rows}${log ? `<div style="margin-top:10px"><div class="hint" style="font-weight:600">最近导入</div>${log}</div>` : ''}</section>`;
  }
  function pageSettings() {
    const last = S.settings.lastBackup ? new Date(S.settings.lastBackup).toLocaleDateString('zh-CN') : '从未';
    const demoN = S.txs.filter(t => t.demo).length;
    return coverageCard() + `<section class="card" style="margin-top:14px"><h2>数据</h2><div class="btns">
        <button class="btn block" data-act="import">导入账单(微信/支付宝/中国银行)</button>
        <button class="btn ghost block" data-act="export">导出备份(用于换设备/防丢)</button>
        <button class="btn ghost block" data-act="restore">从备份恢复</button></div>
        <p class="hint" style="margin-top:10px">已存 ${S.txs.length} 条流水 · 上次备份:${last}<br>iPhone 与 iPad 之间同步:导出备份 → AirDrop/文件 → 在另一台“从备份恢复”。</p></section>
      <section class="card" style="margin-top:14px"><h2>隐私</h2><p class="hint" style="margin:0">• 数据只保存在这台设备的浏览器存储里。<br>• 页面设置了安全策略,禁止任何网络请求,代码上没有上传功能。<br>• 页面首次安装后可断网使用。<br>• PDF 密码只在内存中使用,不保存。<br>• 如果清理 Safari 网站数据或删除主屏幕图标,数据会丢,请定期导出备份。</p></section>
      <section class="card" style="margin-top:14px"><h2>其他</h2><div class="btns">
        ${demoN ? `<button class="btn ghost block" data-act="cleardemo">清除示例数据(${demoN} 条)</button>` : `<button class="btn ghost block" data-act="demo">载入示例数据</button>`}
        <button class="btn danger block" data-act="wipe">删除全部数据</button></div>
        <p class="hint" style="margin-top:10px">已学习的分类规则:${Object.keys(S.settings.rules).length} 条 · 版本 1.0</p></section>`;
  }

  // ---------- 弹层 ----------
  function sheetHtml() {
    const sh = S.sheet; if (!sh) return '';
    let body = '';
    if (sh.type === 'edit') {
      const t = S.txs.find(x => x.id === sh.id); if (!t) return '';
      const cats = t.dir === 'in' ? IN_CATS : CATS.map(c => c.id);
      body = `<h3>${esc(t.party || t.item || '(无说明)')}</h3><div class="sub">${t.date} ${t.time} · ${SRC[t.src]} · <b class="num">${t.dir === 'in' ? '+' : '-'}${money2(t.amt)}</b></div>
        ${t.item && t.item !== t.party ? `<div class="hint">${esc(t.item)}</div>` : ''}
        <div class="catgrid">${cats.map(c => `<button class="${t.cat === c ? 'on' : ''}" data-act="setcat" data-c="${c}">${CAT_ICON[c] || ''} ${c}</button>`).join('')}</div>
        ${t.party ? `<label class="toggle"><span>以后同商户都归为所选分类</span><input type="checkbox" id="remember" ${sh.remember === false ? '' : 'checked'}></label>` : ''}
        <label class="toggle"><span>不计入收支(内部转账、重复等)</span><input type="checkbox" id="skipbox" ${t.skip ? 'checked' : ''} data-act="toggleskip"></label>
        ${t.skip ? `<div class="hint">原因:${esc(t.skip)}</div>` : ''}
        <button class="btn block" style="margin-top:12px" data-act="close">完成</button>`;
    } else if (sh.type === 'password') {
      body = `<div class="pw"><h3>PDF 需要密码</h3><div class="hint">${esc(sh.msg)} · 仅在本机内存中使用,不保存</div>
        <input id="pwin" type="password" inputmode="text" autocomplete="off" autofocus>
        <div class="btns"><button class="btn block" data-act="pwok">解锁</button><button class="btn ghost block" data-act="pwcancel">取消</button></div></div>`;
    } else if (sh.type === 'import') {
      body = `<h3>导入预览</h3><div class="hint">确认识别正确后再导入</div>` + sh.results.map(r => r.err
        ? `<div class="filecard"><b>${esc(r.name)}</b><div class="chip over" style="margin-top:6px">⚠ ${esc(r.err)}</div></div>`
        : `<div class="filecard"><b style="word-break:break-all">${esc(r.name)}</b> <span class="chip">${SRC[r.src]}</span>
            <div class="hint" style="margin:6px 0 2px">账单区间 <b class="num">${r.from} ~ ${r.to}</b>${r.prev ? `<br>此前已导入到 <b class="num">${r.prev}</b>` : '<br>这个来源还没有导入过'}</div>
            <div class="hint" style="margin:2px 0 6px">共 ${r.rows.length} 条 · <b>新增 ${r.fresh}</b> · 与已有数据重叠 ${r.rows.length - r.fresh}(自动跳过) · 自动排除 ${r.rows.filter(x => x.skip).length}</div>
            ${r.fresh === 0 ? '<div class="chip ok">😊 这份账单都已导入过</div>' : ''}
            ${r.gap ? `<div class="chip warn" style="margin-top:4px;white-space:normal">😟 ${r.gap.from} ~ ${r.gap.to} 之间可能缺一段,建议补导出这段</div>` : ''}
            ${r.rows.some(x => x._uncertain) ? '<div class="chip warn">! 部分收支方向是推断的,请导入后检查</div>' : ''}
            <table class="pv">${r.rows.slice(0, 5).map(x => `<tr><td>${x.date}</td><td>${esc(x.party || x.item)}</td><td class="num">${x.dir === 'in' ? '+' : '-'}${x.amt.toFixed(2)}</td></tr>`).join('')}</table></div>`).join('') +
        `<div class="btns" style="margin-top:12px">${sh.results.some(r => !r.err && r.fresh) ? '<button class="btn block" data-act="doimport">确认导入</button>' : ''}<button class="btn ghost block" data-act="close">关闭</button></div>`;
    } else if (sh.type === 'goal') {
      body = `<h3>添加存款目标</h3>
        <div class="field"><span>名称</span><input type="text" id="g_name" placeholder="如 旅行"></div>
        <div class="field"><span>目标金额</span><input type="number" inputmode="numeric" id="g_target" placeholder="50000"></div>
        <div class="field"><span>计划月数</span><input type="number" inputmode="numeric" id="g_months" placeholder="12"></div>
        <div class="field"><span>已经存了</span><input type="number" inputmode="numeric" id="g_saved" placeholder="0"></div>
        <div class="btns" style="margin-top:14px"><button class="btn block" data-act="savegoal">保存</button><button class="btn ghost block" data-act="close">取消</button></div>`;
    }
    return `<div class="scrim" data-act="scrim"><div class="sheet" data-stop><div class="grab"></div>${body}</div></div>`;
  }

  // ---------- 总渲染 ----------
  function render() {
    const D = derived();
    const titles = { home: '概览', txs: '流水', plan: '计划', set: '设置' };
    const showMonth = S.tab !== 'set' && S.txs.length;
    const idx = D.keys.indexOf(S.month);
    const page = S.tab === 'home' ? pageHome(D) : S.tab === 'txs' ? pageTxs() : S.tab === 'plan' ? pagePlan(D) : pageSettings();
    const active = document.activeElement, keep = active && active.dataset && active.dataset.in === 'q';
    $app.innerHTML = `
      <nav class="tabs"><div class="brand">${MASCOT}小账本</div>${[['home', '概览'], ['txs', '流水'], ['plan', '计划'], ['set', '设置']].map(([k, n]) => `<button class="${S.tab === k ? 'on' : ''}" data-act="tab" data-v="${k}">${ICON[{ home: 'home', txs: 'list', plan: 'plan', set: 'set' }[k]]}<span>${n}</span></button>`).join('')}</nav>
      <main><header class="top"><div class="hello">${MASCOT}<div><h1>${titles[S.tab]}</h1><small>${GREET[new Date().getDate() % GREET.length]}</small></div></div><div style="display:flex;gap:10px;align-items:center">
        ${showMonth ? `<div class="monthsel"><button data-act="prev" ${idx <= 0 ? 'disabled' : ''} aria-label="上个月">‹</button><span>${ymLabel(S.month)}</span><button data-act="next" ${idx < 0 || idx >= D.keys.length - 1 ? 'disabled' : ''} aria-label="下个月">›</button></div>` : ''}
        <button class="iconbtn" data-act="import" aria-label="导入账单">+</button></div></header>${page}</main>
      ${sheetHtml()}${S.toast ? `<div class="toast">${esc(S.toast)}</div>` : ''}
      <input type="file" id="file" multiple hidden accept=".xlsx,.xls,.csv,.pdf,.txt">
      <input type="file" id="restorefile" hidden accept=".json,application/json">`;
    if (keep) { const q = $app.querySelector('[data-in=q]'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }
  }

  // ---------- 导入 ----------
  let pwResolve = null;
  function askPassword(msg) {
    return new Promise(res => { pwResolve = res; S.sheet = { type: 'password', msg }; render(); setTimeout(() => { const i = document.getElementById('pwin'); if (i) i.focus(); }, 60); });
  }
  // 每个来源已导入数据的覆盖区间(不含示例数据)
  function coverage() {
    const c = {};
    for (const t of S.txs) {
      if (t.demo) continue;
      const o = c[t.src] || (c[t.src] = { from: t.date, to: t.date, n: 0 });
      if (t.date < o.from) o.from = t.date;
      if (t.date > o.to) o.to = t.date;
      o.n++;
    }
    return c;
  }
  const addDays = (d, n) => { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n); const p = v => String(v).padStart(2, '0'); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`; };
  const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

  async function handleFiles(files) {
    const results = [];
    const have = new Set(S.txs.map(t => t.id));
    const cov = coverage();
    for (const f of files) {
      try {
        const r = await Parse.parseFile(f, askPassword);
        // 逐个文件累计去重:同一批里重叠的两个文件,后一个不会重复计数
        r.fresh = 0;
        for (const x of r.rows) if (!have.has(x.id)) { have.add(x.id); r.fresh++; x._new = true; }
        const dates = r.rows.map(x => x.date).sort();
        r.from = dates[0] || ''; r.to = dates[dates.length - 1] || '';
        const c = cov[r.src];
        r.prev = c ? c.to : '';
        // 新文件的起点晚于已有数据终点 1 天以上 => 中间可能缺一段
        r.gap = c && r.from && daysBetween(c.to, r.from) > 1 ? { from: addDays(c.to, 1), to: addDays(r.from, -1) } : null;
        // 新文件终点早于已有数据起点 => 补早期数据,同样提示
        if (!r.gap && c && r.to && daysBetween(r.to, c.from) > 1) r.gap = { from: addDays(r.to, 1), to: addDays(c.from, -1) };
        results.push(r);
      } catch (e) { results.push({ name: f.name, err: e.message || String(e) }); }
    }
    S.sheet = { type: 'import', results }; render();
  }
  function doImport() {
    const have = new Set(S.txs.map(t => t.id)); let n = 0;
    S.settings.imports = S.settings.imports || [];
    for (const r of S.sheet.results) if (!r.err) {
      let added = 0;
      for (const x of r.rows) if (!have.has(x.id)) { have.add(x.id); delete x._uncertain; delete x._new; S.txs.push(x); n++; added++; }
      S.settings.imports.unshift({ at: Date.now(), src: r.src, name: r.name, from: r.from, to: r.to, total: r.rows.length, added });
    }
    S.settings.imports = S.settings.imports.slice(0, 40);
    Logic.applyCats(S.txs, S.settings.rules);
    Parse.reconcile(S.txs);
    S.sheet = null; S.month = ''; save(); toast(n ? `已导入 ${n} 条新记录` : '没有新记录,都已存在');
  }

  // ---------- 备份 ----------
  async function exportBackup() {
    const data = JSON.stringify({ app: 'ledger', v: 1, at: Date.now(), txs: S.txs.filter(t => !t.demo), settings: S.settings });
    const file = new File([data], `收支备份-${todayStr()}.json`, { type: 'application/json' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] });
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
      S.settings.lastBackup = Date.now(); save(); toast('备份已导出');
    } catch (e) { if (e.name !== 'AbortError') toast('导出失败:' + e.message); }
  }
  async function restoreBackup(file) {
    try {
      const j = JSON.parse(await file.text());
      if (j.app !== 'ledger' || !Array.isArray(j.txs)) throw new Error('不是有效的备份文件');
      const have = new Map(S.txs.map(t => [t.id, t]));
      let n = 0; for (const t of j.txs) if (!have.has(t.id)) { S.txs.push(t); n++; }
      const s = j.settings || {};
      S.settings = { ...S.settings, budgets: { ...S.settings.budgets, ...(s.budgets || {}) }, rules: { ...S.settings.rules, ...(s.rules || {}) },
        goals: (s.goals && s.goals.length) ? s.goals : S.settings.goals };
      S.month = ''; save(); toast(`已恢复,新增 ${n} 条`);
    } catch (e) { toast('恢复失败:' + e.message); }
  }

  // ---------- 事件 ----------
  const num = v => { const n = Number(v); return isFinite(n) ? n : 0; };
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    if (el.dataset.act === 'scrim' && e.target.closest('[data-stop]')) return;
    const a = el.dataset.act, v = el.dataset.v;
    const D = derived();
    switch (a) {
      case 'tab': S.tab = v; S.limit = 120; window.scrollTo(0, 0); break;
      case 'prev': S.month = D.keys[D.keys.indexOf(S.month) - 1] || S.month; break;
      case 'next': S.month = D.keys[D.keys.indexOf(S.month) + 1] || S.month; break;
      case 'type': S.type = v; S.limit = 120; break;
      case 'allm': S.allMonths = !S.allMonths; S.limit = 120; break;
      case 'more': S.limit += 200; break;
      case 'ptab': S.planTab = v; break;
      case 'import': document.getElementById('file').click(); return;
      case 'restore': document.getElementById('restorefile').click(); return;
      case 'export': exportBackup(); return;
      case 'demo': S.txs.push(...Demo.make(new Date().getFullYear())); Logic.applyCats(S.txs, S.settings.rules); S.month = ''; save(); toast('已载入示例数据'); return;
      case 'cleardemo': S.txs = S.txs.filter(t => !t.demo); S.month = ''; save(); toast('已清除示例数据'); return;
      case 'wipe': if (confirm('确定删除全部流水和设置?此操作无法撤销。')) { S.txs = []; S.settings = { budgets: {}, goals: [], rules: {}, lastBackup: 0 }; S.month = ''; save(); toast('已删除'); } return;
      case 'adopt': S.settings.budgets = {}; for (const c of CATS) S.settings.budgets[c.id] = D.sg.cats[c.id] || 0; save(); toast('已采用历史建议'); return;
      case 'edit': S.sheet = { type: 'edit', id: el.dataset.id }; break;
      case 'setcat': {
        const t = S.txs.find(x => x.id === S.sheet.id), c = el.dataset.c, rem = document.getElementById('remember');
        t.cat = c; t.catManual = true;
        if (rem && rem.checked && t.party) { S.settings.rules[t.party] = c; for (const o of S.txs) if (o.party === t.party && !o.catManual) o.cat = c; }
        S.sheet.remember = rem ? rem.checked : true; save(); break;
      }
      case 'toggleskip': { const t = S.txs.find(x => x.id === S.sheet.id); t.skip = el.checked ? '手动排除' : ''; t.manual = true; save(); break; }
      case 'close': S.sheet = null; break;
      case 'scrim': if (e.target === el) S.sheet = null; else return; break;
      case 'pwok': { const r = pwResolve; pwResolve = null; const val = document.getElementById('pwin').value; S.sheet = null; render(); if (r) r(val); return; }
      case 'pwcancel': { const r = pwResolve; pwResolve = null; S.sheet = null; render(); if (r) r(null); return; }
      case 'doimport': doImport(); return;
      case 'addgoal': S.sheet = { type: 'goal' }; break;
      case 'savegoal': {
        const g = { name: document.getElementById('g_name').value.trim() || '目标', target: num(document.getElementById('g_target').value), months: Math.max(1, Math.round(num(document.getElementById('g_months').value) || 12)), saved: num(document.getElementById('g_saved').value) };
        if (g.target <= 0) { toast('请填写目标金额'); return; }
        S.settings.goals.push(g); S.sheet = null; save(); break;
      }
      case 'delgoal': S.settings.goals.splice(Number(el.dataset.i), 1); save(); break;
    }
    render();
  });
  document.addEventListener('click', e => {
    const bm = e.target.closest('.bm'); if (bm) { S.month = bm.dataset.month; render(); }
  });
  document.addEventListener('input', e => {
    const el = e.target;
    if (el.dataset.in === 'q') { S.q = el.value; S.limit = 120; render(); }
    else if (el.dataset.in === 'budget') { S.settings.budgets[el.dataset.id] = num(el.value); save(); }
  });
  document.addEventListener('change', e => {
    if (e.target.id === 'file') { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) handleFiles(fs); }
    else if (e.target.id === 'restorefile') { const f = e.target.files[0]; e.target.value = ''; if (f) restoreBackup(f); }
    else if (e.target.dataset && e.target.dataset.in === 'budget') render();
  });

  // ---------- 启动 ----------
  (async function init() {
    try {
      const lim = p => Promise.race([p, new Promise(r => setTimeout(() => r(undefined), 2500))]);
      const [txs, st] = await Promise.all([lim(DB.get('txs')), lim(DB.get('settings'))]);
      if (Array.isArray(txs)) S.txs = txs;
      if (st) S.settings = { budgets: {}, goals: [], rules: {}, lastBackup: 0, ...st };
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    } catch (e) { /* 首次或隐私模式 */ }
    const qp = new URLSearchParams(location.search); // 预览用:?demo&tab=plan&p=save
    if (qp.has('demo') && !S.txs.length) { S.txs = Demo.make(new Date().getFullYear()); Logic.applyCats(S.txs, S.settings.rules); }
    if (qp.get('tab')) S.tab = qp.get('tab');
    if (qp.get('p')) S.planTab = qp.get('p');
    render();
    const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname); // 本机预览时不启用离线缓存,避免看到旧版本
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      if (local) navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {});
      else navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  })();
  window.__S = S; // 仅调试用
})();
