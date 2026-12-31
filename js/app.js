/* 界面与交互。所有数据只在本机 IndexedDB,不发起任何网络请求。 */
(function () {
  'use strict';
  const { CATS, IN_CATS, CAT_ICON } = Logic;
  const $app = document.getElementById('app');
  const defSettings = () => ({ budgets: {}, goals: [], rules: {}, lastBackup: 0, imports: [], fixed: [], fixedIgnore: [], skipParties: {}, accounts: [], manualIncomes: [], saveTarget: null, catVer: 0 });

  const S = {
    txs: [], settings: defSettings(),
    tab: 'home', planTab: 'budget', range: 'all', month: '', type: 'all', allMonths: false, q: '', limit: 120,
    sheet: null, toast: '',
  };

  // ---------- 小工具 ----------
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = x => (x < 0 ? '-' : '') + '¥' + Math.round(Math.abs(x)).toLocaleString('zh-CN');
  const money2 = x => '¥' + (Math.round(x * 100) / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const short = x => x >= 10000 ? (x / 10000).toFixed(1) + '万' : Math.round(x).toLocaleString('zh-CN');
  const todayStr = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
  const ymLabel = ym => `${ym.slice(0, 4)}年${Number(ym.slice(5))}月`;
  const catColor = id => (Logic.catInfo(id) || {}).color || 'var(--accent)';
  const SRC = { wx: '微信', ali: '支付宝', boc: '中国银行', manual: '手动' };
  const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
  const num = v => { const n = Number(v); return isFinite(n) ? n : 0; };

  let saveT;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => { DB.set('txs', S.txs); DB.set('settings', S.settings); }, 150);
  }
  function toast(msg) {
    S.toast = msg; render();
    setTimeout(() => { if (S.toast === msg) { S.toast = ''; render(); } }, 2400);
  }
  function closeSheet() { const b = S.sheet && S.sheet.back; S.sheet = b || null; }

  // ---------- 派生数据 ----------
  function derived() {
    const mm = Logic.byMonth(S.txs);
    const keys = Object.keys(mm).sort();
    if (!S.month || (!keys.includes(S.month) && keys.length)) S.month = keys.length ? keys[keys.length - 1] : todayStr().slice(0, 7);
    const sg = Logic.suggest(S.txs, todayStr());
    const fp = Logic.fixedPlan(S.txs, todayStr(), S.settings);
    const budgets = Logic.effectiveBudgets(sg, fp, S.settings);
    return { mm, keys, sg, fp, budgets };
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
  const ICON = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>',
    plan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    rep: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    asset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16 14.5h2"/></svg>',
    set: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2.1-1.2L14 3h-4l-.5 2.7a7 7 0 0 0-2.1 1.2l-2.3-1-2 3.4 2 1.5A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2.1 1.2L10 21h4l.5-2.7a7 7 0 0 0 2.1-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z"/></svg>',
  };
  const STATUS = {
    ok: ['ok', '😊 正常'], warn: ['warn', '😟 接近'], full: ['over', '🛑 已花完'], over: ['over', '😱 超支'], nobudget: ['', '未设预算'], none: ['', '未设'],
  };
  const pbClass = st => st === 'over' || st === 'full' ? 'over' : st === 'warn' ? 'warn' : '';

  // ---------- 手动固定收入:工资不在导入的账户里时,按月补记 ----------
  function syncManualIncomes() {
    S.txs = S.txs.filter(t => t.src !== 'manual');
    const now = todayStr().slice(0, 7);
    for (const it of S.settings.manualIncomes || []) {
      let [y, m] = it.from.split('-').map(Number);
      const end = (it.to && it.to < now) ? it.to : now;
      while (`${y}-${String(m).padStart(2, '0')}` <= end) {
        const ym = `${y}-${String(m).padStart(2, '0')}`;
        S.txs.push({ id: `manual:${it.id}:${ym}`, src: 'manual', date: ym + '-10', time: '', amt: it.amount, dir: 'in', party: it.name, item: '手动固定收入', type: '手动', method: '', note: '', skip: '', cat: it.cat || '工资', catManual: true });
        m++; if (m > 12) { m = 1; y++; }
      }
    }
  }

  // ---------- 分类助手:按金额列出待整理的商户/对象 ----------
  const UNSURE = ['其他', '转账', '转账收入', '其他收入'];
  function assistGroups() {
    const rules = S.settings.rules, sp = S.settings.skipParties || {}, m = {};
    for (const t of S.txs) {
      if (t.skip || t.catManual || !t.party || !UNSURE.includes(t.cat)) continue;
      if (rules[t.party + '|' + t.dir] || sp[t.party]) continue;
      const k = t.party + '|' + t.dir;
      const g = m[k] || (m[k] = { party: t.party, dir: t.dir, n: 0, sum: 0, cat: t.cat });
      g.n++; g.sum += t.amt;
    }
    return Object.values(m).sort((x, y) => y.sum - x.sum);
  }
  function assistBanner() {
    const g = assistGroups();
    if (g.length < 3) return '';
    return `<section class="card span2" style="display:flex;gap:12px;align-items:center"><span style="font-size:26px">🧺</span><div style="flex:1"><b>有 ${g.length} 个商户/对象待整理</b><div class="hint">涉及 ${money(sum(g, x => x.sum))} · 点一下选分类,同名的会自动归类</div></div><button class="chip" data-act="assist">去整理</button></section>`;
  }
  function setPartySkip(party, on) {
    S.settings.skipParties = S.settings.skipParties || {};
    if (on) S.settings.skipParties[party] = true; else delete S.settings.skipParties[party];
    for (const t of S.txs) {
      if (t.party !== party) continue;
      if (on && !t.skip) t.skip = '往来不计入';
      else if (!on && t.skip === '往来不计入') t.skip = '';
    }
  }
  function applySkipParties() {
    const sp = S.settings.skipParties || {};
    for (const t of S.txs) if (!t.skip && !t.manual && sp[t.party]) t.skip = '往来不计入';
  }

  // ---------- 页面:概览 ----------
  function alertCard(plan) {
    if (!plan.stop.length && !plan.near.length) return '';
    const rowHtml = (r, icon, txt) => `<div class="brow tap" data-act="cat" data-c="${r.id}"><span class="nm">${icon} ${CAT_ICON[r.id] || ''} ${r.id}</span><span class="sub num">${txt}</span></div>`;
    return `<section class="card span2 alert"><h2>本月提醒</h2>
      ${plan.stop.map(r => rowHtml(r, '🛑', r.remain < 0 ? `超 ${money(-r.remain)} · 这项别再花了` : '已花完 · 这项别再花了')).join('')}
      ${plan.near.map(r => rowHtml(r, '😟', `已用 ${Math.round(r.ratio * 100)}% · 还剩 ${money(r.remain)}`)).join('')}</section>`;
  }

  function pageHome(D) {
    if (!S.txs.length) return emptyState();
    const cur = D.mm[S.month] || { in: 0, out: 0, cats: {}, inCats: {} };
    const net = cur.in - cur.out;
    const rate = cur.in > 0 ? Math.round((net / cur.in) * 100) : null;
    const plan = Logic.spendPlan(S.txs, D.budgets, S.month, todayStr());
    const items = CATS.map(c => ({ id: c.id, color: c.color, value: cur.cats[c.id] || 0 })).filter(i => i.value > 0).sort((a, b) => b.value - a.value);
    const incItems = IN_CATS.map(id => ({ id, value: (cur.inCats || {})[id] || 0 })).filter(i => i.value > 0).sort((a, b) => b.value - a.value);
    const bud = plan.rows.filter(r => r.budget > 0).sort((a, b) => b.ratio - a.ratio).slice(0, 5);
    const months = lastMonths(D.mm, D.keys[D.keys.length - 1] || S.month, 12);
    const pct = plan.totalBudget ? Math.min(100, (plan.totalSpent / plan.totalBudget) * 100) : 0;
    const bst = plan.totalBudget === 0 ? '' : plan.totalSpent > plan.totalBudget ? 'over' : plan.totalSpent / plan.totalBudget > .8 ? 'warn' : '';
    return `
    <div class="grid two">
      <section class="card hero span2">
        <div class="label">${ymLabel(S.month)} 结余(收入 − 支出)</div>
        <div class="big num ${net < 0 ? 'neg' : ''}">${money(net)}</div>
        <div class="row">
          <div class="cell tap" data-act="gotx" data-v="in"><i><span class="dot" style="background:var(--s1)"></span>收入</i><b class="num">${money(cur.in)}</b></div>
          <div class="cell tap" data-act="gotx" data-v="out"><i><span class="dot" style="background:var(--s2)"></span>支出</i><b class="num">${money(cur.out)}</b></div>
          <div class="cell"><i>储蓄率</i><b class="num">${rate == null ? '–' : rate + '%'}</b></div>
        </div>
        <button class="linkbtn" data-act="help">这些数字是怎么算的? ›</button>
      </section>
      ${alertCard(plan)}
      ${assistBanner()}
      <section class="card">
        <h2>本月预算 <span class="chip ${bst === 'over' ? 'over' : bst === 'warn' ? 'warn' : 'ok'}">${plan.totalBudget ? (bst === 'over' ? '😱 已超支' : bst === 'warn' ? '😟 接近上限' : '😊 正常') : '未设置'}</span></h2>
        ${plan.totalBudget ? `
          <div class="brow"><span class="nm">总预算 ${money(plan.totalBudget)}</span><b class="num">${money(plan.totalSpent)}</b><div class="pb ${bst}"><i style="width:${pct}%"></i></div></div>
          ${bud.map(r => `<div class="brow tap" data-act="cat" data-c="${r.id}"><span class="nm"><span class="dot" style="background:${catColor(r.id)}"></span>${r.id}</span><span class="sub num">${money(r.spent)} / ${money(r.budget)} ›</span><div class="pb ${pbClass(r.status)}"><i style="width:${Math.min(100, (isFinite(r.ratio) ? r.ratio : 1) * 100)}%"></i></div></div>`).join('')}
          <p class="hint" style="margin:6px 0 0">点分类可查看明细、核对是否统计错或重复</p>
        ` : '<p class="hint">还没有预算。到「计划」页点“生成预算”。</p>'}
      </section>
      <section class="card">
        <h2>支出分类</h2>
        <div class="donutwrap">
          <div class="donutbox">${Charts.donut(items, cur.out)}<div class="mid"><b class="num">${money(cur.out)}</b><span>总支出</span></div></div>
          <div class="legend">${items.map(i => `<div class="li tap" data-act="cat" data-c="${i.id}"><span class="dot" style="background:${i.color}"></span><span>${i.id}</span><b class="num">${money(i.value)}</b><em class="num">${Math.round(i.value / cur.out * 100)}%</em></div>`).join('') || '<p class="hint">本月暂无支出</p>'}</div>
        </div>
      </section>
      <section class="card">
        <h2>收入构成</h2>
        <div class="legend">${incItems.map(i => `<div class="li tap" data-act="cat" data-c="${i.id}"><span>${CAT_ICON[i.id] || ''}</span><span>${i.id}</span><b class="num">${money(i.value)}</b><em class="num">${Math.round(i.value / cur.in * 100)}%</em></div>`).join('') || '<p class="hint">本月暂无收入</p>'}</div>
        ${incItems.some(i => i.id === '转账收入') ? '<p class="hint" style="margin:8px 0 0">“转账收入”(别人转来、保险提现等)计入收入,但不算稳定收入。如是自己账户互转,点进去标为“不计入”。</p>' : ''}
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
  function txRow(t) {
    return `<button class="tx ${t.skip ? 'skipped' : ''}" data-act="edit" data-id="${esc(t.id)}">
      <span class="ic">${CAT_ICON[t.cat] || '📦'}</span>
      <span style="min-width:0"><div class="t1">${esc(t.party || t.item || '(无说明)')}</div><div class="t2">${t.skip ? '不计入 · ' + esc(t.skip) : esc(t.cat)} · ${SRC[t.src] || ''} · ${t.date.slice(5)}${t.type && t.src === 'boc' ? ' · ' + esc(t.type) : (t.item && t.party ? ' · ' + esc(t.item) : '')}</div></span>
      <span class="amt num ${t.dir === 'in' && !t.skip ? 'in' : ''}">${t.dir === 'in' ? '+' : '-'}${money2(t.amt)}</span></button>`;
  }
  function pageTxs() {
    const a = filteredTxs(), shown = a.slice(0, S.limit);
    const cnt = a.filter(t => !t.skip), ins = cnt.filter(t => t.dir === 'in'), outs = cnt.filter(t => t.dir === 'out'), skp = a.filter(t => t.skip);
    const inS = sum(ins, t => t.amt), outS = sum(outs, t => t.amt);
    const scope = S.allMonths ? '全部月份' : ymLabel(S.month);
    const summary = S.type === 'skip'
      ? `<div class="cell"><i>已排除 ${skp.length} 笔(不计入收支)</i><b class="num">${money(sum(skp, t => t.amt))}</b></div>`
      : `<div class="cell ${S.type === 'in' ? 'hl' : ''}"><i>收入 ${ins.length} 笔</i><b class="num in">+${money(inS)}</b></div>
         <div class="cell ${S.type === 'out' ? 'hl' : ''}"><i>支出 ${outs.length} 笔</i><b class="num">-${money(outS)}</b></div>
         <div class="cell"><i>净额</i><b class="num">${money(inS - outS)}</b></div>`;
    let html = '', day = '';
    const groups = [];
    for (const t of shown) {
      if (t.date !== day) { day = t.date; groups.push({ day, rows: [] }); }
      groups[groups.length - 1].rows.push(t);
    }
    for (const g of groups) {
      const out = sum(g.rows.filter(t => !t.skip && t.dir === 'out'), t => t.amt);
      html += `<div class="dayhead"><span>${g.day.slice(5)}</span><span class="num">${out ? '支出 ' + money(out) : ''}</span></div><div class="card" style="padding:4px 14px"><div class="list">${g.rows.map(txRow).join('')}</div></div>`;
    }
    return `<input class="search" type="search" placeholder="搜索商户、分类、金额" value="${esc(S.q)}" data-in="q">
      <div class="chips">${[['all', '全部'], ['out', '支出'], ['in', '收入'], ['skip', '已排除']].map(([k, n]) => `<button class="${S.type === k ? 'on' : ''}" data-act="type" data-v="${k}">${n}</button>`).join('')}
      <button class="${S.allMonths ? 'on' : ''}" data-act="allm">全部月份</button></div>
      <section class="card sumcard"><div class="sumhead">${scope} · 合计</div><div class="row">${summary}</div></section>
      ${html || '<div class="card empty" style="margin-top:14px"><p class="hint">没有符合条件的流水</p></div>'}
      ${a.length > shown.length ? `<button class="btn ghost block" style="margin-top:14px" data-act="more">显示更多(还有 ${a.length - shown.length} 条)</button>` : ''}`;
  }

  // ---------- 页面:计划 ----------
  function budgetRow(c, D, curM) {
    const spent = (curM.cats || {})[c.id] || 0;
    const sugg = c.fixed && D.fp.byCat[c.id] != null ? Math.ceil(D.fp.byCat[c.id] / 10) * 10 : (D.sg.cats[c.id] || 0);
    return `<div class="field"><div class="tap" data-act="cat" data-c="${c.id}"><span style="display:flex;align-items:center;gap:8px"><span class="dot" style="background:${c.color}"></span>${CAT_ICON[c.id] || ''} ${c.id} <span class="hint">›</span></span>
      <div class="hint">本月 ${money(spent)} · 月均 ${money((D.sg.rawAvg || {})[c.id] || 0)} · 建议 ${money(sugg)}</div></div>
      <input type="number" inputmode="numeric" min="0" step="10" value="${D.budgets[c.id]}" data-in="budget" data-id="${c.id}"></div>`;
  }

  function pagePlan(D) {
    const seg = `<div class="seg">${[['budget', '预算'], ['save', '存款'], ['spend', '消费']].map(([k, n]) => `<button class="${S.planTab === k ? 'on' : ''}" data-act="ptab" data-v="${k}">${n}</button>`).join('')}</div>`;
    if (!S.txs.length) return seg + '<div class="card empty"><p class="hint">导入账单后,这里会根据历史自动给出建议</p></div>';
    const curM = D.mm[S.month] || { cats: {} };

    if (S.planTab === 'budget') {
      const total = sum(Object.values(D.budgets), x => x);
      const target = S.settings.saveTarget != null ? S.settings.saveTarget : Math.round(D.sg.stable * 0.2 / 10) * 10;
      const free = D.sg.stable - D.fp.total - target;
      return seg + `<section class="card"><h2>预算计划生成器</h2>
        <div class="field"><div>稳定月收入<div class="hint">${esc(D.sg.stableNote || '')}</div></div><b class="num">${money(D.sg.stable)}</b></div>
        <div class="field"><div>固定支出<div class="hint">房贷/保险/物业/亲子等,在「存款」页查看和修改</div></div><b class="num">− ${money(D.fp.total)}</b></div>
        <div class="field"><div>目标每月储蓄<div class="hint">默认收入的 20%</div></div><input type="number" inputmode="numeric" min="0" step="100" value="${target}" data-in="savetarget"></div>
        <div class="field"><div><b>可自由支配</b><div class="hint">会按历史占比分给餐饮、购物等灵活支出</div></div><b class="num" style="${free < 0 ? 'color:var(--bad)' : ''}">${money(free)}</b></div>
        ${free <= 0 ? '<div class="chip over" style="margin-top:8px;white-space:normal">🥺 收入扣除固定支出和储蓄目标后已无余额,请调低储蓄目标或核对固定支出</div>' : ''}
        <div class="btns" style="margin-top:12px"><button class="btn block" data-act="genbudget">按此生成预算</button></div></section>
      <section class="card" style="margin-top:14px"><h2>固定支出预算</h2>${CATS.filter(c => c.fixed).map(c => budgetRow(c, D, curM)).join('')}</section>
      <section class="card" style="margin-top:14px"><h2>灵活支出预算 <span class="num" style="color:var(--ink)">全部合计 ${money(total)}</span></h2>${CATS.filter(c => !c.fixed).map(c => budgetRow(c, D, curM)).join('')}
        <div class="btns" style="margin-top:14px"><button class="btn ghost block" data-act="adopt">全部恢复为历史建议</button></div>
        <p class="hint" style="margin-top:10px">建议值 = 历史月均(≥6 个月时去掉最高月),灵活支出再留 10% 缓冲;固定支出用识别到的固定额。基于 ${D.sg.months} 个完整月。</p></section>`;
    }

    if (S.planTab === 'save') {
      const sp = Logic.savePlan(D.sg, D.budgets, S.settings.goals, D.fp);
      const fixedRows = D.fp.rows.map(r => {
        if (r.auto) return `<div class="field" style="${r.ignored || r.overridden ? 'opacity:.5' : ''}"><div>${CAT_ICON[r.cat] || ''} ${esc(r.name)}<div class="hint">${r.cat} · 自动识别 · ${r.months} 个月出现${r.overridden ? ' · 已被手动项覆盖' : ''}</div></div>
          <div style="text-align:right"><b class="num">${money(r.monthly)}/月</b><div><button class="hint" data-act="${r.ignored ? 'unignore' : 'ignore'}" data-k="${esc(r.key)}">${r.ignored ? '恢复' : '不是固定'}</button></div></div></div>`;
        return `<div class="field"><div>${CAT_ICON[r.cat] || ''} ${esc(r.name)}<div class="hint">${r.cat} · 手动添加 · ${r.per === 'year' ? `每年 ${money(r.amount)}` : '每月'}</div></div>
          <div style="text-align:right"><b class="num">${money(r.monthly)}/月</b><div><button class="hint" data-act="delfixed" data-i="${r.idx}">删除</button></div></div></div>`;
      }).join('');
      const annual = D.fp.annual.map((a, i) => `<div class="field"><div>🛡️ ${esc(a.name)}<div class="hint">疑似年缴 · ${a.month} 一次性 ${money(a.amount)}(约 ${money(a.amount / 12)}/月)</div></div><button class="chip" data-act="adoptannual" data-i="${i}">采纳</button></div>`).join('');
      return seg + `<section class="card hero"><div class="label">按预算生活,每月可存</div>
        <div class="big num ${sp.capacity < 0 ? 'neg' : ''}">${money(sp.capacity)}</div>
        <div class="row"><div class="cell"><i>稳定月收入</i><b class="num">${money(D.sg.stable)}</b></div><div class="cell"><i>预算合计</i><b class="num">${money(sp.totalBudget)}</b></div><div class="cell"><i>历史平均结余</i><b class="num">${money(sp.history)}</b></div></div>
        <p class="hint" style="margin:10px 0 0">稳定收入只算工资+理财,不含转账收入。历史平均结余按全部收入算,仅供参考。</p></section>
        <section class="card" style="margin-top:14px"><h2>固定支出 <span class="num" style="color:var(--ink)">${money(D.fp.total)}/月</span></h2>
          ${fixedRows || '<p class="hint">至少 2 个完整月的数据后会自动识别。</p>'}${annual}
          <div class="btns" style="margin-top:12px"><button class="btn ghost block" data-act="addfixed">＋ 手动添加固定支出(如年缴保险)</button></div>
          <p class="hint" style="margin-top:10px">同一分类只要手动添加了项目,该分类就以手动为准,不再叠加自动识别,避免重复。年缴按 12 个月均摊;缴费当月会显示超出预算,属正常。</p></section>
        <section class="card" style="margin-top:14px"><h2>补记固定收入 <button class="chip" data-act="addincome">＋ 添加</button></h2>
          ${(S.settings.manualIncomes || []).map((x, i) => `<div class="field"><div>${esc(x.name)}<div class="hint">每月 ${money(x.amount)} · ${x.from} 起${x.to ? ' 至 ' + x.to : ''} · 计入收入</div></div><button class="hint" data-act="delincome" data-i="${i}">删除</button></div>`).join('') || '<p class="hint" style="margin:0">如果工资不是发到微信、支付宝、中国银行这三个来源里,账单里就看不到它,收入和储蓄率会偏低。在这里按月补记一笔固定收入,统计和预算就准了。</p>'}</section>
        <section class="card" style="margin-top:14px"><h2>应急金目标</h2><div class="field"><div>6 个月支出<div class="hint">建议先存够这一笔再做其他目标</div></div><b class="num">${money(sp.emergency)}</b></div>
          <div class="field"><div>按当前每月可存,需要</div><b class="num">${sp.capacity > 0 ? Math.ceil(sp.emergency / sp.capacity) + ' 个月' : '–'}</b></div></section>
        <section class="card" style="margin-top:14px"><h2>我的目标 <button class="chip" data-act="addgoal">＋ 添加</button></h2>
          ${sp.goals.map((g, i) => `<div class="field"><div>${esc(g.name)}<div class="hint">目标 ${money(g.target)} · 已存 ${money(g.saved || 0)} · ${g.months} 个月</div></div><div style="text-align:right"><b class="num">${money(g.monthly)}/月</b><div><button class="hint" data-act="delgoal" data-i="${i}">删除</button></div></div></div>`).join('') || '<p class="hint">还没有目标。添加后会反推每月该存多少。</p>'}
          ${sp.goals.length ? `<p class="chip ${sp.feasible ? 'ok' : 'over'}" style="margin-top:12px">${sp.feasible ? '😊 可行' : '🥺 不够'}:目标合计每月 ${money(sp.goalTotal)},可存 ${money(Math.max(0, sp.capacity))}</p>` : ''}</section>`;
    }

    const pl = Logic.spendPlan(S.txs, D.budgets, S.month, todayStr());
    return seg + `<section class="card hero"><div class="label">${ymLabel(S.month)} 还能花</div>
      <div class="big num ${pl.remain < 0 ? 'neg' : ''}">${money(pl.remain)}</div>
      <div class="row"><div class="cell"><i>已花</i><b class="num">${money(pl.totalSpent)}</b></div><div class="cell"><i>剩余天数</i><b class="num">${pl.daysLeft} 天</b></div><div class="cell"><i>每天可花</i><b class="num">${pl.daysLeft ? money(pl.perDay) : '–'}</b></div></div></section>
      ${(pl.stop.length || pl.near.length) ? alertCard(pl).replace('card span2 alert', 'card alert" style="margin-top:14px') : ''}
      <section class="card" style="margin-top:14px"><h2>分类消费计划</h2>${pl.rows.filter(r => r.budget > 0 || r.spent > 0).map(r => { const [cls, txt] = STATUS[r.status]; return `<div class="brow tap" data-act="cat" data-c="${r.id}"><span class="nm"><span class="dot" style="background:${catColor(r.id)}"></span>${r.id} <span class="chip ${cls}">${txt}</span></span><span class="sub num">${r.remain >= 0 ? '剩 ' + money(r.remain) : '超 ' + money(-r.remain)}${r.perDay > 0 && !r.fixed ? ' · 日均 ' + money(r.perDay) : ''} ›</span><div class="pb ${pbClass(r.status)}"><i style="width:${Math.min(100, (isFinite(r.ratio) ? r.ratio : 1) * 100)}%"></i></div></div>`; }).join('')}</section>`;
  }

  // ---------- 多年报表 ----------
  const START = '2027-01-01'; // 新账本起算日;2026 年及以前为起始数据
  function monthsBetween(a, b) {
    const out = []; let [y, m] = a.split('-').map(Number); const [ey, em] = b.split('-').map(Number);
    while (y < ey || (y === ey && m <= em)) { out.push(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } }
    return out;
  }
  function rangeFn() {
    const r = S.range || 'all';
    if (r === 'from2027') return t => t.date >= START;
    if (/^y\d{4}$/.test(r)) return t => t.date.startsWith(r.slice(1));
    if (r === 'last12') {
      const last = Object.keys(Logic.byMonth(S.txs)).sort().pop();
      if (!last) return () => true;
      const [y, m] = last.split('-').map(Number), d = new Date(y, m - 12, 1);
      const from = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      return t => t.date.slice(0, 7) >= from;
    }
    return () => true;
  }
  const rangeLabel = () => { const r = S.range || 'all'; return r === 'all' ? '全部时间' : r === 'last12' ? '近 12 个月' : r === 'from2027' ? '2027 年起' : r.slice(1) + ' 年'; };

  function pageReport(D) {
    if (!S.txs.length) return '<div class="card empty"><p class="hint">导入账单后,这里会显示多年的收支、储蓄和单项累计</p></div>';
    const years = [...new Set(D.keys.map(k => k.slice(0, 4)))];
    const chips = `<div class="chips" style="padding-top:0">${[['all', '全部'], ['last12', '近12个月'], ['from2027', '2027年起'], ...years.map(y => ['y' + y, y + '年'])].map(([k, n]) => `<button class="${(S.range || 'all') === k ? 'on' : ''}" data-act="range" data-v="${k}">${n}</button>`).join('')}</div>`;
    const inR = rangeFn();
    const rt = S.txs.filter(t => !t.skip && inR(t));
    const mm = Logic.byMonth(rt), keys = Object.keys(mm).sort();
    if (!keys.length) return chips + '<div class="card empty"><p class="hint">这个区间还没有数据' + ((S.range === 'from2027') ? '。2027 年 1 月 1 日起导入的账单会出现在这里。' : '') + '</p></div>';
    const months = monthsBetween(keys[0], keys[keys.length - 1]).map(k => ({ key: k, in: (mm[k] || {}).in || 0, out: (mm[k] || {}).out || 0 }));
    const inS = sum(months, m => m.in), outS = sum(months, m => m.out), net = inS - outS, n = months.length;
    const yr = {};
    for (const m of months) { const y = m.key.slice(0, 4), o = yr[y] || (yr[y] = { in: 0, out: 0 }); o.in += m.in; o.out += m.out; }
    const cs = {}, ci = {};
    for (const k of keys) { for (const c in mm[k].cats) cs[c] = (cs[c] || 0) + mm[k].cats[c]; for (const c in mm[k].inCats) ci[c] = (ci[c] || 0) + mm[k].inCats[c]; }
    const row = (id, v, total) => `<div class="brow tap" data-act="cat" data-c="${id}" data-scope="range"><span class="nm"><span class="dot" style="background:${catColor(id)}"></span>${CAT_ICON[id] || ''} ${id}</span><span class="sub num">${money(v)} · ${Math.round(v / total * 100)}% · 月均 ${money(v / n)} ›</span><div class="pb"><i style="width:${Math.min(100, v / total * 100)}%"></i></div></div>`;
    const outRows = Object.entries(cs).sort((a, b) => b[1] - a[1]).map(([id, v]) => row(id, v, outS)).join('');
    const inRows = Object.entries(ci).sort((a, b) => b[1] - a[1]).map(([id, v]) => row(id, v, inS)).join('');
    const yrs = Object.keys(yr).sort();
    return chips + `<div class="grid two">
      <section class="card hero span2"><div class="label">${rangeLabel()} · 累计结余(共 ${n} 个月)</div>
        <div class="big num ${net < 0 ? 'neg' : ''}">${money(net)}</div>
        <div class="row"><div class="cell"><i><span class="dot" style="background:var(--s1)"></span>收入</i><b class="num">${money(inS)}</b></div><div class="cell"><i><span class="dot" style="background:var(--s2)"></span>支出</i><b class="num">${money(outS)}</b></div><div class="cell"><i>储蓄率</i><b class="num">${inS > 0 ? Math.round(net / inS * 100) + '%' : '–'}</b></div></div>
        <p class="hint" style="margin:10px 0 0">月均收入 ${money(inS / n)} · 月均支出 ${money(outS / n)} · 月均结余 ${money(net / n)}${(S.range || 'all') !== 'from2027' ? '。2026 年为起始数据,2027-01-01 起是新账本。' : ''}</p></section>
      ${yrs.length > 1 ? `<section class="card span2"><h2>按年对比</h2><table class="yt"><tr><th>年份</th><th>收入</th><th>支出</th><th>结余</th><th>储蓄率</th></tr>${yrs.map(y => `<tr><td>${y}</td><td class="num">${money(yr[y].in)}</td><td class="num">${money(yr[y].out)}</td><td class="num" style="font-weight:600;${yr[y].in - yr[y].out < 0 ? 'color:var(--bad)' : ''}">${money(yr[y].in - yr[y].out)}</td><td class="num">${yr[y].in > 0 ? Math.round((yr[y].in - yr[y].out) / yr[y].in * 100) + '%' : '–'}</td></tr>`).join('')}</table></section>` : ''}
      <section class="card span2"><h2>逐月收支 <span class="key"><span><i class="dot" style="background:var(--s1)"></i>收入</span><span><i class="dot" style="background:var(--s2)"></i>支出</span></span></h2>${Charts.bars(months, '', short, window.innerWidth >= 820)}</section>
      <section class="card"><h2>支出分类累计</h2>${outRows || '<p class="hint">没有支出</p>'}<p class="hint" style="margin:8px 0 0">点分类看逐月走势和全部明细</p></section>
      <section class="card"><h2>收入分类累计</h2>${inRows || '<p class="hint">没有收入</p>'}</section></div>`;
  }

  // ---------- 资产与负债 ----------
  const ASSET_TYPES = ['银行存款', '理财基金', '股票证券', '公积金', '房产', '车辆', '其他资产'];
  const DEBT_TYPES = ['房贷', '车贷', '信用卡', '其他负债'];
  const TYPE_ICON = { 银行存款: '🏦', 理财基金: '📈', 股票证券: '📊', 公积金: '🏠', 房产: '🏡', 车辆: '🚗', 其他资产: '💎', 房贷: '🏦', 车贷: '🚗', 信用卡: '💳', 其他负债: '🧾' };
  const accounts = () => S.settings.accounts || (S.settings.accounts = []);
  const isDebt = a => DEBT_TYPES.includes(a.type);
  const snapsOf = a => [...a.snaps].sort((x, y) => x.date.localeCompare(y.date));
  const latest = a => { const s = snapsOf(a); return s.length ? s[s.length - 1] : null; };
  const valueAt = (a, upTo) => { let v = null; for (const s of snapsOf(a)) if (s.date <= upTo) v = s.amount; return v; };

  function netSeries() {
    const accs = accounts(), dates = [];
    for (const a of accs) for (const s of a.snaps) dates.push(s.date);
    if (!dates.length) return [];
    dates.sort();
    const keys = monthsBetween(dates[0].slice(0, 7), [dates[dates.length - 1].slice(0, 7), todayStr().slice(0, 7)].sort().pop());
    return keys.map(k => {
      let v = 0;
      for (const a of accs) { const x = valueAt(a, k + '-31'); if (x != null) v += isDebt(a) ? -x : x; }
      return { key: k, v };
    });
  }
  function bocLatest() {
    const rows = S.txs.filter(t => t.src === 'boc' && t.bal != null && !t.demo).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    return rows.length ? rows[rows.length - 1] : null;
  }

  function accRow(a) {
    const l = latest(a), age = l ? Math.round((Date.parse(todayStr()) - Date.parse(l.date)) / 864e5) : null;
    return `<div class="field tap" data-act="acct" data-id="${esc(a.id)}"><div>${TYPE_ICON[a.type] || ''} ${esc(a.name)}<div class="hint">${a.type} · ${l ? '更新于 ' + l.date + (age > 35 ? ' · ' + age + ' 天前,该更新了' : '') : '还没有余额'}</div></div><b class="num">${l ? money(l.amount) : '–'} ›</b></div>`;
  }
  function pageAsset() {
    const accs = accounts(), assets = accs.filter(a => !isDebt(a)), debts = accs.filter(isDebt);
    const tot = list => sum(list, a => { const l = latest(a); return l ? l.amount : 0; });
    const A = tot(assets), B = tot(debts), N = A - B;
    const series = netSeries(), bl = bocLatest();
    let cross = '';
    if (series.length >= 2) {
      const first = series[0], last = series[series.length - 1], mm = Logic.byMonth(S.txs);
      const flow = sum(Object.keys(mm).filter(k => k > first.key && k <= last.key), k => mm[k].in - mm[k].out);
      cross = `<p class="hint" style="margin:10px 0 0">${first.key} → ${last.key}:净资产变化 <b class="num">${money(last.v - first.v)}</b>,同期记账结余 <b class="num">${money(flow)}</b>,差额 ${money(last.v - first.v - flow)}(理财涨跌、房产估值、未记账收支等)</p>`;
    }
    return `<div class="grid two">
      <section class="card hero span2"><div class="label">净资产(资产 − 负债)</div><div class="big num ${N < 0 ? 'neg' : ''}">${money(N)}</div>
        <div class="row"><div class="cell"><i>总资产</i><b class="num">${money(A)}</b></div><div class="cell"><i>总负债</i><b class="num">${money(B)}</b></div><div class="cell"><i>账户数</i><b class="num">${accs.length}</b></div></div>${cross}</section>
      ${series.length >= 2 ? `<section class="card span2"><h2>净资产走势</h2>${Charts.line(series, short, window.innerWidth >= 820)}<p class="hint" style="margin:6px 0 0">每个月取该月末最近一次记录的余额。建议每月更新一次。</p></section>` : ''}
      <section class="card"><h2>资产 <button class="chip" data-act="addacct">＋ 添加账户</button></h2>${assets.map(accRow).join('') || '<p class="hint">还没有资产账户。建议先添加:银行存款、理财基金、公积金、房产。</p>'}
        ${bl ? `<div class="field"><div>账单里最新的中国银行余额<div class="hint num">${bl.date}</div></div><div style="text-align:right"><b class="num">${money(bl.bal)}</b><div><button class="hint" data-act="bocbal">记入账户</button></div></div></div>` : ''}</section>
      <section class="card"><h2>负债</h2>${debts.map(accRow).join('') || '<p class="hint">没有负债账户。房贷请添加类型“房贷”,每月/每季记录一次剩余本金。</p>'}
        <div class="btns" style="margin-top:10px"><button class="btn ghost block" data-act="addacct">＋ 添加负债(房贷/信用卡)</button></div></section>
      <section class="card span2"><h2>怎么记</h2><p class="hint" style="margin:0">• 账单只记录“流水”,不知道你总共有多少钱,所以余额需要你手动记一次:<b>建议先记 2027-01-01 的余额作为起点</b>。<br>• 之后每月底更新一次各账户余额,净资产走势就会自动画出来。<br>• 房产/车辆按你认为的估值记;房贷记<b>剩余本金</b>,不要记月供。<br>• 这些数据同样只存在本机,会包含在备份里。</p></section></div>`;
  }

  // ---------- 中国银行对账(用账单里的余额逐笔核对) ----------
  function bocCheck() {
    const all = S.txs.filter(t => t.src === 'boc' && !t.demo);
    const rows = all.map((t, i) => ({ t, i })).filter(x => x.t.bal != null)
      .sort((a, b) => (a.t.date + (a.t.time || '')).localeCompare(b.t.date + (b.t.time || '')) || a.i - b.i);
    const breaks = [];
    for (let k = 1; k < rows.length; k++) {
      const p = rows[k - 1].t, c = rows[k].t, exp = p.bal + (c.dir === 'in' ? c.amt : -c.amt), diff = c.bal - exp;
      if (Math.abs(diff) > 0.01) breaks.push({ date: c.date, diff });
    }
    return { total: all.length, withBal: rows.length, breaks };
  }
  function bocCheckCard() {
    const r = bocCheck();
    let body;
    if (!r.total) body = '<p class="hint">还没有导入中国银行账单。</p>';
    else if (!r.withBal) body = '<p class="hint" style="margin:0">已有的中国银行记录还没有余额信息。<b>把中国银行 PDF 再导入一次</b>(重复的记录会自动跳过,只会补上余额),就能逐笔对账,确认有没有漏记或多记。</p>';
    else body = `<div class="field"><div>有余额的记录</div><b class="num">${r.withBal} / ${r.total}</b></div>
      <div class="field"><div>余额不连续处</div><span class="chip ${r.breaks.length ? 'warn' : 'ok'}">${r.breaks.length ? '😟 ' + r.breaks.length + ' 处' : '😊 完全吻合'}</span></div>
      ${r.breaks.slice(0, 8).map(b => `<div class="hint num" style="padding:2px 0">${b.date} · 差 ${money2(Math.abs(b.diff))}(${b.diff > 0 ? '余额比应有的多,可能少记了一笔支出/多了一笔收入' : '余额比应有的少,可能漏记了一笔收入/多了一笔支出'})</div>`).join('')}
      ${r.breaks.length ? '<p class="hint" style="margin:8px 0 0">同一分钟内有多笔时顺序可能不准,个别不连续可忽略;如果同一天反复出现,请核对那天的明细。</p>' : ''}`;
    return `<section class="card" style="margin-top:14px"><h2>中国银行对账</h2>${body}</section>`;
  }

  // ---------- 页面:设置 ----------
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
    return coverageCard() + bocCheckCard() + `<section class="card" style="margin-top:14px"><h2>数据</h2><div class="btns">
        <button class="btn block" data-act="import">导入账单(微信/支付宝/中国银行)</button>
        <button class="btn ghost block" data-act="export">导出备份(用于换设备/防丢)</button>
        <button class="btn ghost block" data-act="restore">从备份恢复</button>
        <button class="btn ghost block" data-act="reclass">重新自动分类(保留你手动改过的)</button>
        <button class="btn ghost block" data-act="help">统计口径说明</button>
        <button class="btn ghost block" data-act="assist">分类助手(整理待分类的商户和往来对象)</button>
        <button class="btn ghost block" data-act="diag">生成诊断报告(脱敏,可发给开发者)</button></div>
        <p class="hint" style="margin-top:10px">已存 ${S.txs.length} 条流水 · 上次备份:${last}<br>iPhone 与 iPad 之间同步:导出备份 → AirDrop/文件 → 在另一台“从备份恢复”。</p></section>
      <section class="card" style="margin-top:14px"><h2>隐私</h2><p class="hint" style="margin:0">• 数据只保存在这台设备的浏览器存储里。<br>• 页面设置了安全策略,禁止任何网络请求,代码上没有上传功能。<br>• 页面首次安装后可断网使用。<br>• PDF 密码只在内存中使用,不保存。<br>• 如果清理 Safari 网站数据或删除主屏幕图标,数据会丢,请定期导出备份。</p></section>
      <section class="card" style="margin-top:14px"><h2>其他</h2><div class="btns">
        ${demoN ? `<button class="btn ghost block" data-act="cleardemo">清除示例数据(${demoN} 条)</button>` : `<button class="btn ghost block" data-act="demo">载入示例数据</button>`}
        <button class="btn danger block" data-act="wipe">删除全部数据</button></div>
        <p class="hint" style="margin-top:10px">已学习的分类规则:${Object.keys(S.settings.rules).length} 条 · 版本 1.8</p></section>`;
  }

  // ---------- 弹层 ----------
  function catSheet(D, sh) {
    const id = sh.cat, isIn = IN_CATS.includes(id), info = Logic.catInfo(id);
    const inR = rangeFn();
    const pass = t => sh.scope === 'all' ? true : sh.scope === 'range' ? inR(t) : t.date.startsWith(S.month);
    const all = S.txs.filter(t => t.cat === id && pass(t)).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    const cnt = all.filter(t => !t.skip), ex = all.filter(t => t.skip);
    const total = sum(cnt, t => t.amt);
    const scopeTxt = sh.scope === 'all' ? '全部时间' : sh.scope === 'range' ? rangeLabel() : ymLabel(S.month);
    // 逐月走势(本月视角看近 12 个月;其余看对应区间)
    const byM = {};
    for (const t of S.txs) if (t.cat === id && !t.skip) { const k = t.date.slice(0, 7); byM[k] = (byM[k] || 0) + t.amt; }
    let mkeys;
    if (sh.scope === 'month') { mkeys = lastMonths({}, S.month, 12).map(m => m.key); }
    else { const ks = cnt.map(t => t.date.slice(0, 7)).sort(); mkeys = ks.length ? monthsBetween(ks[0], ks[ks.length - 1]) : []; }
    const series = mkeys.map(k => ({ key: k, in: isIn ? (byM[k] || 0) : 0, out: isIn ? 0 : (byM[k] || 0) }));
    const yr = {}; for (const t of cnt) { const y = t.date.slice(0, 4); yr[y] = (yr[y] || 0) + t.amt; }
    const yrKeys = Object.keys(yr).sort();
    let stats;
    if (isIn) {
      stats = `<div class="cell"><i>${scopeTxt}合计</i><b class="num">${money(total)}</b></div><div class="cell"><i>笔数</i><b class="num">${cnt.length}</b></div>`;
    } else {
      const budget = D.budgets[id] || 0;
      const sugg = info && info.fixed && D.fp.byCat[id] != null ? Math.ceil(D.fp.byCat[id] / 10) * 10 : (D.sg.cats[id] || 0);
      stats = `<div class="cell"><i>${scopeTxt}合计</i><b class="num">${money(total)}</b></div><div class="cell"><i>笔数</i><b class="num">${cnt.length}</b></div>
        <div class="cell"><i>当前预算/月</i><b class="num">${money(budget)}</b></div>
        <div class="cell"><i>历史月均</i><b class="num">${money((D.sg.rawAvg || {})[id] || 0)}</b></div>
        <div class="cell"><i>建议预算/月</i><b class="num">${money(sugg)}</b></div>`;
    }
    const sc = (k, n) => `<button class="${(sh.scope || 'month') === k ? 'on' : ''}" data-act="catscope" data-v="${k}">${n}</button>`;
    return `<h3>${CAT_ICON[id] || ''} ${id}</h3>
      <div class="seg" style="margin:10px 0">${sc('month', ymLabel(S.month))}${sc('range', '报表区间')}${sc('all', '全部时间')}</div>
      <div class="row catstats">${stats}</div>
      ${yrKeys.length > 1 ? `<div class="hint" style="margin:10px 0 0">按年:${yrKeys.map(y => `${y} 年 <b class="num">${money(yr[y])}</b>`).join(' · ')}</div>` : ''}
      ${series.length > 1 ? `<div style="margin-top:10px">${Charts.bars(series, '', short, false)}</div>` : ''}
      <div class="hint" style="margin:10px 0 2px">共 ${cnt.length} 笔计入 · 点任意一笔可改分类或标记“不计入”</div>
      <div class="list">${cnt.slice(0, 300).map(t => txRow(t)).join('') || '<p class="hint">没有计入的记录</p>'}</div>
      ${cnt.length > 300 ? `<p class="hint">仅显示最近 300 笔,共 ${cnt.length} 笔</p>` : ''}
      ${ex.length ? `<div class="hint" style="margin:14px 0 2px;font-weight:600">已排除/疑似重复(${ex.length} 笔,不计入合计)</div><div class="list">${ex.slice(0, 100).map(t => txRow(t)).join('')}</div>` : ''}
      <button class="btn block" style="margin-top:14px" data-act="close">关闭</button>`;
  }

  function sheetHtml(D) {
    const sh = S.sheet; if (!sh) return '';
    let body = '';
    if (sh.type === 'edit') {
      const t = S.txs.find(x => x.id === sh.id); if (!t) return '';
      const cats = t.dir === 'in' ? IN_CATS : CATS.map(c => c.id);
      body = `<h3>${esc(t.party || t.item || '(无说明)')}</h3><div class="sub">${t.date} ${t.time || ''} · ${SRC[t.src]} · <b class="num">${t.dir === 'in' ? '+' : '-'}${money2(t.amt)}</b></div>
        ${t.type ? `<div class="hint">类型:${esc(t.type)}</div>` : ''}${t.item && t.item !== t.party ? `<div class="hint" style="word-break:break-all">${esc(t.item.slice(0, 120))}</div>` : ''}
        <div class="seg" style="margin:12px 0 0"><button class="${t.dir === 'out' ? 'on' : ''}" data-act="setdir" data-v="out">支出</button><button class="${t.dir === 'in' ? 'on' : ''}" data-act="setdir" data-v="in">收入</button></div>
        <div class="catgrid">${cats.map(c => `<button class="${t.cat === c ? 'on' : ''}" data-act="setcat" data-c="${c}">${CAT_ICON[c] || ''} ${c}</button>`).join('')}</div>
        ${t.party ? `<label class="toggle"><span>以后同商户都归为所选分类</span><input type="checkbox" id="remember" ${sh.remember === false ? '' : 'checked'}></label>` : ''}
        ${t.party ? `<label class="toggle"><span>此对方的所有往来都不计入(家人/自己账户)</span><input type="checkbox" data-act="togglepartyskip" ${(S.settings.skipParties || {})[t.party] ? 'checked' : ''}></label>` : ''}
        <label class="toggle"><span>不计入收支(内部转账、重复等)</span><input type="checkbox" id="skipbox" ${t.skip ? 'checked' : ''} data-act="toggleskip"></label>
        ${t.skip ? `<div class="hint">原因:${esc(t.skip)}</div>` : ''}
        <button class="btn block" style="margin-top:12px" data-act="close">完成</button>`;
    } else if (sh.type === 'cat') {
      body = catSheet(D, sh);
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
            ${r.fresh === 0 && !r.backfill ? '<div class="chip ok">😊 这份账单都已导入过</div>' : ''}
            ${r.backfill ? `<div class="chip" style="white-space:normal">可为 ${r.backfill} 条已有记录补充余额(用于对账)</div>` : ''}
            ${r.gap ? `<div class="chip warn" style="margin-top:4px;white-space:normal">😟 ${r.gap.from} ~ ${r.gap.to} 之间可能缺一段,建议补导出这段</div>` : ''}
            ${r.rows.some(x => x._uncertain) ? '<div class="chip warn">! 部分收支方向是推断的,请导入后检查</div>' : ''}
            <table class="pv">${r.rows.slice(0, 5).map(x => `<tr><td>${x.date}</td><td>${esc(x.party || x.item)}</td><td class="num">${x.dir === 'in' ? '+' : '-'}${x.amt.toFixed(2)}</td></tr>`).join('')}</table></div>`).join('') +
        `<div class="btns" style="margin-top:12px">${sh.results.some(r => !r.err && (r.fresh || r.backfill)) ? '<button class="btn block" data-act="doimport">确认导入</button>' : ''}<button class="btn ghost block" data-act="close">关闭</button></div>`;
    } else if (sh.type === 'goal') {
      body = `<h3>添加存款目标</h3>
        <div class="field"><span>名称</span><input type="text" id="g_name" placeholder="如 旅行"></div>
        <div class="field"><span>目标金额</span><input type="number" inputmode="numeric" id="g_target" placeholder="50000"></div>
        <div class="field"><span>计划月数</span><input type="number" inputmode="numeric" id="g_months" placeholder="12"></div>
        <div class="field"><span>已经存了</span><input type="number" inputmode="numeric" id="g_saved" placeholder="0"></div>
        <div class="btns" style="margin-top:14px"><button class="btn block" data-act="savegoal">保存</button><button class="btn ghost block" data-act="close">取消</button></div>`;
    } else if (sh.type === 'fixed') {
      body = `<h3>添加固定支出</h3><div class="hint">例如:儿子保险 18000 每年;物业费 600 每季度可折算成每年 2400</div>
        <div class="field"><span>名称</span><input type="text" id="f_name" placeholder="如 儿子保险"></div>
        <div class="field"><span>金额</span><input type="number" inputmode="numeric" id="f_amt" placeholder="18000"></div>
        <div class="field"><span>周期</span><select id="f_per"><option value="year">每年一次</option><option value="month">每月</option></select></div>
        <div class="field"><span>分类</span><select id="f_cat">${CATS.map(c => `<option value="${c.id}" ${c.id === (sh.cat || '保险') ? 'selected' : ''}>${c.id}</option>`).join('')}</select></div>
        <div class="btns" style="margin-top:14px"><button class="btn block" data-act="savefixed">保存</button><button class="btn ghost block" data-act="close">取消</button></div>`;
    } else if (sh.type === 'assist') {
      const g = sh.groups;
      body = `<h3>分类助手</h3><div class="hint">按金额从大到小。点一个,选分类或标成“往来不计入”,同名对象的所有记录会一起处理。</div>
        <div class="list" style="margin-top:8px">${g.slice(0, 40).map((x, i) => `<button class="tx" data-act="assistpick" data-i="${i}"><span class="ic">${CAT_ICON[x.cat] || '📦'}</span><span style="min-width:0"><div class="t1">${esc(x.party)}</div><div class="t2">${x.dir === 'in' ? '收入' : '支出'} · ${x.n} 笔 · 现为 ${x.cat}</div></span><span class="amt num">${money(x.sum)}</span></button>`).join('') || '<p class="hint">都整理完啦 😊</p>'}</div>
        ${g.length > 40 ? `<p class="hint">还有 ${g.length - 40} 个,整理完前面的再来看</p>` : ''}
        <button class="btn block" style="margin-top:12px" data-act="close">完成</button>`;
    } else if (sh.type === 'assistgroup') {
      const x = sh.group, list = S.txs.filter(t => t.party === x.party && t.dir === x.dir && !t.skip).sort((p, q) => q.date.localeCompare(p.date));
      const cats = x.dir === 'in' ? IN_CATS : CATS.map(c => c.id);
      body = `<h3>${esc(x.party)}</h3><div class="sub">${x.dir === 'in' ? '收入' : '支出'} · ${x.n} 笔 · 合计 ${money(x.sum)}</div>
        <div class="hint" style="margin-top:6px">最近:${list.slice(0, 3).map(t => t.date.slice(5) + ' ' + money2(t.amt)).join(' · ')}</div>
        <div class="catgrid">${cats.map(c => `<button class="${x.cat === c ? 'on' : ''}" data-act="assistcat" data-c="${c}">${CAT_ICON[c] || ''} ${c}</button>`).join('')}</div>
        <button class="btn danger block" data-act="assistskip">往来/自己账户:这个对象的记录都不计入收支</button>
        <button class="btn ghost block" style="margin-top:10px" data-act="assistback">返回列表</button>`;
    } else if (sh.type === 'acctnew') {
      body = `<h3>添加账户</h3><div class="hint">资产和负债都在这里添加。建议先记 2027-01-01 的余额作为起点,之后每月更新。</div>
        <div class="field"><span>名称</span><input type="text" id="a_name" placeholder="如 招行活期 / 自住房"></div>
        <div class="field"><span>类型</span><select id="a_type"><optgroup label="资产">${ASSET_TYPES.map(t => `<option>${t}</option>`).join('')}</optgroup><optgroup label="负债">${DEBT_TYPES.map(t => `<option>${t}</option>`).join('')}</optgroup></select></div>
        <div class="field"><span>当前余额</span><input type="number" inputmode="decimal" id="a_amt" placeholder="房贷填剩余本金"></div>
        <div class="field"><span>余额日期</span><input type="date" id="a_date" value="${todayStr()}"></div>
        <div class="btns" style="margin-top:14px"><button class="btn block" data-act="saveacctnew">保存</button><button class="btn ghost block" data-act="close">取消</button></div>`;
    } else if (sh.type === 'acct') {
      const a = accounts().find(x => x.id === sh.id); if (!a) return '';
      const sn = snapsOf(a).reverse();
      body = `<h3>${TYPE_ICON[a.type] || ''} ${esc(a.name)}</h3><div class="sub">${a.type} · ${isDebt(a) ? '负债' : '资产'}</div>
        <div class="field"><span>新的余额</span><input type="number" inputmode="decimal" id="s_amt" placeholder="${isDebt(a) ? '剩余本金' : '当前余额'}"></div>
        <div class="field"><span>日期</span><input type="date" id="s_date" value="${todayStr()}"></div>
        <div class="btns" style="margin-top:10px"><button class="btn block" data-act="savesnap">记录余额</button></div>
        <div class="hint" style="margin:14px 0 2px;font-weight:600">历史记录</div>
        ${sn.map((s, i) => `<div class="field"><span class="num">${s.date}</span><div style="text-align:right"><b class="num">${money(s.amount)}</b> <button class="hint" data-act="delsnap" data-d="${s.date}">删除</button></div></div>`).join('') || '<p class="hint">还没有记录</p>'}
        <div class="btns" style="margin-top:12px"><button class="btn danger block" data-act="delacct">删除这个账户</button><button class="btn ghost block" data-act="close">关闭</button></div>`;
    } else if (sh.type === 'income') {
      body = `<h3>补记固定收入</h3><div class="hint">每个月自动记一笔,从起始月份到当前月。金额填税后到手的。</div>
        <div class="field"><span>名称</span><input type="text" id="i_name" value="工资"></div>
        <div class="field"><span>每月金额</span><input type="number" inputmode="decimal" id="i_amt" placeholder="如 15000"></div>
        <div class="field"><span>从哪个月起</span><input type="month" id="i_from" value="${(Object.keys(Logic.byMonth(S.txs)).sort()[0]) || todayStr().slice(0, 7)}"></div>
        <div class="field"><span>到哪个月止(可空)</span><input type="month" id="i_to"></div>
        <div class="btns" style="margin-top:14px"><button class="btn block" data-act="saveincome">保存</button><button class="btn ghost block" data-act="close">取消</button></div>`;
    } else if (sh.type === 'diag') {
      body = `<h3>脱敏诊断报告</h3><div class="hint">已去除姓名、商户名、卡号、备注和具体金额,只有笔数、占比、金额档位。请先通读一遍,确认没有不想发的内容,再复制。</div>
        <textarea class="diagtext" readonly>${esc(sh.text)}</textarea>
        <div class="btns"><button class="btn block" data-act="copydiag">复制报告</button><button class="btn ghost block" data-act="sharediag">分享…</button><button class="btn ghost block" data-act="close">关闭</button></div>`;
    } else if (sh.type === 'help') {
      body = `<h3>统计口径</h3><div class="help">
        <p><b>收入 / 支出 / 结余</b><br>统计所有“计入”的流水。结余 = 收入 − 支出;储蓄率 = 结余 ÷ 收入。</p>
        <p><b>哪些不计入</b><br>零钱提现/充值、信用卡还款、余额宝互转、已退款/关闭的订单,以及中国银行里与微信/支付宝重复的那一笔(同金额、日期相差 2 天内)。在「流水 → 已排除」或分类明细里能看到它们,点开可手动改。</p>
        <p><b>转账</b><br>转给个人的钱归“转账”,别人转来的归“转账收入”。它们<b>会计入收支</b>,但“转账收入”不算稳定收入。如果是自己账户之间互转或家庭内部往来,请点开标成“不计入收支”。</p>
        <p><b>稳定收入</b><br>只算工资 + 理财的月均,用于预算和存款计划。</p>
        <p><b>固定支出</b><br>在房贷、保险、物业水电燃气话费停车、亲子等类目里,连续多个月出现、金额稳定的商户会被自动识别;年缴项目可手动添加,按 12 个月均摊。</p>
        <p><b>预算建议</b><br>历史月均(≥6 个月时去掉最高月);灵活支出留 10% 缓冲;固定支出用固定额。“生成预算”是用 稳定收入 − 固定支出 − 目标储蓄,按历史占比分给灵活支出。</p>
        <p><b>每月可存</b><br>稳定收入 − 全部预算合计。</p>
        <p><b>“不能再花了”</b><br>灵活支出里已超预算或用到 95% 以上的分类。固定支出不参与提示。</p></div>
        <button class="btn block" style="margin-top:12px" data-act="close">知道了</button>`;
    }
    return `<div class="scrim" data-act="scrim"><div class="sheet" data-stop><div class="grab"></div>${body}</div></div>`;
  }

  // ---------- 总渲染 ----------
  function render() {
    const D = derived();
    const titles = { home: '概览', txs: '流水', rep: '报表', asset: '资产', plan: '计划', set: '设置' };
    const showMonth = ['home', 'txs', 'plan'].includes(S.tab) && S.txs.length;
    const idx = D.keys.indexOf(S.month);
    const page = S.tab === 'home' ? pageHome(D) : S.tab === 'txs' ? pageTxs() : S.tab === 'rep' ? pageReport(D) : S.tab === 'asset' ? pageAsset() : S.tab === 'plan' ? pagePlan(D) : pageSettings();
    const active = document.activeElement, keep = active && active.dataset && active.dataset.in === 'q';
    const oldSheet = document.querySelector('.sheet'), keepScroll = oldSheet ? oldSheet.scrollTop : 0;
    $app.innerHTML = `
      <nav class="tabs"><div class="brand">${MASCOT}小账本</div>${[['home', '概览'], ['txs', '流水'], ['rep', '报表'], ['asset', '资产'], ['plan', '计划'], ['set', '设置']].map(([k, n]) => `<button class="${S.tab === k ? 'on' : ''}" data-act="tab" data-v="${k}">${ICON[{ home: 'home', txs: 'list', rep: 'rep', asset: 'asset', plan: 'plan', set: 'set' }[k]]}<span>${n}</span></button>`).join('')}</nav>
      <main><header class="top"><div class="hello">${MASCOT}<div><h1>${titles[S.tab]}</h1><small>${GREET[new Date().getDate() % GREET.length]}</small></div></div><div style="display:flex;gap:10px;align-items:center">
        ${showMonth ? `<div class="monthsel"><button data-act="prev" ${idx <= 0 ? 'disabled' : ''} aria-label="上个月">‹</button><span>${ymLabel(S.month)}</span><button data-act="next" ${idx < 0 || idx >= D.keys.length - 1 ? 'disabled' : ''} aria-label="下个月">›</button></div>` : ''}
        <button class="iconbtn" data-act="import" aria-label="导入账单">+</button></div></header>${page}</main>
      ${sheetHtml(D)}${S.toast ? `<div class="toast">${esc(S.toast)}</div>` : ''}
      <input type="file" id="file" multiple hidden accept=".xlsx,.xls,.csv,.pdf,.txt">
      <input type="file" id="restorefile" hidden accept=".json,application/json">`;
    if (keep) { const q = $app.querySelector('[data-in=q]'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }
    const sheetEl = document.querySelector('.sheet'); if (sheetEl && keepScroll) sheetEl.scrollTop = keepScroll;
  }

  // ---------- 导入 ----------
  let pwResolve = null;
  function askPassword(msg) {
    return new Promise(res => { pwResolve = res; S.sheet = { type: 'password', msg }; render(); setTimeout(() => { const i = document.getElementById('pwin'); if (i) i.focus(); }, 60); });
  }
  async function handleFiles(files) {
    const results = [];
    const have = new Set(S.txs.map(t => t.id));
    const cov = coverage(), byId = new Map(S.txs.map(t => [t.id, t]));
    for (const f of files) {
      try {
        const r = await Parse.parseFile(f, askPassword);
        r.fresh = 0;
        for (const x of r.rows) if (!have.has(x.id)) { have.add(x.id); r.fresh++; }
        r.backfill = r.rows.filter(x => byId.has(x.id) && x.bal != null && byId.get(x.id).bal == null).length;
        const dates = r.rows.map(x => x.date).sort();
        r.from = dates[0] || ''; r.to = dates[dates.length - 1] || '';
        const c = cov[r.src];
        r.prev = c ? c.to : '';
        r.gap = c && r.from && daysBetween(c.to, r.from) > 1 ? { from: addDays(c.to, 1), to: addDays(r.from, -1) } : null;
        if (!r.gap && c && r.to && daysBetween(r.to, c.from) > 1) r.gap = { from: addDays(r.to, 1), to: addDays(c.from, -1) };
        results.push(r);
      } catch (e) { results.push({ name: f.name, err: e.message || String(e) }); }
    }
    S.sheet = { type: 'import', results }; render();
  }
  function doImport() {
    const have = new Set(S.txs.map(t => t.id)), byId = new Map(S.txs.map(t => [t.id, t])); let n = 0, bf = 0;
    S.settings.imports = S.settings.imports || [];
    for (const r of S.sheet.results) if (!r.err) {
      let added = 0;
      for (const x of r.rows) {
        if (!have.has(x.id)) { have.add(x.id); delete x._uncertain; S.txs.push(x); n++; added++; }
        else { const ex = byId.get(x.id); if (ex && ex.bal == null && x.bal != null) { ex.bal = x.bal; bf++; } }
      }
      S.settings.imports.unshift({ at: Date.now(), src: r.src, name: r.name, from: r.from, to: r.to, total: r.rows.length, added });
    }
    S.settings.imports = S.settings.imports.slice(0, 40);
    Logic.applyCats(S.txs, S.settings.rules);
    Parse.reconcile(S.txs);
    applySkipParties();
    S.sheet = null; S.month = ''; save(); toast(n ? `已导入 ${n} 条新记录` + (bf ? `,补充余额 ${bf} 条` : '') : (bf ? `已补充余额 ${bf} 条` : '没有新记录,都已存在'));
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
        goals: (s.goals && s.goals.length) ? s.goals : S.settings.goals, fixed: (s.fixed && s.fixed.length) ? s.fixed : S.settings.fixed,
        fixedIgnore: s.fixedIgnore || S.settings.fixedIgnore, imports: s.imports || S.settings.imports,
        accounts: (s.accounts && s.accounts.length) ? s.accounts : S.settings.accounts, manualIncomes: (s.manualIncomes && s.manualIncomes.length) ? s.manualIncomes : S.settings.manualIncomes, skipParties: { ...S.settings.skipParties, ...(s.skipParties || {}) } };
      S.month = ''; save(); toast(`已恢复,新增 ${n} 条`);
    } catch (e) { toast('恢复失败:' + e.message); }
  }

  // ---------- 事件 ----------
  document.addEventListener('click', e => {
    const bm = e.target.closest('.bm'); if (bm) { S.month = bm.dataset.month; render(); return; }
    const el = e.target.closest('[data-act]'); if (!el) return;
    if (el.dataset.act === 'scrim' && e.target.closest('[data-stop]')) return;
    const a = el.dataset.act, v = el.dataset.v;
    const D = derived();
    switch (a) {
      case 'tab': S.tab = v; S.limit = 120; window.scrollTo(0, 0); break;
      case 'gotx': S.tab = 'txs'; S.type = v; S.allMonths = false; S.q = ''; window.scrollTo(0, 0); break;
      case 'prev': S.month = D.keys[D.keys.indexOf(S.month) - 1] || S.month; break;
      case 'next': S.month = D.keys[D.keys.indexOf(S.month) + 1] || S.month; break;
      case 'type': S.type = v; S.limit = 120; break;
      case 'allm': S.allMonths = !S.allMonths; S.limit = 120; break;
      case 'more': S.limit += 200; break;
      case 'ptab': S.planTab = v; break;
      case 'help': S.sheet = { type: 'help' }; break;
      case 'assist': S.sheet = { type: 'assist', groups: assistGroups() }; break;
      case 'assistpick': S.sheet = { type: 'assistgroup', group: S.sheet.groups[Number(el.dataset.i)] }; break;
      case 'assistback': S.sheet = { type: 'assist', groups: assistGroups() }; break;
      case 'assistcat': {
        const x = S.sheet.group, c = el.dataset.c; let n = 0;
        S.settings.rules[x.party + '|' + x.dir] = c;
        for (const t of S.txs) if (t.party === x.party && t.dir === x.dir && !t.catManual) { t.cat = c; n++; }
        save(); S.sheet = { type: 'assist', groups: assistGroups() }; toast('已归为' + c + ',共 ' + n + ' 笔'); return;
      }
      case 'assistskip': {
        const x = S.sheet.group; setPartySkip(x.party, true); save();
        S.sheet = { type: 'assist', groups: assistGroups() }; toast('已设为往来,不计入收支'); return;
      }
      case 'togglepartyskip': { const t = S.txs.find(x => x.id === S.sheet.id); if (t && t.party) { setPartySkip(t.party, el.checked); save(); } break; }
      case 'range': S.range = v; break;
      case 'addacct': S.sheet = { type: 'acctnew' }; break;
      case 'saveacctnew': {
        const name = document.getElementById('a_name').value.trim(), type = document.getElementById('a_type').value;
        const amt = Number(document.getElementById('a_amt').value), date = document.getElementById('a_date').value || todayStr();
        if (!name) { toast('请填写名称'); return; }
        if (!isFinite(amt) || document.getElementById('a_amt').value === '') { toast('请填写余额'); return; }
        accounts().push({ id: 'a' + Date.now().toString(36), name, type, snaps: [{ date, amount: amt }] });
        S.sheet = null; save(); toast('已添加'); return;
      }
      case 'acct': S.sheet = { type: 'acct', id: el.dataset.id }; break;
      case 'savesnap': {
        const a = accounts().find(x => x.id === S.sheet.id), raw = document.getElementById('s_amt').value, date = document.getElementById('s_date').value || todayStr();
        if (!a || raw === '' || !isFinite(Number(raw))) { toast('请填写余额'); return; }
        a.snaps = a.snaps.filter(s => s.date !== date); a.snaps.push({ date, amount: Number(raw) });
        save(); toast('已记录'); break;
      }
      case 'delsnap': { const a = accounts().find(x => x.id === S.sheet.id); if (a) { a.snaps = a.snaps.filter(s => s.date !== el.dataset.d); save(); } break; }
      case 'delacct': if (confirm('删除这个账户及其全部余额记录?')) { S.settings.accounts = accounts().filter(x => x.id !== S.sheet.id); S.sheet = null; save(); } break;
      case 'bocbal': {
        const b = bocLatest(); if (!b) return;
        let a = accounts().find(x => x.name === '中国银行(账单余额)');
        if (!a) { a = { id: 'a' + Date.now().toString(36), name: '中国银行(账单余额)', type: '银行存款', snaps: [] }; accounts().push(a); }
        a.snaps = a.snaps.filter(s => s.date !== b.date); a.snaps.push({ date: b.date, amount: b.bal });
        save(); toast('已记入账户'); break;
      }
      case 'addincome': S.sheet = { type: 'income' }; break;
      case 'saveincome': {
        const it = { id: 'i' + Date.now().toString(36), name: document.getElementById('i_name').value.trim() || '工资', amount: num(document.getElementById('i_amt').value), from: document.getElementById('i_from').value, to: document.getElementById('i_to').value };
        if (it.amount <= 0 || !it.from) { toast('请填写金额和起始月份'); return; }
        S.settings.manualIncomes = S.settings.manualIncomes || []; S.settings.manualIncomes.push(it);
        syncManualIncomes(); S.sheet = null; S.month = ''; save(); toast('已补记固定收入'); return;
      }
      case 'delincome': S.settings.manualIncomes.splice(Number(el.dataset.i), 1); syncManualIncomes(); save(); break;
      case 'diag': S.sheet = { type: 'diag', text: Diag.report(S.txs, S.settings, todayStr()) }; break;
      case 'copydiag': {
        const txt = S.sheet.text;
        const ta = document.querySelector('.diagtext');
        const done = () => toast('已复制,可以粘贴发送了');
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, () => { ta.select(); document.execCommand('copy'); done(); });
        else { ta.select(); document.execCommand('copy'); done(); }
        return;
      }
      case 'sharediag': { if (navigator.share) navigator.share({ text: S.sheet.text }).catch(() => {}); else toast('请用“复制报告”'); return; }
      case 'import': document.getElementById('file').click(); return;
      case 'restore': document.getElementById('restorefile').click(); return;
      case 'export': exportBackup(); return;
      case 'reclass': Logic.applyCats(S.txs, S.settings.rules); Parse.reconcile(S.txs); save(); toast('已重新分类'); return;
      case 'demo': S.txs.push(...Demo.make(new Date().getFullYear())); Logic.applyCats(S.txs, S.settings.rules); S.month = ''; save(); toast('已载入示例数据'); return;
      case 'cleardemo': S.txs = S.txs.filter(t => !t.demo); S.month = ''; save(); toast('已清除示例数据'); return;
      case 'wipe': if (confirm('确定删除全部流水和设置?此操作无法撤销。')) { S.txs = []; S.settings = defSettings(); S.month = ''; save(); toast('已删除'); } return;
      case 'adopt': S.settings.budgets = {}; save(); toast('已恢复为历史建议'); return;
      case 'genbudget': {
        const target = S.settings.saveTarget != null ? S.settings.saveTarget : Math.round(D.sg.stable * 0.2 / 10) * 10;
        const r = Logic.planBudget(D.sg, D.fp, target);
        if (!r.ok) { toast('扣除固定支出和储蓄目标后没有余额了'); return; }
        S.settings.budgets = r.budgets; save(); toast('已生成预算计划'); return;
      }
      case 'cat': S.sheet = { type: 'cat', cat: el.dataset.c, scope: el.dataset.scope || 'month' }; break;
      case 'catscope': S.sheet.scope = v; break;
      case 'edit': S.sheet = { type: 'edit', id: el.dataset.id, back: S.sheet && S.sheet.type === 'cat' ? S.sheet : null }; break;
      case 'setcat': {
        const t = S.txs.find(x => x.id === S.sheet.id), c = el.dataset.c, rem = document.getElementById('remember');
        t.cat = c; t.catManual = true;
        if (rem && rem.checked && t.party) { S.settings.rules[t.party + '|' + t.dir] = c; for (const o of S.txs) if (o.party === t.party && o.dir === t.dir && !o.catManual) o.cat = c; }
        S.sheet.remember = rem ? rem.checked : true; save(); break;
      }
      case 'setdir': { const t = S.txs.find(x => x.id === S.sheet.id); if (t.dir !== v) { t.dir = v; t.catManual = false; t.cat = Logic.guessCat(t, S.settings.rules); t.manual = true; save(); } break; }
      case 'toggleskip': { const t = S.txs.find(x => x.id === S.sheet.id); t.skip = el.checked ? '手动排除' : ''; t.manual = true; save(); break; }
      case 'close': closeSheet(); break;
      case 'scrim': if (e.target === el) closeSheet(); else return; break;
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
      case 'addfixed': S.sheet = { type: 'fixed' }; break;
      case 'savefixed': {
        const f = { name: document.getElementById('f_name').value.trim() || '固定支出', amount: num(document.getElementById('f_amt').value), per: document.getElementById('f_per').value, cat: document.getElementById('f_cat').value };
        if (f.amount <= 0) { toast('请填写金额'); return; }
        S.settings.fixed.push(f); S.sheet = null; save(); break;
      }
      case 'delfixed': S.settings.fixed.splice(Number(el.dataset.i), 1); save(); break;
      case 'ignore': S.settings.fixedIgnore.push(el.dataset.k); save(); break;
      case 'unignore': S.settings.fixedIgnore = S.settings.fixedIgnore.filter(k => k !== el.dataset.k); save(); break;
      case 'adoptannual': { const x = D.fp.annual[Number(el.dataset.i)]; if (x) { S.settings.fixed.push({ name: x.name, amount: x.amount, per: 'year', cat: x.cat }); save(); toast('已加入固定支出'); } break; }
    }
    render();
  });
  document.addEventListener('input', e => {
    const el = e.target;
    if (el.dataset.in === 'q') { S.q = el.value; S.limit = 120; render(); }
    else if (el.dataset.in === 'budget') { S.settings.budgets[el.dataset.id] = num(el.value); save(); }
    else if (el.dataset.in === 'savetarget') { S.settings.saveTarget = num(el.value); save(); }
  });
  document.addEventListener('change', e => {
    if (e.target.id === 'file') { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) handleFiles(fs); }
    else if (e.target.id === 'restorefile') { const f = e.target.files[0]; e.target.value = ''; if (f) restoreBackup(f); }
    else if (e.target.dataset && (e.target.dataset.in === 'budget' || e.target.dataset.in === 'savetarget')) render();
  });

  // ---------- 启动 ----------
  function migrate() {
    if ((S.settings.catVer || 0) >= 3) return;
    for (const t of S.txs) if (t.src === 'boc' && !t.demo) { // 旧版 BOC 对方名称混有时间/分隔线,按新规则重新拆分
      const c = Parse.cleanBoc(t.item || t.party || '');
      t.party = (c.party || c.type || t.party || '').slice(0, 30); t.type = c.type || t.type || '';
      if (c.time && !t.time) t.time = c.time.slice(0, 5);
    }
    Logic.applyCats(S.txs, S.settings.rules);
    Parse.reconcile(S.txs);
    applySkipParties();
    S.settings.catVer = 3; save();
  }

  (async function init() {
    try {
      const lim = p => Promise.race([p, new Promise(r => setTimeout(() => r(undefined), 2500))]);
      const [txs, st] = await Promise.all([lim(DB.get('txs')), lim(DB.get('settings'))]);
      if (Array.isArray(txs)) S.txs = txs;
      if (st) S.settings = { ...defSettings(), ...st };
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    } catch (e) { /* 首次或隐私模式 */ }
    try { migrate(); } catch (e) { /* 迁移失败不影响使用 */ }
    try { if ((S.settings.manualIncomes || []).length) syncManualIncomes(); } catch (e) { /* 忽略 */ }
    const qp = new URLSearchParams(location.search); // 预览用:?demo&tab=plan&p=save
    if (qp.has('demo') && !S.txs.length) {
      S.txs = Demo.make(new Date().getFullYear()); Logic.applyCats(S.txs, S.settings.rules);
      if (!S.settings.accounts.length) S.settings.accounts = [ // 仅预览用的演示账户
        { id: 'd1', name: '活期存款', type: '银行存款', snaps: [{ date: '2026-06-30', amount: 80000 }, { date: '2026-09-30', amount: 96000 }, { date: '2026-12-31', amount: 118000 }] },
        { id: 'd2', name: '基金理财', type: '理财基金', snaps: [{ date: '2026-06-30', amount: 150000 }, { date: '2026-12-31', amount: 171000 }] },
        { id: 'd3', name: '自住房', type: '房产', snaps: [{ date: '2026-06-30', amount: 3200000 }] },
        { id: 'd4', name: '房贷', type: '房贷', snaps: [{ date: '2026-06-30', amount: 1500000 }, { date: '2026-12-31', amount: 1488000 }] }];
    }
    if (qp.get('tab')) S.tab = qp.get('tab');
    if (qp.get('p')) S.planTab = qp.get('p');
    if (qp.get('cat')) S.sheet = { type: 'cat', cat: qp.get('cat'), scope: 'month' };
    if (qp.has('help')) S.sheet = { type: 'help' };
    render();
    const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname); // 本机预览时不启用离线缓存,避免看到旧版本
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      if (local) navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {});
      else {
        const had = !!navigator.serviceWorker.controller; let reloaded = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloaded) { reloaded = true; location.reload(); } }); // 新版本接管后自动刷新一次
        navigator.serviceWorker.register('sw.js').catch(() => {});
      }
    }
  })();
  window.__S = S; // 仅调试用
})();
