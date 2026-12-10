import type { ReactNode } from 'react';

/**
 * 窗口控制按钮 —— 统一「红绿灯」三圆点（关闭 / 最小化 / 最大化），
 * 参考 macOS 与 Linear、Raycast 等高分桌面应用的标题栏观感。
 * 三色圆点在 hover 时才显出内部图标，平时只留色点，克制不喧宾夺主。
 */
export function WindowControls(): ReactNode {
  const api = window.coursedesk;

  return (
    <div className="win-ctl" aria-label="窗口控制">
      <button
        type="button"
        className="win-ctl__dot win-ctl__dot--close"
        title="关闭（收进托盘）"
        aria-label="关闭窗口"
        onClick={() => void api?.closeWindow()}
      >
        <svg viewBox="0 0 12 12" aria-hidden><path d="M3.4 3.4l5.2 5.2M8.6 3.4l-5.2 5.2" /></svg>
      </button>
      <button
        type="button"
        className="win-ctl__dot win-ctl__dot--min"
        title="最小化"
        aria-label="最小化"
        onClick={() => void api?.minimize()}
      >
        <svg viewBox="0 0 12 12" aria-hidden><path d="M3 6h6" /></svg>
      </button>
      <button
        type="button"
        className="win-ctl__dot win-ctl__dot--max"
        title="最大化 / 还原"
        aria-label="最大化或还原"
        onClick={() => void api?.toggleMaximize()}
      >
        <svg viewBox="0 0 12 12" aria-hidden><path d="M4 4h4v4H4z" /></svg>
      </button>
    </div>
  );
}
