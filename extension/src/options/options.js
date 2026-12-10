/* options.js */
const $ = (id) => document.getElementById(id);

async function loadSettings() {
  const s = await chrome.storage.local.get(['pollMinutes', 'notifOn']);
  $('pollMinutes').value = String(s.pollMinutes || 1);
  $('notifOn').checked = s.notifOn !== false;
}

$('pollMinutes').addEventListener('change', async (e) => {
  const v = Number(e.target.value);
  await chrome.storage.local.set({ pollMinutes: v });
  await chrome.alarms?.create?.('coursedesk-poll', { periodInMinutes: Math.max(1, v) }).catch(() => {});
});

$('notifOn').addEventListener('change', async (e) => {
  await chrome.storage.local.set({ notifOn: e.target.checked });
});

function row(k, s, level, tag) {
  return `
    <div class="row">
      <span class="row__dot row__dot--${level}"></span>
      <div class="row__main"><p class="row__k">${k}</p><p class="row__s">${s}</p></div>
      ${tag ? `<span class="row__tag">${tag}</span>` : ''}
    </div>`;
}

async function loadStatus() {
  const snap = (await chrome.storage.local.get('cd_snapshot')).cd_snapshot;
  const box = $('statusRows');
  if (!snap || !snap.platforms?.length) {
    box.innerHTML = '<div class="empty">还没有采集到数据，请打开并登录雨课堂或学习通页面。</div>';
  } else {
    box.innerHTML = snap.platforms
      .map((p) => {
        const name = p.platform === 'yuketang' ? '雨课堂' : '学习通';
        const level = p.ok ? 'ok' : p.consecutiveFailures >= 2 ? 'err' : 'warn';
        const s = p.ok ? '已连接，正常采集' : `未连接 / 采集失败${p.lastError ? '：' + p.lastError : ''}`;
        return row(name, s, level, p.ok ? '正常' : '异常');
      })
      .join('');
  }

  const drift = (await chrome.storage.local.get('cd_drift')).cd_drift || {};
  const dbox = $('driftRows');
  const keys = Object.keys(drift);
  if (!keys.length) {
    dbox.innerHTML = '<div class="empty">尚无基线，采集到数据后会自动记录字段数。</div>';
  } else {
    dbox.innerHTML = keys
      .map((k) => {
        const name = k === 'yuketang' ? '雨课堂' : '学习通';
        return row(name, `当前字段数 ${drift[k]}`, 'ok', '已记录');
      })
      .join('');
  }
}

loadSettings();
loadStatus();
