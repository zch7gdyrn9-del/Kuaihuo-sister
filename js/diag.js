/* 脱敏诊断报告:在本机统计,只输出笔数/占比/金额档位/文字形状。
 * 不输出:姓名、商户名、卡号、备注、具体金额、具体日期(只到月份)。 */
(function (G) {
  'use strict';

  // 交易类型只放行"银行/支付通用词",其余一律显示为〔未识别类型〕,避免把人名当类型带出去
  const VOCAB = /转账|汇款|提现|消费|支付|红包|收款|付款|充值|还款|代发|利息|结息|扣款|缴费|退款|取现|存入|存款|取款|理财|基金|保险|定期|活期|跨行|同行|快捷|银企|网银|手机银行|二维码|商户|扫码|信用卡|工资|贷款|代扣|代付|转入|转出|ATM|POS/i;
  const maskType = t => { t = String(t || '').trim(); if (!t) return '(无类型)'; return t.length <= 10 && VOCAB.test(t) ? t : '〔未识别类型〕'; };

  // 文字"形状":汉字→〇,字母→a,数字→#;只保留长度和类型
  // 逐字符打码(按码点处理,表情也会被遮住):汉字/表情等非 ASCII→〇,字母→a,数字→#,只保留 ASCII 标点
  const shape = s => Array.from(String(s || '')).slice(0, 14).map(ch => /[A-Za-z]/.test(ch) ? 'a' : /\d/.test(ch) ? '#' : /[^\x00-\x7F]/.test(ch) ? '〇' : (/[\s]/.test(ch) ? ' ' : '·')).join('') || '(空)';

  const bucket = x => x < 100 ? '<100' : x < 1000 ? '100~999' : x < 5000 ? '1千~4999' : x < 20000 ? '5千~1.9万' : '≥2万';
  const BUCKETS = ['<100', '100~999', '1千~4999', '5千~1.9万', '≥2万'];
  const r100 = x => Math.round(x / 100) * 100;
  const fmt = x => Math.round(x).toLocaleString('zh-CN');
  const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '–';
  const top = (obj, n) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n);
  const inc = (o, k, d = 1) => { o[k] = (o[k] || 0) + d; };
  const SRC = { wx: '微信', ali: '支付宝', boc: '中国银行', manual: '手动' };
  const WALLET_RE = /财付通|微信|Tenpay|支付宝|Alipay|蚂蚁|拉卡拉/i;

  function report(allTxs, settings, today) {
    const L = [];
    const real = allTxs.filter(t => !t.demo);
    const demoOnly = !real.length && allTxs.length > 0;
    const txs = real.length ? real : allTxs;
    L.push('【小账本 · 脱敏诊断报告】版本 1.8');
    L.push('已去除:姓名、商户名、卡号、备注、具体金额、具体日期。只含笔数、占比、金额档位和文字形状。');
    if (demoOnly) L.push('(注意:当前只有示例数据)');
    L.push('');

    if (!txs.length) { L.push('还没有数据。'); return L.join('\n'); }

    // 1. 概况
    const bySrc = {}, months = new Set();
    for (const t of txs) { inc(bySrc, t.src); months.add(t.date.slice(0, 7)); }
    const ms = [...months].sort();
    L.push('■ 1. 概况');
    L.push(`来源笔数:${Object.entries(bySrc).map(([k, v]) => `${SRC[k] || k} ${v}`).join(' / ')}`);
    L.push(`覆盖月份:${ms[0]} ~ ${ms[ms.length - 1]}(共 ${ms.length} 个月有数据)`);
    const skipped = txs.filter(t => t.skip), counted = txs.filter(t => !t.skip);
    const reasons = {}; for (const t of skipped) inc(reasons, t.skip.replace(/\(.*\)/, '(…)'));
    L.push(`计入 ${counted.length} 笔,排除 ${skipped.length} 笔` + (skipped.length ? `:${top(reasons, 8).map(([k, v]) => `${k} ${v}`).join(';')}` : ''));
    L.push('');

    // 2. 分类占比
    const outs = counted.filter(t => t.dir === 'out'), ins = counted.filter(t => t.dir === 'in');
    const outSum = outs.reduce((a, t) => a + t.amt, 0), inSum = ins.reduce((a, t) => a + t.amt, 0);
    const catStat = (arr, total) => {
      const m = {};
      for (const t of arr) { const o = m[t.cat] || (m[t.cat] = { n: 0, s: 0, a: [] }); o.n++; o.s += t.amt; o.a.push(t.amt); }
      return Object.entries(m).sort((a, b) => b[1].s - a[1].s).map(([c, o]) => {
        const med = o.a.sort((x, y) => x - y)[o.a.length >> 1];
        return `  ${c}:${o.n} 笔,金额占 ${pct(o.s, total)},单笔中位数档 ${bucket(med)}`;
      });
    };
    L.push('■ 2. 支出分类(按金额占比)'); L.push(...catStat(outs, outSum));
    L.push('■ 3. 收入分类(按金额占比)'); L.push(...catStat(ins, inSum));
    L.push('');

    // 4. 重点类目的金额分布
    L.push('■ 4. 重点类目的单笔金额分布(笔数)');
    for (const c of ['转账', '其他', '人情', '转账收入', '其他收入']) {
      const a = counted.filter(t => t.cat === c); if (!a.length) continue;
      const b = {}; for (const t of a) inc(b, bucket(t.amt));
      L.push(`  ${c}(${a.length} 笔):${BUCKETS.filter(k => b[k]).map(k => `${k}:${b[k]}`).join(' ')}`);
    }
    L.push('');

    // 5. 被分到"其他/转账"类的记录特征
    const unsure = counted.filter(t => ['其他', '转账', '转账收入', '其他收入'].includes(t.cat));
    const typeBy = {}, shapeBy = {};
    for (const t of unsure) {
      inc(typeBy, `${SRC[t.src] || t.src}|${t.dir === 'in' ? '收' : '支'}|${maskType(t.type)}`);
      inc(shapeBy, `${SRC[t.src] || t.src}|${t.dir === 'in' ? '收' : '支'}|对方名形状 ${shape(t.party)}`);
    }
    L.push('■ 5. "其他/转账"类记录的特征(来源|收支|交易类型,出现次数)');
    for (const [k, v] of top(typeBy, 15)) L.push(`  ${k} × ${v}`);
    L.push('  — 对方名称形状(〇=汉字 a=字母 #=数字,仅长度)');
    for (const [k, v] of top(shapeBy, 10)) L.push(`  ${k} × ${v}`);
    L.push('');

    // 6. 分类规则命中
    let manual = 0, learned = 0, fallback = 0, hit = 0;
    for (const t of counted) {
      if (t.catManual) manual++;
      else if (settings.rules && t.party && settings.rules[t.party]) learned++;
      else if (t.cat === '其他' || t.cat === '其他收入') fallback++;
      else hit++;
    }
    L.push('■ 6. 分类是怎么来的');
    L.push(`  关键词命中 ${hit} / 已学习规则 ${learned} / 你手动改过 ${manual} / 没命中兜底 ${fallback}(兜底占 ${pct(fallback, counted.length)})`);
    L.push('');

    // 7. 中国银行解析情况
    const boc = txs.filter(t => t.src === 'boc');
    if (boc.length) {
      let ext = 0, fb = 0, emp = 0, hasTime = 0, hasCard = 0, wallet = 0, walletMissed = 0, walletDup = 0;
      const tok = {}, bocType = {};
      for (const t of boc) {
        if (!t.party) emp++; else if (t.party === t.type) fb++; else ext++;
        if (t.time) hasTime++;
        if (/\d{3,}\*{2,}\d{2,}/.test(t.item || '')) hasCard++;
        inc(tok, String(((t.item || '').split(/\s+/).filter(Boolean)).length));
        inc(bocType, `${t.dir === 'in' ? '收' : '支'}|${maskType(t.type)}`);
        if (t.dir === 'out' && WALLET_RE.test(t.item || '')) { wallet++; if (!t.skip) walletMissed++; else if (/重复/.test(t.skip)) walletDup++; }
      }
      L.push('■ 7. 中国银行解析');
      L.push(`  共 ${boc.length} 笔。对方名称:成功提取 ${ext} / 退回用交易类型 ${fb} / 为空 ${emp}`);
      L.push(`  含时间 ${hasTime} 笔,含脱敏卡号 ${hasCard} 笔;文字段数分布:${top(tok, 6).map(([k, v]) => `${k}段×${v}`).join(' ')}`);
      L.push(`  含微信/支付宝字样的支出 ${wallet} 笔:已识别为重复 ${walletDup},未能匹配(仍计入)${walletMissed}`);
      L.push(`  交易类型:${top(bocType, 12).map(([k, v]) => `${k}×${v}`).join(';')}`);
      L.push('');
    }

    // 8a. 收入来源对象(按金额前 6,只显示打码形状)
    {
      const g = {};
      for (const t of ins) { const k = t.src + '|' + shape(t.party) + '|' + t.cat; const o = g[k] || (g[k] = { n: 0, s: 0, ms: new Set(), a: [] }); o.n++; o.s += t.amt; o.ms.add(t.date.slice(0, 7)); o.a.push(t.amt); }
      L.push('■ 8. 收入来源(按金额前 6;来源|对象名形状|当前分类)');
      for (const [k, o] of Object.entries(g).sort((a, b) => b[1].s - a[1].s).slice(0, 6)) {
        const [src, sh, cat] = k.split('|');
        L.push(`  ${SRC[src] || src}|${sh}|${cat}:${o.ms.size} 个月 ${o.n} 笔,占收入 ${pct(o.s, inSum)},单笔中位数档 ${bucket(o.a.sort((x, y) => x - y)[o.a.length >> 1])}`);
      }
      L.push('');
    }
    // 8b. 被排除的中行入账(查找工资去向):类型|排除原因|对象形状 -> 月数/笔数/金额档
    {
      const g = {};
      for (const t of txs.filter(t => t.src === 'boc' && t.dir === 'in' && t.skip && t.amt >= 3000)) {
        const k = [maskType(t.type), t.skip, shape(t.party)].join('|');
        const o = g[k] || (g[k] = { ms: new Set(), n: 0, a: [] });
        o.ms.add(t.date.slice(0, 7)); o.n++; o.a.push(t.amt);
      }
      const rows = Object.entries(g).sort((x, y) => y[1].n - x[1].n).slice(0, 8);
      if (rows.length) {
        L.push('■ 8b. 被排除的中行大额入账(≥3000;交易类型|排除原因|对象名形状)');
        for (const [k, o] of rows) L.push(`  ${k}:${o.ms.size} 个月 ${o.n} 笔,中位数档 ${bucket(o.a.sort((x, y) => x - y)[o.a.length >> 1])}`);
        L.push('');
      }
    }
    // 9. 收入与固定支出
    const sg = Logic.suggest(txs, today), fp = Logic.fixedPlan(txs, today, settings);
    const wageMonths = new Set(ins.filter(t => t.cat === '工资').map(t => t.date.slice(0, 7))).size;
    const trIn = ins.filter(t => t.cat === '转账收入').reduce((a, t) => a + t.amt, 0);
    L.push('■ 9. 收入与固定支出');
    L.push(`  识别到工资的月份数 ${wageMonths};“转账收入”占全部收入 ${pct(trIn, inSum)};稳定收入档位 ≈ ${fmt(r100(sg.stable))}/月(${sg.stableNote || ''})`);
    L.push(`  固定支出合计 ≈ ${fmt(r100(fp.total))}/月,共 ${fp.rows.length} 项:`);
    const fixedBy = {};
    for (const r of fp.rows) (fixedBy[r.cat] = fixedBy[r.cat] || []).push(`${fmt(r100(r.monthly))}${r.auto ? `(自动,${r.months}个月)` : '(手动)'}`);
    for (const [c, a] of Object.entries(fixedBy)) L.push(`    ${c}:${a.join('、')}`);
    if (fp.annual.length) L.push(`  疑似年缴 ${fp.annual.length} 项,金额档 ${fp.annual.map(a => bucket(a.amount)).join('、')}`);
    L.push('');
    L.push('— 报告结束 —');
    return L.join('\n');
  }

  G.Diag = { report };
})(globalThis);
