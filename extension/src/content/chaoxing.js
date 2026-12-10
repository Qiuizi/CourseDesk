/* content/chaoxing.js —— 学习通 / 超星页面采集
   - 进行中的签到（活动列表里的「签到」活动）
   - 待签到记录
   - 作业（待做）
   同样只读已渲染 DOM，宽松选择器 + fieldCount 上报。
*/
(() => {
  'use strict';
  const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');

  function collectItems() {
    const items = [];

    // 学习通活动/签到：活动面板里常见的 li、.activeItem
    document.querySelectorAll('[class*="active"], [class*="qiandao"], [class*="sign"], li.item').forEach((n, i) => {
      const raw = text(n);
      if (!/签到/.test(raw)) return;
      const isOngoing = /进行中|待签到|马上签到|正在签到|去签到/.test(raw);
      if (!isOngoing) return;
      const title = text(n.querySelector('[class*="title"], .name, h3, h4')) || '课堂签到';

      // 区分签到方式：二维码 / 拍照 / 人脸 只提醒去现场操作，不尝试识别
      const isQr = /二维码|扫码/.test(raw);
      const isPhoto = /拍照|拍摄/.test(raw);
      const isFace = /人脸|面部识别/.test(raw);
      const onsite = isQr || isPhoto || isFace;

      items.push({
        id: `cx-sign-${i}-${title.slice(0, 12)}`,
        kind: 'sign',
        level: 'warn',
        title: onsite ? `${title}（需现场）` : title,
        subtitle: isQr
          ? '二维码签到 · 手机扫码，工具不代扫'
          : isPhoto
            ? '拍照签到 · 请在 App 内拍照'
            : isFace
              ? '人脸签到 · 请本人现场完成'
              : text(n.querySelector('[class*="time"], .desc, [class*="status"]')) || '待签到',
        tag: onsite ? '去现场' : '去签到',
        onsite,
      });
    });

    // 作业
    document.querySelectorAll('[class*="homework"], [class*="work-item"], [class*="task"]').forEach((n, i) => {
      const title = text(n.querySelector('[class*="title"], .name, h3, h4'));
      if (!title) return;
      if (!/未交|待做|待完成|待提交|截止/.test(text(n))) return;
      items.push({
        id: `cx-hw-${i}-${title.slice(0, 12)}`,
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
    if (msg.type === 'collect' && msg.platform === 'chaoxing') {
      try {
        const items = collectItems();
        const fieldCount = items.length ? Object.keys(items[0]).length : 0;
        sendResponse({ ok: true, platform: 'chaoxing', items, fieldCount });
      } catch (e) {
        sendResponse({ ok: false, reason: String(e) });
      }
    }
    return true;
  });
})();
