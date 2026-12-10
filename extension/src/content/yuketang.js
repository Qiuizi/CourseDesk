/* content/yuketang.js —— 雨课堂页面采集
   思路：不跨域、不碰 cookie，直接读当前已登录页面 DOM 上渲染出来的卡片：
   - 进行中的课（进行中/正在上课卡片）
   - 待签到（课堂签到提示）
   - 作业（待完成/临近截止）
   字段选择尽量宽松（多个候选选择器），接口小改也能兜住；同时上报 fieldCount 供漂移检测。
*/
(() => {
  'use strict';
  const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
  const pick = (selectors) => {
    for (const s of selectors) {
      const el = document.querySelector(s);
      if (el) return el;
    }
    return null;
  };

  function collectItems() {
    const items = [];

    // 在课卡片
    const lessonCards = document.querySelectorAll(
      '[class*="lesson"], [class*="course-card"], [class*="onLesson"], .live-item',
    );
    lessonCards.forEach((card, i) => {
      const title = text(pick.call(card, ['.title', '[class*="title"]', '.name'])) || text(card.querySelector('h3, h4'));
      if (!title) return;
      const statusRaw = text(card);
      const isLive = /进行中|正在上课|上课中|直播中/.test(statusRaw);
      if (!isLive) return;
      items.push({
        id: `yt-lesson-${i}-${title.slice(0, 12)}`,
        kind: 'lesson',
        level: 'ok',
        title,
        subtitle: text(card.querySelector('[class*="time"], [class*="room"], .desc')) || '进行中',
        tag: '在课',
      });
    });

    // 签到
    const signNodes = document.querySelectorAll('[class*="sign"], [class*="qiandao"], .checkin, .rollcall');
    signNodes.forEach((n, i) => {
      const raw = text(n);
      if (!/签到|签到码|请签到/.test(raw)) return;
      items.push({
        id: `yt-sign-${i}-${raw.slice(0, 12)}`,
        kind: 'sign',
        level: 'warn',
        title: '课堂签到',
        subtitle: text(n.querySelector('[class*="title"], .name')) || raw.slice(0, 30),
        tag: '去签到',
      });
    });

    // 作业
    document.querySelectorAll('[class*="homework"], [class*="assignment"], [class*="task-item"]').forEach((n, i) => {
      const title = text(n.querySelector('[class*="title"], .name, h3, h4'));
      if (!title) return;
      if (!/未提交|待完成|待提交|截止/.test(text(n))) return;
      items.push({
        id: `yt-hw-${i}-${title.slice(0, 12)}`,
        kind: 'homework',
        level: 'ok',
        title,
        subtitle: text(n.querySelector('[class*="time"], [class*="deadline"], .desc')) || '待完成',
        tag: '作业',
      });
    });

    return items;
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === 'collect' && msg.platform === 'yuketang') {
      try {
        const items = collectItems();
        const fieldCount = items.length ? Object.keys(items[0]).length : 0;
        sendResponse({ ok: true, platform: 'yuketang', items, fieldCount });
      } catch (e) {
        sendResponse({ ok: false, reason: String(e) });
      }
    }
    return true;
  });
})();
