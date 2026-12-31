/* 分类规则 + 预算/存款/消费计划计算(纯函数,无界面) */
(function (G) {
  'use strict';

  // 支出分类:顺序固定,颜色跟分类走(槽位 1-8,其余灰)
  const CATS = [
    { id: '餐饮', color: 'var(--c1)', fixed: false },
    { id: '购物', color: 'var(--c2)', fixed: false },
    { id: '交通', color: 'var(--c3)', fixed: false },
    { id: '居住通讯', color: 'var(--c4)', fixed: true },
    { id: '娱乐', color: 'var(--c5)', fixed: false },
    { id: '医疗', color: 'var(--c6)', fixed: false },
    { id: '旅行', color: 'var(--c7)', fixed: false },
    { id: '人情', color: 'var(--c8)', fixed: false },
    { id: '其他', color: 'var(--c9)', fixed: false },
  ];
  const IN_CATS = ['工资', '理财', '退款', '其他收入'];
  const CAT_ICON = { 餐饮: '🍜', 购物: '🛍️', 交通: '🚇', 居住通讯: '🏠', 娱乐: '🎬', 医疗: '💊', 旅行: '✈️', 人情: '🧧', 其他: '📦', 工资: '💼', 理财: '📈', 退款: '↩️', 其他收入: '💰' };

  const RULES = [
    ['居住通讯', /房租|租金|物业|水费|电费|燃气|煤气|供暖|宽带|话费|中国移动|中国联通|中国电信|充值缴费|网费|水电|国网|自来水|流量/],
    ['餐饮', /餐|饭|面|粥|奶茶|咖啡|瑞幸|星巴克|麦当劳|肯德基|KFC|美团|饿了么|外卖|火锅|烧烤|早点|包子|食堂|小吃|茶|饮|烘焙|面包|蛋糕|生鲜|超市|菜|果|盒马|叮咚|永辉|沃尔玛|全家|便利|罗森|7-?11|肉|海鲜|零食/],
    ['交通', /滴滴|出租|打车|地铁|公交|高德|曹操|T3|哈啰|单车|加油|中石化|中石油|停车|高速|ETC|etc|12306|铁路|交通|公共交通|快车/],
    ['医疗', /医院|药|诊所|门诊|医保|挂号|体检|口腔|牙科|眼科|丁香|健康/],
    ['旅行', /携程|飞猪|去哪儿|酒店|民宿|机票|航空|旅行|旅游|景区|门票|Booking|Agoda|住宿|途家/],
    ['娱乐', /电影|影院|猫眼|淘票票|游戏|Steam|腾讯视频|爱奇艺|优酷|Netflix|Spotify|音乐|会员|订阅|KTV|演出|大麦|健身|运动|bilibili|哔哩/i],
    ['购物', /淘宝|天猫|京东|拼多多|唯品|抖音|得物|小红书|苏宁|当当|网易严选|服饰|鞋|衣|商城|旗舰店|专营店|数码|电器|日用|家居|宜家|优衣库|ZARA|屈臣氏|万宁/i],
    ['人情', /红包|转账|礼金|份子|礼物|请客|AA/],
  ];
  const IN_RULES = [
    ['工资', /工资|薪|代发|代付工资|奖金|劳务/],
    ['理财', /利息|收益|理财|分红|基金|股息/],
    ['退款', /退款|退还|返还/],
  ];

  function guessCat(t, userRules) {
    const key = (t.party || t.item || '').trim();
    if (userRules && key && userRules[key]) return userRules[key];
    const text = [t.party, t.item, t.type, t.note].join(' ');
    if (t.dir === 'in') {
      for (const [c, re] of IN_RULES) if (re.test(text)) return c;
      return '其他收入';
    }
    for (const [c, re] of RULES) if (re.test(text)) return c;
    return '其他';
  }

  function applyCats(txs, userRules) {
    for (const t of txs) if (!t.catManual) t.cat = guessCat(t, userRules);
    return txs;
  }

  const counted = t => !t.skip;
  const monthOf = t => t.date.slice(0, 7);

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

  const round10 = x => Math.max(0, Math.ceil(x / 10) * 10);

  // 历史月均(去掉最高的一个月,避免一次性大额拉高预算)
  function suggest(txs, today) {
    const m = byMonth(txs);
    let months = Object.keys(m).sort();
    const cur = (today || new Date().toISOString().slice(0, 10)).slice(0, 7);
    if (months.length > 1 && months[months.length - 1] === cur) months = months.slice(0, -1); // 当月未过完,不参与均值
    const n = months.length;
    const res = { months: n, cats: {}, income: 0, expense: 0 };
    if (!n) return res;
    for (const c of CATS) {
      const vals = months.map(k => m[k].cats[c.id] || 0).sort((a, b) => a - b);
      const use = (n >= 6 && !c.fixed) ? vals.slice(0, -1) : vals;
      const avg = use.reduce((a, b) => a + b, 0) / use.length;
      res.cats[c.id] = round10(c.fixed ? avg : avg * 1.1); // 可变支出留 10% 缓冲,固定支出按原额
    }
    res.income = months.reduce((a, k) => a + m[k].in, 0) / n;
    res.expense = months.reduce((a, k) => a + m[k].out, 0) / n;
    res.rawAvg = {};
    for (const c of CATS) res.rawAvg[c.id] = months.reduce((a, k) => a + (m[k].cats[c.id] || 0), 0) / n;
    return res;
  }

  function daysIn(ym) { const [y, mo] = ym.split('-').map(Number); return new Date(y, mo, 0).getDate(); }

  // 消费计划:本月每个分类剩多少、每天能花多少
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
      const status = b === 0 ? 'none' : ratio > 1 ? 'over' : ratio > 0.8 ? 'warn' : 'ok';
      return { id: c.id, budget: b, spent: s, remain: b - s, ratio, status, perDay: dayNow >= dim ? 0 : Math.max(0, (b - s)) / left };
    });
    const tb = rows.reduce((a, r) => a + r.budget, 0), ts = m.out || 0;
    return { rows, totalBudget: tb, totalSpent: ts, remain: tb - ts, perDay: dayNow >= dim ? 0 : Math.max(0, tb - ts) / left, daysLeft: dayNow >= dim ? 0 : left, dim, dayNow };
  }

  // 存款计划
  function savePlan(sg, budgets, goals) {
    const totalBudget = Object.values(budgets).reduce((a, b) => a + b, 0);
    const capacity = sg.income - totalBudget; // 按预算花,每月能存多少
    const history = sg.income - sg.expense;   // 历史平均结余
    const emergency = sg.expense * 6;
    const gs = (goals || []).map(g => {
      const need = Math.max(0, g.target - (g.saved || 0));
      const monthly = g.months > 0 ? need / g.months : need;
      return { ...g, need, monthly };
    });
    const goalTotal = gs.reduce((a, g) => a + g.monthly, 0);
    return { totalBudget, capacity, history, emergency, goals: gs, goalTotal, feasible: capacity >= goalTotal };
  }

  G.Logic = { CATS, IN_CATS, CAT_ICON, guessCat, applyCats, byMonth, suggest, spendPlan, savePlan, daysIn };
})(globalThis);
