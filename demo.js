/* 示例数据生成器(纯虚构,仅用于预览界面) */
(function (G) {
  'use strict';
  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  function make(year) {
    const r = rng(20260101), out = [];
    const p = n => String(n).padStart(2, '0');
    let k = 0;
    const add = (m, d, amt, dir, party, item, src, cat) => {
      out.push({
        id: 'demo:' + (k++), src, date: `${year}-${p(m)}-${p(d)}`, time: `${p(8 + Math.floor(r() * 13))}:${p(Math.floor(r() * 60))}`,
        amt: Math.round(amt * 100) / 100, dir, party, item, type: '', method: '', note: '', skip: '', cat: cat || '', demo: true,
      });
    };
    const pick = a => a[Math.floor(r() * a.length)];
    for (let m = 1; m <= 12; m++) {
      add(m, 10, 18500, 'in', '某某科技有限公司', '工资代发', 'boc', '工资');
      if (m % 3 === 0) add(m, 20, 300 + r() * 400, 'in', '基金收益', '理财收益', 'ali', '理财');
      add(m, 1, 4200, 'out', '房东', '房租', 'wx', '居住通讯');
      add(m, 5, 128, 'out', '中国移动', '话费', 'ali', '居住通讯');
      add(m, 8, 150 + r() * 80, 'out', '国家电网', '电费', 'ali', '居住通讯');
      for (let i = 0; i < 38; i++) add(m, 1 + Math.floor(r() * 28), 12 + r() * 60, 'out', pick(['瑞幸咖啡', '美团外卖', '麦当劳', '楼下面馆', '盒马鲜生', '喜茶']), '餐饮', pick(['wx', 'ali']));
      for (let i = 0; i < 14; i++) add(m, 1 + Math.floor(r() * 28), 4 + r() * 30, 'out', pick(['滴滴出行', '地铁', '哈啰单车']), '出行', pick(['wx', 'ali']));
      for (let i = 0; i < 5; i++) add(m, 1 + Math.floor(r() * 28), 40 + r() * 400, 'out', pick(['淘宝', '京东', '拼多多', '优衣库']), '购物', 'ali');
      for (let i = 0; i < 3; i++) add(m, 1 + Math.floor(r() * 28), 20 + r() * 120, 'out', pick(['猫眼电影', '腾讯视频会员', 'Steam']), '娱乐', pick(['wx', 'ali']));
      if (r() < 0.4) add(m, 1 + Math.floor(r() * 28), 60 + r() * 300, 'out', '社区医院', '药费', 'wx');
      if (r() < 0.5) add(m, 1 + Math.floor(r() * 28), 200 + r() * 600, 'out', '朋友', '红包转账', 'wx');
      add(m, 15, 1500, 'out', '中国农业银行', '房贷转账', 'boc');
      add(m, 12, 2200, 'out', '某某少儿培训', '课外培训费', 'wx');
      if (m % 3 === 1) add(m, 6, 600, 'out', '某某物业', '物业费', 'ali');
      if (m === 3) add(m, 8, 18000, 'out', '某某人寿保险', '年缴保费', 'boc');
      if (m % 4 === 0) add(m, 18, 3000, 'out', '家人', '转账', 'boc');
      if (m === 5 || m === 10) add(m, 3, 2400 + r() * 1800, 'out', '携程旅行', '机票酒店', 'ali');
    }
    return out;
  }
  G.Demo = { make };
})(globalThis);
