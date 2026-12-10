/* ==========================================================================
   background.js (MV3 service worker)
   职责：定时唤醒 → 让 content script 抓当前页面状态 → 汇总快照 →
         存 chrome.storage.local → 有新签到/接口变更时发通知。
   插件版不直接跨域请求接口（用登录态页面本身的数据），因此比桌面版更稳、不碰 cookie。
   ========================================================================== */

const POLL_ALARM = 'coursedesk-poll';
const SNAP_KEY = 'cd_snapshot';
const DRIFT_KEY = 'cd_drift';

/* 平台页匹配 */
const PLATFORM_URL = {
  yuketang: /yuketang\.cn/,
  chaoxing: /chaoxing\.com/,
};

async function ensureAlarm() {
  const { pollMinutes = 1 } = await chrome.storage.local.get('pollMinutes');
  await chrome.alarms.create(POLL_ALARM, { periodInMinutes: Math.max(1, pollMinutes) });
}

chrome.runtime.onInstalled.addListener(ensureAlarm);
chrome.runtime.onStartup.addListener(ensureAlarm);

/* 找到一个已打开的平台标签页并投递采集指令 */
async function queryTab(platform) {
  const re = PLATFORM_URL[platform];
  const tabs = await chrome.tabs.query({});
  const tab = tabs.find((t) => t.url && re.test(t.url));
  if (!tab) return { ok: false, reason: 'no-tab' };
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: 'collect', platform });
    return res || { ok: false, reason: 'empty' };
  } catch (e) {
    return { ok: false, reason: String(e) };
  }
}

/* 汇总一次快照 */
async function poll() {
  const results = {};
  for (const p of Object.keys(PLATFORM_URL)) {
    results[p] = await queryTab(p);
  }
  const prev = (await chrome.storage.local.get(SNAP_KEY))[SNAP_KEY];
  const snap = buildSnapshot(results, prev);
  await chrome.storage.local.set({ [SNAP_KEY]: snap });
  await detectDrift(results);
  await notifyChanges(results, prev);
  await handleBadge(results);
  return snap;
}

function buildSnapshot(results, prev) {
  const today = [];
  const todo = [];
  const platforms = [];
  let signingCount = 0;

  for (const [p, r] of Object.entries(results)) {
    const name = p === 'yuketang' ? '雨课堂' : '学习通';
    const ok = r && r.ok;
    platforms.push({
      platform: p,
      ok,
      consecutiveFailures: ok ? 0 : ((prev?.platforms.find((x) => x.platform === p)?.consecutiveFailures || 0) + 1),
      lastError: ok ? undefined : r?.reason,
    });
    if (!ok) continue;

    for (const item of r.items || []) {
      const row = { ...item, platform: p };
      if (item.kind === 'sign') {
        signingCount++;
        todo.push(row);
      } else if (item.kind === 'lesson') {
        today.push(row);
      } else if (item.kind === 'homework') {
        todo.push(row);
      }
    }
  }
  return {
    connected: platforms.some((p) => p.ok),
    today,
    todo,
    platforms,
    signingCount,
    lastPollAt: Date.now(),
  };
}

/* 接口结构漂移检测：content 上报的 fieldCount 与基线比较 */
async function detectDrift(results) {
  const { [DRIFT_KEY]: base = {} } = await chrome.storage.local.get(DRIFT_KEY);
  const next = { ...base };
  let drifted = false;
  for (const [p, r] of Object.entries(results)) {
    if (!r || !r.ok || typeof r.fieldCount !== 'number') continue;
    if (base[p] == null) next[p] = r.fieldCount;
    else if (base[p] !== r.fieldCount) {
      drifted = true;
      notify('接口结构可能变了', `${p === 'yuketang' ? '雨课堂' : '学习通'}字段数 ${base[p]} → ${r.fieldCount}，点开检查。`);
      next[p] = r.fieldCount;
    }
  }
  await chrome.storage.local.set({ [DRIFT_KEY]: next });
  if (drifted) await chrome.storage.local.set({ cd_driftAt: Date.now() });
}

/* 新签到提醒：对比上次快照里的签名列表 */
async function notifyChanges(results, prev) {
  const prevSignIds = new Set((prev?.todo || []).filter((t) => t.kind === 'sign').map((t) => t.id));
  for (const [p, r] of Object.entries(results)) {
    if (!r || !r.ok) continue;
    for (const item of r.items || []) {
      if (item.kind === 'sign' && !prevSignIds.has(item.id)) {
        const sub = item.subtitle ? ' · ' + item.subtitle : '';
        if (item.onsite) {
          notify('需要现场完成的签到', `${item.title}${sub}`, true);
        } else {
          notify('检测到签到', `${item.title}${sub}`, true);
        }
      }
    }
  }
}

let lastNotified = {};
function notify(title, body, urgent = false) {
  const key = title + body;
  const now = Date.now();
  if (lastNotified[key] && now - lastNotified[key] < 3 * 60_000) return;
  lastNotified[key] = now;
  const id = 'cd-' + now;
  chrome.notifications.create(id, {
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icons/icon-128.png'),
    title,
    message: body,
    priority: urgent ? 2 : 0,
  });
}

async function handleBadge(results) {
  const anyFail = Object.values(results).some((r) => !r || !r.ok);
  const snap = (await chrome.storage.local.get(SNAP_KEY))[SNAP_KEY];
  if (snap?.signingCount > 0) {
    chrome.action.setBadgeText({ text: String(snap.signingCount) });
    chrome.action.setBadgeBackgroundColor({ color: '#a05a00' });
  } else if (anyFail) {
    chrome.action.setBadgeText({ text: '!' });
    chrome.action.setBadgeBackgroundColor({ color: '#b42318' });
  } else {
    chrome.action.setBadgeText({ text: '' });
  }
}

chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === POLL_ALARM) poll();
});

/* 消息接口：popup / options 调用 */
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'getSnapshot') {
    chrome.storage.local.get(SNAP_KEY).then((o) => sendResponse(o[SNAP_KEY] || null));
    return true;
  }
  if (msg.type === 'forcePoll') {
    poll().then((s) => sendResponse(s));
    return true;
  }
  if (msg.type === 'contentReport') {
    // content script 主动上报（页面数据变化时）
    sendResponse({ ok: true });
    return true;
  }
  return false;
});
