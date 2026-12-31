/* 分类规则 + 固定支出识别 + 预算/存款/消费计划计算(纯函数,无界面) */
(function (G) {
  'use strict';

  // 分类:颜色跟分类走。前 8 类用校验过的色板,其余用灰阶(图例里始终带文字和金额,不靠颜色区分)
  const CATS = [
    { id: '餐饮', color: 'var(--c1)', fixed: false },
    { id: '购物', color: 'var(--c2)', fixed: false },
    { id: '交通', color: 'var(--c3)', fixed: false },
    { id: '居住通讯', color: 'var(--c4)', fixed: true },
    { id: '房贷', color: 'var(--c5)', fixed: true },
    { id: '保险', color: 'var(--c6)', fixed: true },
    { id: '亲子', color: 'var(--c7)', fixed: true },
    { id: '娱乐', color: 'var(--c8)', fixed: false },
    { id: '医疗', color: 'var(--g1)', fixed: false },
    { id: '旅行', color: 'var(--g2)', fixed: false },
    { id: '人情', color: 'var(--g3)', fixed: false },
    { id: '转账', color: 'var(--g4)', fixed: false },
    { id: '其他', color: 'var(--g5)', fixed: false },
  ];
  const IN_CATS = ['工资', '理财', '退款', '转账收入', '其他收入'];
  const CAT_ICON = { 餐饮: '🍜', 购物: '🛍️', 交通: '🚇', 居住通讯: '🏠', 房贷: '🏦', 保险: '🛡️', 亲子: '🧸', 娱乐: '🎬', 医疗: '💊', 旅行: '✈️', 人情: '🧧', 转账: '🔁', 其他: '📦', 工资: '💼', 理财: '📈', 退款: '↩️', 转账收入: '🔁', 其他收入: '💰' };
  const catInfo = id => CATS.find(c => c.id === id);
  const isFixedCat = id => !!(catInfo(id) && catInfo(id).fixed);

  // 规则按顺序匹配,先匹配到的生效。(支出)
  const RULES = [
    ['房贷', /房贷|按揭|农业银行|农行|个人住房|还贷|贷款/],
    ['保险', /保险|平安|人寿|太平洋|太保|众安|友邦|泰康|保费|寿险|重疾|医疗险|中国人保|新华保/],
    ['亲子', /早教|幼儿|托育|托班|学费|培训|课外|辅导|教育|少儿|童装|玩具|母婴|孩子|亲子|儿童|小学|学校|兴趣班|游泳班|钢琴|绘画|乐高|奶粉|纸尿裤|巧虎|斑马|编程|英语|研学|营地|校服|书本费/],
    ['居住通讯', /房租|租金|物业|停车|车位|水费|电费|燃气|煤气|暖气|供暖|宽带|话费|中国移动|中国联通|中国电信|网费|水电|国网|供电|自来水|天然气|管道/],
    ['医疗', /医院|药|诊所|门诊|医保|挂号|体检|口腔|牙科|眼科|丁香|健康/],
    ['旅行', /携程|飞猪|去哪儿|酒店|民宿|机票|航空|旅行|旅游|景区|门票|Booking|Agoda|住宿|途家/i],
    ['交通', /滴滴|出租|打车|地铁|公交|高德|曹操|T3|哈啰|单车|加油|中石化|中石油|ETC|高速|12306|铁路|交通|公共交通|快车/i],
    ['餐饮', /餐|饭|面|粥|奶茶|咖啡|瑞幸|星巴克|麦当劳|肯德基|KFC|美团|饿了么|外卖|火锅|烧烤|早点|包子|食堂|小吃|茶|饮|烘焙|面包|蛋糕|生鲜|超市|菜|果|盒马|叮咚|永辉|沃尔玛|全家|便利|罗森|7-?11|肉|海鲜|零食/i],
    ['娱乐', /电影|影院|猫眼|淘票票|游戏|Steam|腾讯视频|爱奇艺|优酷|Netflix|Spotify|音乐|会员|订阅|KTV|演出|大麦|健身|运动|bilibili|哔哩/i],
    ['购物', /淘宝|天猫|京东|拼多多|唯品|抖音|得物|小红书|苏宁|当当|网易严选|服饰|鞋|衣|商城|旗舰店|专营店|数码|电器|日用|家居|宜家|优衣库|ZARA|屈臣氏|万宁/i],
    ['人情', /红包|礼金|份子|礼物|请客/],
  ];
  const TRANSFER_TYPE_RE = /转账|汇款|跨行|转入|转出/;
  // 支付宝自带的"交易分类",比关键词可靠;强规则(房贷/保险/亲子/居住)仍优先
  const TYPE_MAP = [
    [/餐饮美食|餐饮/, '餐饮'], [/日用百货|服饰装扮|数码电器|美容美发|家居家装|运动户外|商业服务|宠物|购物/, '购物'],
    [/交通出行|爱车养车/, '交通'], [/充值缴费|住房物业|生活缴费|生活服务/, '居住通讯'], [/医疗健康/, '医疗'],
    [/酒店旅游|旅游出行/, '旅行'], [/文化休闲|休闲娱乐|游戏/, '娱乐'], [/母婴亲子|教育培训|亲子/, '亲子'], [/保险/, '保险'],
  ];
  const IN_RULES = [
    ['工资', /工资|薪|代发|奖金|劳务/],
    ['理财', /利息|结息|收益|理财|分红|基金|股息/],
    ['退款', /退款|退还|返还/],
    ['转账收入', /转账|汇款|跨行|提现|转入|红包|存款|手机银行|网上银行|退保|保险|平安/],
  ];

  function guessCat(t, userRules) {
    const key = (t.party || t.item || '').trim();
    if (userRules && key) { // 规则按"对方|方向"存;旧版只按对方存的规则仅用于支出
      const r = userRules[key + '|' + t.dir] || (t.dir === 'out' ? userRules[key] : null);
      if (r && (t.dir === 'in' ? IN_CATS.includes(r) : !IN_CATS.includes(r))) return r;
    }
    const text = [t.party, t.item, t.type, t.note].join(' ');
    if (t.dir === 'in') {
      for (const [c, re] of IN_RULES) if (re.test(text)) return c;
      return '其他收入';
    }
    for (const [c, re] of RULES.slice(0, 4)) if (re.test(text)) return c;
    for (const [re, c] of TYPE_MAP) if (re.test(t.type || '')) return c;
    for (const [c, re] of RULES.slice(4)) if (re.test(text)) return c;
    if (TRANSFER_TYPE_RE.test((t.type || '') + ' ' + (t.party || ''))) return '转账';
    return '其他';
  }

  // 按月稳定出现的大额入账(同一来源、至少 5 个月、金额波动小、月均≥3000)视为工资。
  // 不依赖备注里有没有写“工资”;如果你给这个对象手动指定过分类,则以你的为准。
  function markRecurringIncome(txs, userRules) {
    const g = {};
    for (const t of txs) {
      if (t.dir !== 'in' || t.skip || t.catManual || !t.party) continue;
      if (t.cat !== '其他收入' && t.cat !== '转账收入') continue;
      if (userRules && userRules[t.party + '|in']) continue;
      (g[t.src + '|' + t.party] = g[t.src + '|' + t.party] || []).push(t);
    }
    for (const arr of Object.values(g)) {
      const per = {};
      for (const t of arr) per[monthOf(t)] = (per[monthOf(t)] || 0) + t.amt;
      const vals = Object.values(per);
      if (vals.length < 5) continue;
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length);
      if (mean >= 3000 && sd / mean <= 0.35 && arr.length / vals.length <= 2) for (const t of arr) t.cat = '工资';
    }
  }

  function applyCats(txs, userRules) {
    for (const t of txs) if (!t.catManual) t.cat = guessCat(t, userRules);
    markRecurringIncome(txs, userRules);
    return txs;
  }

  const counted = t => !t.skip;
  const monthOf = t => t.date.slice(0, 7);
  const round10 = x => Math.max(0, Math.ceil(x / 10) * 10);
  const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  function byMonth(txs) {
    const m = {};
    for (const t of txs) {
      if (!counted(t)) continue;
      const k = monthOf(t);
      const o = m[k] || (m[k] = { in: 0, out: 0, cats: {}, inCats: {}, n: 0 });
      o.n++;
      if (t.dir === 'out') { o.out += t.amt; o.cats[t.cat] = (o.cats[t.cat] || 0) + t.amt; }
      else { o.in += t.amt; o.inCats[t.cat] = (o.inCats[t.cat] || 0) + t.amt; }
    }
    return m;
  }

  // 参与均值的"完整月":当月未过完则不算
  function fullMonths(mm, today) {
    let months = Object.keys(mm).sort();
    const cur = (today || new Date().toISOString().slice(0, 10)).slice(0, 7);
    if (months.length > 1 && months[months.length - 1] === cur) months = months.slice(0, -1);
    return months;
  }

  // 历史月均建议(≥6 个月时,灵活支出去掉最高月,避免一次性大额拉高;可变支出再留 10% 缓冲)
  function suggest(txs, today) {
    const mm = byMonth(txs), months = fullMonths(mm, today), n = months.length;
    const res = { months: n, cats: {}, rawAvg: {}, income: 0, expense: 0, stable: 0 };
    if (!n) return res;
    for (const c of CATS) {
      const vals = months.map(k => mm[k].cats[c.id] || 0).sort((a, b) => a - b);
      const use = (n >= 6 && !c.fixed) ? vals.slice(0, -1) : vals;
      const avg = use.reduce((a, b) => a + b, 0) / use.length;
      res.cats[c.id] = round10(c.fixed ? avg : avg * 1.1);
      res.rawAvg[c.id] = months.reduce((a, k) => a + (mm[k].cats[c.id] || 0), 0) / n;
    }
    res.income = months.reduce((a, k) => a + mm[k].in, 0) / n;
    res.expense = months.reduce((a, k) => a + mm[k].out, 0) / n;
    // 稳定收入 = 工资 + 理财 的月均;转账收入、退款不算(它们不是真正的收入)。没有工资时退而求其次
    const st = months.reduce((a, k) => a + (mm[k].inCats['工资'] || 0) + (mm[k].inCats['理财'] || 0), 0) / n;
    const other = months.reduce((a, k) => a + (mm[k].inCats['其他收入'] || 0), 0) / n;
    res.stable = st > 0 ? st : other;
    res.stableNote = st > 0 ? '工资+理财' : (other > 0 ? '其他收入(未识别到工资)' : '未识别到收入');
    return res;
  }

  // ---------- 固定支出识别 ----------
  const normKey = t => String(t.party || t.item || '').replace(/[\d*()（）\s·\-—]+/g, '').slice(0, 14);

  function detectFixed(txs, today) {
    const mm = byMonth(txs), months = fullMonths(mm, today), n = months.length;
    const out = { items: [], annual: [] };
    if (n < 2) return out;
    const g = {};
    for (const t of txs) {
      if (!counted(t) || t.dir !== 'out') continue;
      const k = monthOf(t);
      if (!months.includes(k)) continue;
      const key = t.cat + '|' + normKey(t);
      const o = g[key] || (g[key] = { key, cat: t.cat, name: t.party || t.item || t.cat, months: {}, n: 0 });
      o.months[k] = (o.months[k] || 0) + t.amt; o.n++;
    }
    for (const o of Object.values(g)) {
      const ms = Object.keys(o.months), vals = ms.map(m => o.months[m]), k = ms.length;
      const mean = vals.reduce((a, b) => a + b, 0) / k;
      const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / k), cv = mean ? sd / mean : 1;
      const fixedCat = isFixedCat(o.cat);
      const regular = k >= 3 && k >= 0.5 * n;
      // 固定类目:放宽;其他类目(如会员订阅):必须很规律且金额不小
      if (mean < 20) continue; // 过滤掉几乎为 0 的噪声项
      if (regular && ((fixedCat && cv <= 0.45) || (!fixedCat && cv <= 0.12 && mean >= 200))) {
        out.items.push({ key: o.key, cat: o.cat, name: o.name, monthly: median(vals), months: k, cv });
      } else if (o.cat === '保险' && k <= 2) {
        const big = Math.max(...vals);
        if (big >= 1000) out.annual.push({ key: o.key, cat: o.cat, name: o.name, amount: big, month: ms[vals.indexOf(big)] });
      }
    }
    out.items.sort((a, b) => b.monthly - a.monthly);
    return out;
  }

  // 合并自动识别 + 手动添加:同一分类只要有手动项,就以手动为准,避免重复计算
  function fixedPlan(txs, today, settings) {
    const det = detectFixed(txs, today);
    const ignore = new Set(settings.fixedIgnore || []);
    const manual = settings.fixed || [];
    const manualCats = new Set(manual.map(m => m.cat || '其他'));
    const byCat = {}, rows = [];
    for (const d of det.items) {
      const ig = ignore.has(d.key), over = manualCats.has(d.cat);
      rows.push({ ...d, auto: true, ignored: ig, overridden: over });
      if (!ig && !over) byCat[d.cat] = (byCat[d.cat] || 0) + d.monthly;
    }
    manual.forEach((m, i) => {
      const monthly = m.per === 'year' ? m.amount / 12 : m.amount;
      rows.push({ key: 'm' + i, idx: i, cat: m.cat || '其他', name: m.name, monthly, per: m.per, amount: m.amount, auto: false });
      byCat[m.cat || '其他'] = (byCat[m.cat || '其他'] || 0) + monthly;
    });
    const total = Object.values(byCat).reduce((a, b) => a + b, 0);
    const annual = det.annual.filter(a => !manual.some(m => m.name === a.name && m.amount === a.amount));
    return { rows, byCat, total, annual };
  }

  // 有效预算:用户设置 > (固定类目)固定支出月额 > 历史建议
  function effectiveBudgets(sg, fp, settings) {
    const b = {};
    for (const c of CATS) {
      const set = settings.budgets[c.id];
      if (set != null) b[c.id] = set;
      else if (c.fixed && fp.byCat[c.id] != null) b[c.id] = round10(fp.byCat[c.id]);
      else b[c.id] = sg.cats[c.id] || 0;
    }
    return b;
  }

  // 按"收入 - 固定支出 - 目标储蓄"把剩余额度按历史占比分给灵活支出
  function planBudget(sg, fp, saveTarget) {
    const free = sg.stable - fp.total - saveTarget;
    const flex = CATS.filter(c => !c.fixed);
    const sum = flex.reduce((a, c) => a + (sg.rawAvg[c.id] || 0), 0);
    const budgets = {};
    for (const c of CATS) budgets[c.id] = c.fixed ? round10(fp.byCat[c.id] || sg.cats[c.id] || 0) : 0;
    if (free > 0 && sum > 0) for (const c of flex) budgets[c.id] = round10(free * ((sg.rawAvg[c.id] || 0) / sum) - 9);
    return { free, budgets, ok: free > 0 };
  }

  function daysIn(ym) { const [y, mo] = ym.split('-').map(Number); return new Date(y, mo, 0).getDate(); }

  // 消费计划 + "不能再花了"提示
  function spendPlan(txs, budgets, ym, todayStr) {
    const m = byMonth(txs)[ym] || { out: 0, cats: {} };
    const dim = daysIn(ym);
    let dayNow = dim;
    if (todayStr && todayStr.slice(0, 7) === ym) dayNow = Number(todayStr.slice(8, 10));
    else if (todayStr && todayStr.slice(0, 7) < ym) dayNow = 0;
    const left = Math.max(1, dim - dayNow + (dayNow < dim ? 1 : 0));
    const rows = CATS.map(c => {
      const b = budgets[c.id] || 0, s = m.cats[c.id] || 0;
      const ratio = b > 0 ? s / b : (s > 0 ? Infinity : 0);
      const status = b === 0 ? (s > 0 ? 'nobudget' : 'none') : ratio > 1 ? 'over' : ratio >= 0.95 ? 'full' : ratio >= 0.8 ? 'warn' : 'ok';
      return { id: c.id, fixed: c.fixed, budget: b, spent: s, remain: b - s, ratio, status, perDay: dayNow >= dim ? 0 : Math.max(0, b - s) / left };
    });
    const tb = rows.reduce((a, r) => a + r.budget, 0), ts = m.out || 0;
    // 提示只看灵活支出(固定支出超了更多是金额变化,不是"少花一点"能解决的)
    const flex = rows.filter(r => !r.fixed);
    return {
      rows, totalBudget: tb, totalSpent: ts, remain: tb - ts, perDay: dayNow >= dim ? 0 : Math.max(0, tb - ts) / left,
      daysLeft: dayNow >= dim ? 0 : left, dim, dayNow,
      stop: flex.filter(r => r.status === 'over' || r.status === 'full'), near: flex.filter(r => r.status === 'warn'),
    };
  }

  // 存款计划
  function savePlan(sg, budgets, goals, fp) {
    const totalBudget = Object.values(budgets).reduce((a, b) => a + b, 0);
    const capacity = sg.stable - totalBudget;
    const history = sg.income - sg.expense;
    const emergency = sg.expense * 6;
    const gs = (goals || []).map(g => {
      const need = Math.max(0, g.target - (g.saved || 0));
      const monthly = g.months > 0 ? need / g.months : need;
      return { ...g, need, monthly };
    });
    const goalTotal = gs.reduce((a, g) => a + g.monthly, 0);
    return { totalBudget, capacity, history, emergency, goals: gs, goalTotal, feasible: capacity >= goalTotal, fixedTotal: fp ? fp.total : 0 };
  }

  G.Logic = { CATS, IN_CATS, CAT_ICON, catInfo, isFixedCat, guessCat, applyCats, byMonth, fullMonths, suggest, detectFixed, fixedPlan, effectiveBudgets, planBudget, spendPlan, savePlan, daysIn };
})(globalThis);
