/* popup.js —— 读取 background 汇总的快照并渲染 */
const $ = (id) => document.getElementById(id);

const dotClass = (level) => (level === 'error' ? 'err' : level === 'warn' ? 'warn' : 'ok');

function fmtDate(d = new Date()) {
  const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
  return `${d.getMonth() + 1}月${d.getDate()}日 · ${wd}`;
}

function renderToday(list) {
  const box = $('todayRows');
  if (!list || !list.length) {
    box.innerHTML = '<div class="empty">今天没有在课或需要盯的事，安心。</div>';
    return;
  }
  box.innerHTML = list
    .map(
      (it) => `
      <div class="row">
        <span class="row__dot row__dot--${dotClass(it.level)}"></span>
        <div class="row__main">
          <p class="row__k">${it.title}</p>
          <p class="row__s">${it.subtitle || ''}</p>
        </div>
        ${it.tag ? `<span class="row__tag ${it.level === 'warn' || it.onsite ? 'row__tag--warn' : ''}">${it.tag}</span>` : ''}
      </div>`,
    )
    .join('');
}

function renderTodo(list) {
  const box = $('todoRows');
  if (!list || !list.length) {
    box.innerHTML = '<div class="empty">没有待签到或临近的作业。</div>';
    return;
  }
  box.innerHTML = list
    .map(
      (it) => `
      <div class="row">
        <span class="row__dot row__dot--${dotClass(it.level)}"></span>
        <div class="row__main">
          <p class="row__k">${it.title}</p>
          <p class="row__s">${it.subtitle || ''}</p>
        </div>
        ${it.tag ? `<span class="row__tag ${it.level === 'warn' || it.onsite ? 'row__tag--warn' : ''}">${it.tag}</span>` : ''}
      </div>`,
    )
    .join('');
}

/* 从未连接的引导 */
function renderDisconnected() {
  $('todayRows').innerHTML =
    '<div class="empty">先在<strong>设置</strong>里登录雨课堂 / 学习通，这里就会显示今天的课。</div>';
  $('todoRows').innerHTML = '<div class="empty">未连接</div>';
  setIdle('未连接', 'warn');
}

function setIdle(text, state) {
  $('idleText').textContent = text;
  const el = $('islandIdle');
  el.classList.remove('is-warn', 'is-err');
  if (state === 'warn') el.classList.add('is-warn');
  if (state === 'err') el.classList.add('is-err');
}

async function load() {
  $('todayDate').textContent = fmtDate();
  let snap;
  try {
    snap = await chrome.runtime.sendMessage({ type: 'getSnapshot' });
  } catch {
    snap = null;
  }
  if (!snap || !snap.connected) {
    renderDisconnected();
    return;
  }
  renderToday(snap.today);
  renderTodo(snap.todo);

  const errs = (snap.platforms || []).filter((p) => p.consecutiveFailures >= 2);
  if (errs.length) {
    setIdle(`${errs.length} 个平台连接异常`, 'err');
  } else if (snap.signingCount > 0) {
    setIdle(`${snap.signingCount} 个待签到`, 'warn');
  } else {
    setIdle('监控中', 'ok');
  }
  $('statusLine').textContent = `最近检查 ${snap.lastPollAt ? new Date(snap.lastPollAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : '—'}`;
}

$('openOptions').addEventListener('click', () => chrome.runtime.openOptionsPage());
$('refresh').addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'forcePoll' }).catch(() => {});
  load();
});

load();
