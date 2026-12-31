/* 账单解析:微信 xlsx、支付宝 csv/xlsx(自动识别 GBK)、BOC 加密 PDF。全部在本机完成,无网络请求。 */
(function (G) {
  'use strict';

  // ---------- 通用:字节 -> 二维表 ----------
  function decodeText(buf) {
    let u8 = new Uint8Array(buf);
    if (u8[0] === 0xff && u8[1] === 0xfe) return new TextDecoder('utf-16le').decode(u8.subarray(2));
    if (u8[0] === 0xfe && u8[1] === 0xff) return new TextDecoder('utf-16be').decode(u8.subarray(2));
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u8).replace(/^\uFEFF/, ''); }
    catch (e) { return new TextDecoder('gb18030').decode(u8); }
  }

  function parseCSV(text) {
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cur); rows.push(row); row = []; cur = '';
      } else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.map(r => r.map(x => String(x).trim()));
  }

  function isZip(u8) { return u8[0] === 0x50 && u8[1] === 0x4b; }
  function isOle(u8) { return u8[0] === 0xd0 && u8[1] === 0xcf; }

  function readTable(buf) {
    const u8 = new Uint8Array(buf);
    if (isZip(u8) || isOle(u8)) {
      if (typeof XLSX === 'undefined') throw new Error('缺少 xlsx 解析库');
      const wb = XLSX.read(u8, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      return XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' })
        .map(r => r.map(x => String(x == null ? '' : x).trim()));
    }
    return parseCSV(decodeText(buf));
  }

  // ---------- 微信 / 支付宝 ----------
  const COLS = {
    time: ['交易时间', '付款时间', '交易创建时间'],
    type: ['交易类型', '交易分类', '类型'],
    party: ['交易对方'],
    item: ['商品名称', '商品说明', '商品'],
    dir: ['收/支'],
    amount: ['金额'],
    method: ['支付方式', '收/付款方式'],
    status: ['当前状态', '交易状态'],
    id: ['交易单号', '交易订单号', '交易号'],
    note: ['备注'],
    refund: ['成功退款'],
  };

  function findHeader(rows) {
    for (let i = 0; i < Math.min(rows.length, 60); i++) {
      const r = rows[i].join('|');
      if (/交易时间|交易创建时间|付款时间/.test(r) && /金额/.test(r) && /收\/支/.test(r)) return i;
    }
    return -1;
  }

  function colMap(head) {
    const m = {};
    for (const k in COLS) {
      for (const name of COLS[k]) {
        const i = head.findIndex(h => h.replace(/\s/g, '').includes(name));
        if (i >= 0) { m[k] = i; break; }
      }
    }
    return m;
  }

  function num(s) {
    if (s == null) return NaN;
    const t = String(s).replace(/[¥￥,\s]/g, '');
    return t === '' ? NaN : Number(t);
  }

  function normDate(s) {
    const m = String(s).match(/(\d{4})[-\/.年](\d{1,2})[-\/.月](\d{1,2})日?(?:[ T]+(\d{1,2}):(\d{2}))?/);
    if (!m) return null;
    const p = n => String(n).padStart(2, '0');
    return { date: `${m[1]}-${p(m[2])}-${p(m[3])}`, time: m[4] ? `${p(m[4])}:${m[5]}` : '' };
  }

  function hash(s) {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }

  // 同一文件内出现多次的相同键,按出现次序加 #2、#3,避免把"同天同金额同商户"的真实多笔误当重复;
  // 重叠区间的账单重复导入时,同一笔仍会得到相同编号,从而被正确去重
  function uniqId(base, counts) {
    const n = counts[base] = (counts[base] || 0) + 1;
    return n > 1 ? base + '#' + n : base;
  }

  const TRANSFER_RE = /信用卡还款|还款|零钱通|余额宝|账户提现|提现|充值|转入|转出|理财通|银行卡转|自己的/;
  const BAD_STATUS_RE = /关闭|失败|已撤销|已全额退款|全额退款|已退款|退款成功/;

  function parseBill(rows, fileName) {
    const hi = findHeader(rows);
    if (hi < 0) return null;
    const head = rows[hi], m = colMap(head);
    if (m.time == null || m.amount == null || m.dir == null) return null;
    const preface = rows.slice(0, hi).map(r => r.join(' ')).join(' ') + ' ' + (fileName || '');
    let src = /微信/.test(preface) ? 'wx' : /支付宝|alipay/i.test(preface) ? 'ali' : null;
    if (!src) src = (m.status != null && head.join('').includes('当前状态')) ? 'wx' : 'ali';

    const out = [], counts = {};
    for (let i = hi + 1; i < rows.length; i++) {
      const r = rows[i];
      if (!r || r.length < 3) continue;
      const d = normDate(r[m.time]);
      if (!d) continue;
      let amt = num(r[m.amount]);
      if (!isFinite(amt) || amt === 0) continue;
      const dirTxt = (r[m.dir] || '').trim();
      const party = (m.party != null ? r[m.party] : '') || '';
      const item = (m.item != null ? r[m.item] : '') || '';
      const type = (m.type != null ? r[m.type] : '') || '';
      const status = (m.status != null ? r[m.status] : '') || '';
      const method = (m.method != null ? r[m.method] : '') || '';
      const rawId = (m.id != null ? r[m.id] : '') || '';
      let dir = dirTxt === '支出' ? 'out' : dirTxt === '收入' ? 'in' : 'out';
      let skip = '';
      if (dirTxt !== '支出' && dirTxt !== '收入') skip = '不计收支';
      if (!skip && BAD_STATUS_RE.test(status)) skip = '已关闭/已退款';
      if (!skip && TRANSFER_RE.test(type + party + item)) skip = '内部转账';
      if (!skip && m.refund != null && dir === 'out') {
        const rf = num(r[m.refund]);
        if (isFinite(rf) && rf > 0) { amt = Math.round((amt - rf) * 100) / 100; if (amt <= 0) skip = '已退款'; }
      }
      const id = uniqId(src + ':' + (rawId.replace(/\s/g, '') || hash([d.date, d.time, amt, party, item].join('|'))), counts);
      out.push({
        id, src, date: d.date, time: d.time, amt: Math.abs(amt), dir,
        party: party === '/' ? '' : party, item: item === '/' ? '' : item,
        type, method, note: (m.note != null ? r[m.note] : '') || '', skip, cat: '',
      });
    }
    return { src, rows: out, headerRow: hi };
  }

  // ---------- BOC 加密 PDF ----------
  async function pdfLines(buf, askPassword) {
    if (typeof pdfjsLib === 'undefined') throw new Error('缺少 PDF 解析库');
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
    let password;
    for (let tries = 0; tries < 4; tries++) {
      try {
        const task = pdfjsLib.getDocument({ data: new Uint8Array(buf.slice(0)), password });
        const pdf = await task.promise;
        const lines = [];
        for (let p = 1; p <= pdf.numPages; p++) {
          const content = await (await pdf.getPage(p)).getTextContent();
          const items = content.items.filter(x => x.str && x.str.trim())
            .map(x => ({ s: x.str.trim(), x: x.transform[4], y: x.transform[5] }));
          items.sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));
          let cur = null;
          for (const it of items) {
            if (cur && Math.abs(cur.y - it.y) <= 3) cur.items.push(it);
            else { cur = { y: it.y, items: [it] }; lines.push(cur); }
          }
        }
        return lines.map(l => l.items.sort((a, b) => a.x - b.x).map(i => i.s));
      } catch (e) {
        if (e && e.name === 'PasswordException') {
          password = await askPassword(e.code === 2 ? '密码不对,请重新输入 PDF 密码' : '请输入 PDF 密码');
          if (password == null) throw new Error('已取消');
        } else throw e;
      }
    }
    throw new Error('密码多次错误');
  }

  const AMT_RE = /^-?\d{1,3}(,\d{3})*\.\d{2}$|^-?\d+\.\d{2}$/;

  // 从 BOC 一行的"附言/对方"文字里拆出:时间、交易名称、对方户名(去掉分隔线、卡号、渠道词)
  const CHANNEL_RE = /^(手机银行|网上银行|网银|银企对接|柜台|ATM|网上快捷|快捷支付|电子渠道|个人网银)/;
  function cleanBoc(desc) {
    let s = String(desc || '');
    const tm = s.match(/\b(\d{2}:\d{2}(?::\d{2})?)\b/);
    s = s.replace(/\b\d{2}:\d{2}(?::\d{2})?\b/, ' ');
    const toks = s.split(/\s+/).filter(x => x && !/^[-—_=*·.]+$/.test(x));
    const type = toks[0] || '';
    let party = '';
    const ci = toks.findIndex(x => /\d{3,}\*{2,}\d{2,}/.test(x));
    if (ci >= 0) {
      const before = toks[ci].replace(/\d{3,}\*{2,}\d{2,}/, '').trim();
      party = before || toks[ci - 1] || '';
    } else {
      party = toks.slice(1).find(x => !CHANNEL_RE.test(x)) || '';
    }
    if (party === type || CHANNEL_RE.test(party)) party = '';
    return { time: tm ? tm[1] : '', type, party: party || type };
  }

  function parseBocLines(lines) {
    const rows = [];
    for (const toks of lines) {
      const joined = toks.join(' ');
      const d = normDate(joined);
      if (d && normDate(toks[0]) ) {
        const nums = toks.filter(t => AMT_RE.test(t.replace(/\s/g, '')));
        if (!nums.length) continue;
        const amtRaw = nums[0].replace(/,/g, '');
        const bal = nums[1] != null ? Number(nums[1].replace(/,/g, '')) : NaN;
        const desc = toks.filter((t, i) => i > 0 && !AMT_RE.test(t.replace(/\s/g, '')) && !/^(人民币|CNY|RMB)$/.test(t) && !normDate(t)).join(' ');
        rows.push({ d, amtRaw: Number(amtRaw), neg: amtRaw.startsWith('-'), bal, desc });
      } else if (rows.length && toks.length && !/^第?\s*\d+\s*\/?\s*\d*\s*页?$/.test(joined) && joined.length < 60 && !/余额|交易日期|记账日期|客户姓名|账号|打印/.test(joined)) {
        rows[rows.length - 1].desc += ' ' + joined;
      }
    }
    // 方向:优先看金额符号;全是正数时用余额链推断
    const anyNeg = rows.some(r => r.neg);
    if (!anyNeg && rows.length > 1) {
      for (let i = 0; i + 1 < rows.length; i++) {
        const a = rows[i], b = rows[i + 1];
        if (!isFinite(a.bal) || !isFinite(b.bal)) continue;
        const up = Math.round((b.bal - a.bal) * 100), down = Math.round((a.bal - b.bal) * 100);
        if (Math.abs(up) === Math.round(b.amtRaw * 100) && b.dirInf == null) b.dirInf = up > 0 ? 'in' : 'out';
        if (Math.abs(down) === Math.round(a.amtRaw * 100) && a.dirInf == null) a.dirInf = down > 0 ? 'in' : 'out';
      }
    }
    const counts = {};
    return rows.map(r => {
      const dir = r.neg ? 'out' : (anyNeg ? 'in' : (r.dirInf || 'in'));
      const amt = Math.abs(r.amtRaw);
      const cb = cleanBoc(r.desc);
      return {
        id: uniqId('boc:' + hash([r.d.date, amt, r.bal, r.desc].join('|')), counts), src: 'boc',
        date: r.d.date, time: cb.time.slice(0, 5), amt, dir, party: cb.party.slice(0, 30), item: r.desc, type: cb.type, method: '', note: '',
        skip: '', cat: '', _uncertain: !anyNeg && !r.dirInf, bal: isFinite(r.bal) ? r.bal : null,
      };
    });
  }

  // ---------- 总入口 ----------
  async function parseFile(file, askPassword) {
    const buf = await file.arrayBuffer();
    const u8 = new Uint8Array(buf.slice(0, 8));
    const name = file.name || '';
    if (u8[0] === 0x25 && u8[1] === 0x50) { // %PDF
      const lines = await pdfLines(buf, askPassword);
      return { name, src: 'boc', rows: parseBocLines(lines), kind: 'pdf' };
    }
    if (isZip(u8) && /\.zip$/i.test(name)) {
      throw new Error('这是压缩包。请先在"文件"App 里解压(加密包需先输入密码解压),再导入解压出来的文件');
    }
    const rows = readTable(buf);
    const r = parseBill(rows, name);
    if (!r) throw new Error('没有识别到微信/支付宝账单的表头(需包含 交易时间、金额、收/支)');
    return { name, src: r.src, rows: r.rows, kind: 'table' };
  }

  // ---------- 跨来源去重 ----------
  const WALLET_RE = /财付通|微信|Tenpay|支付宝|Alipay|蚂蚁|拉卡拉/i;
  // 自己账户之间的搬运:银证转账、定期存取等,不算收支
  const INTERNAL_BOC_RE = /银证|银期|证券|定期|大额存单|通知存款|转存/;
  function dayDiff(a, b) { return Math.abs((Date.parse(a) - Date.parse(b)) / 864e5); }

  function reconcile(all) {
    // 已退款的微信/支付宝订单也参与匹配:BOC 里对应的那笔支出应一并排除(退款那笔本身按内部转账排除)
    const pay = all.filter(t => (t.src === 'wx' || t.src === 'ali') && t.dir === 'out' && (!t.skip || /已退款|已关闭/.test(t.skip)));
    const byAmt = new Map();
    for (const t of pay) { const k = t.amt.toFixed(2); (byAmt.get(k) || byAmt.set(k, []).get(k)).push(t); }
    // 中行“小额定期/薪金宝”类入账:若每月一笔、金额稳定且≥3000,那是工资自动转入,不是内部转账
    const salaryLike = new Set();
    {
      const g = {};
      for (const t of all) if (t.src === 'boc' && t.dir === 'in' && !t.manual && /定期/.test(t.type || '') && t.amt >= 3000) (g[t.party || ''] = g[t.party || ''] || []).push(t);
      for (const arr of Object.values(g)) {
        const ms = new Set(arr.map(t => t.date.slice(0, 7)));
        const vals = arr.map(t => t.amt), mean = vals.reduce((x, y) => x + y, 0) / vals.length;
        const sd = Math.sqrt(vals.reduce((x, y) => x + (y - mean) * (y - mean), 0) / vals.length);
        if (ms.size >= 6 && arr.length / ms.size <= 2 && sd / mean <= 0.35) arr.forEach(t => { salaryLike.add(t); if (!t.catManual) t.cat = '工资'; });
      }
    }
    const used = new Set();
    for (const t of all) {
      if (t.src !== 'boc' || t.manual) continue;
      if (/^重复|^内部/.test(t.skip || '')) t.skip = '';
      if (t.skip) continue;
      if (INTERNAL_BOC_RE.test(t.type || '') && !salaryLike.has(t)) { t.skip = '内部转账'; continue; }
      const text = t.item || t.party || '';
      if (t.dir === 'out') {
        if (/信用卡|还款/.test(text)) { t.skip = '内部转账'; continue; }
        if (WALLET_RE.test(text)) {
          const cands = (byAmt.get(t.amt.toFixed(2)) || []).filter(p => !used.has(p.id) && dayDiff(p.date, t.date) <= 3)
            .sort((a, b) => (a.skip ? 1 : 0) - (b.skip ? 1 : 0) || dayDiff(a.date, t.date) - dayDiff(b.date, t.date));
          if (cands.length) { used.add(cands[0].id); t.skip = cands[0].skip ? '重复(已退款订单)' : '重复(已在微信/支付宝中)'; }
        }
      } else if (WALLET_RE.test(text) && /提现|转入|退款|零钱/.test(text)) {
        t.skip = '内部转账';
      }
    }
    return all;
  }

  G.Parse = { parseFile, parseBill, parseBocLines, cleanBoc, readTable, parseCSV, decodeText, reconcile, hash, normDate };
})(globalThis);
