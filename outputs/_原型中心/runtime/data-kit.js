/* Proto Data Kit — deterministic realistic Chinese business data helpers */
(function (root) {
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashSeed(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  const NAMES = [
    '林致远', '沈清澜', '周明辉', '许嘉宁', '顾承泽', '宋知微', '陈启明', '韩书瑶',
    '梁景行', '苏晚晴', '郑文博', '何思齐', '唐修远', '吴悠然', '谢云帆', '陆安琪',
    '马骁勇', '邓欣怡', '曹景澄', '冯予安', '叶星辰', '蒋若琳', '杜泽宇', '方景然'
  ];

  const DEPTS = [
    '法律合规部', '供应链管理部', '财务管理部', '工程建设部',
    '经营管理部', '综合管理部', '人力资源部', '设备管理部'
  ];

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function formatDate(d) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function formatDateTime(d) {
    return `${formatDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function createKit(seedKey = 'default', refDateStr = '2026-12-14') {
    const rng = mulberry32(hashSeed(String(seedKey)));
    const refTs = new Date(refDateStr + 'T10:00:00Z').getTime();
    const DAY = 86400000;

    return {
      rand: () => rng(),
      int: (min, max) => Math.floor(rng() * (max - min + 1)) + min,
      pick: (arr) => arr[Math.floor(rng() * arr.length)],
      pickN(arr, n) {
        const copy = arr.slice();
        const out = [];
        while (out.length < n && copy.length) {
          const idx = Math.floor(rng() * copy.length);
          out.push(copy.splice(idx, 1)[0]);
        }
        return out;
      },
      person: () => NAMES[Math.floor(rng() * NAMES.length)],
      dept: () => DEPTS[Math.floor(rng() * DEPTS.length)],
      dateDaysAgo(days) {
        const d = new Date(refTs - days * DAY);
        return formatDate(d);
      },
      dateTimeDaysAgo(days) {
        const d = new Date(refTs - days * DAY - Math.floor(rng() * 8 * 3600000));
        return formatDateTime(d);
      },
      /** Spread N items across [minDaysAgo, maxDaysAgo] so longterm spans >= 180d */
      spreadDate(index, total, minDaysAgo, maxDaysAgo) {
        if (total <= 1) return formatDate(new Date(refTs - minDaysAgo * DAY));
        const ratio = index / (total - 1);
        const days = Math.round(minDaysAgo + ratio * (maxDaysAgo - minDaysAgo));
        return formatDate(new Date(refTs - days * DAY));
      },
      NAMES,
      DEPTS,
    };
  }

  root.ProtoDataKit = { createKit, NAMES, DEPTS };
})(typeof window !== 'undefined' ? window : globalThis);
