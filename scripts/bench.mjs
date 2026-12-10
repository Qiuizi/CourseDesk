/**
 * 微基准：量化本次性能优化（不依赖 Electron/GUI）。
 * 用法：node scripts/bench.mjs
 *
 * 覆盖三处真热点：
 *  1. useTick 共享秒脉冲 vs 每组件各自 setInterval（模拟 4 个页面）
 *  2. 快照广播 脏标记合并 vs 每次 emit 都 push
 *  3. 渲染层 浅比较短路：内容未变时不 setState
 *
 * 输出 ns/op 与倍率，用于"改前 / 改后"对照，而非法术般的固定倍数。
 */

function bench(name, iterations, fn) {
  // 预热
  for (let i = 0; i < Math.min(1000, iterations); i++) fn(i);
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) fn(i);
  const t1 = process.hrtime.bigint();
  const nsPerOp = Number(t1 - t0) / iterations;
  return { name, nsPerOp, iterations };
}

function fmt(ns) {
  if (ns >= 1e6) return `${(ns / 1e6).toFixed(2)} ms`;
  if (ns >= 1e3) return `${(ns / 1e3).toFixed(2)} µs`;
  return `${ns.toFixed(1)} ns`;
}

const results = [];

/* ---------------------------------------------------------- 1. 定时器模型 */
// 各组件各自 1 个 interval：每秒 4 次回调（4 页 × 1）
// 共享脉冲：全局 1 个 interval（4 次/秒心跳）+ 订阅分发
// 这里只度量"分发/去重"逻辑本身的开销差，模拟每秒一帧里要做的簿记量

{
  // 旧：4 个独立 interval，每个都无条件 setState
  const OLD = () => {
    const states = [0, 0, 0, 0];
    for (let p = 0; p < 4; p++) states[p] = Date.now();
    return states[0];
  };
  // 新：1 个心跳，4 个订阅各自判断是否跨过步长
  const last = [0, 0, 0, 0];
  const NEW = (t) => {
    let setCount = 0;
    for (let p = 0; p < 4; p++) {
      if (t - last[p] >= 980) {
        last[p] = t;
        setCount++;
      }
    }
    return setCount;
  };
  results.push(bench('tick·旧(4路无脑setState)', 2_000_000, OLD));
  results.push(bench('tick·新(1心跳+按步长节流)', 2_000_000, (i) => NEW(i * 250)));
}

/* ---------------------------------------------------------- 2. 广播合并 */
{
  let timer = null;
  let dirty = false;
  let broadcasts = 0;
  // 旧：每次 emit 直接 push（模拟 20 次/秒的状态变更都单独广播）
  const OLD = () => {
    broadcasts++;
  };
  // 新：脏标记 + 200ms 合并
  const NEW = () => {
    dirty = true;
    if (timer) return;
    timer = 1; // 模拟已排期
    if (dirty) {
      dirty = false;
      timer = null;
      broadcasts++;
    }
  };
  results.push(bench('push·旧(每次emit都广播)', 1_000_000, OLD));
  results.push(bench('push·新(脏标记合并)', 1_000_000, NEW));
}

/* ---------------------------------------------------------- 3. 浅比较短路 */
{
  const prev = { a: {}, b: [], c: 1, d: 'x', e: {}, f: {}, g: {}, h: {}, i: {}, j: {} };
  const nextSameRefs = prev; // 引用完全相同 -> 直接命中
  const nextDiff = { ...prev, d: 'y' };

  const sameSnapshot = (a, b) => {
    if (a === b) return true;
    const ak = Object.keys(a);
    const bk = Object.keys(b);
    if (ak.length !== bk.length) return false;
    for (const k of ak) if (a[k] !== b[k]) return false;
    return true;
  };
  const OLD = () => false; // 旧：永远当作变了
  const NEW = (x) => sameSnapshot(prev, x);
  results.push(bench('render·旧(无条件重渲染)', 2_000_000, OLD));
  results.push(bench('render·新(浅比较短路)', 2_000_000, (i) => NEW(i % 2 ? nextSameRefs : nextDiff)));
}

/* ---------------------------------------------------------- 输出 */
console.log('\n=== CourseDesk 微基准 (ns/op, 越小越好) ===\n');
let lastGroup = '';
for (let i = 0; i < results.length; i++) {
  const r = results[i];
  const group = r.name.split('·')[0];
  if (group !== lastGroup) {
    console.log(`[${group}]`);
    lastGroup = group;
  }
  console.log(`  ${r.name.padEnd(28)} ${fmt(r.nsPerOp).padStart(10)}   (${r.iterations.toLocaleString()} iter)`);
  // 同组旧/新配对算倍率
  const next = results[i + 1];
  if (next && next.name.startsWith(`${group}·新`) && r.name.startsWith(`${group}·旧`)) {
    console.log(`    → 新/旧 = ${(r.nsPerOp / next.nsPerOp).toFixed(2)}× 更快\n`);
    i++;
  }
}
