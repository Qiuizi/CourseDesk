import type { ReactNode } from 'react';

/**
 * 启动页（v1.0）：只有一套界面，不再区分模式。
 * 品牌方块旋转，下面是标题、说明、进度条和百分比。
 */
export function LoadingScreen({
  progress,
  title,
  hint,
  maximum = 100,
}: {
  progress: number;
  title: string;
  hint: string;
  maximum?: number;
}): ReactNode {
  return (
    <div className="mode-veil mode-veil--simple is-in" role="status" aria-label={title} aria-busy>
      <div className="mode-veil__card">
        <div className="mode-veil__brand">
          <span className="loading-mark" aria-hidden />
          CourseDesk
        </div>
        <div className="mode-veil__title">{title}</div>
        <div className="mode-veil__hint">{hint}</div>
        <div
          className="mode-veil__bar"
          role="progressbar"
          aria-label="加载进度"
          aria-valuemin={1}
          aria-valuemax={maximum}
          aria-valuenow={progress}
        >
          <span style={{ width: `${progress}%` }} />
        </div>
        <div className="mode-veil__meta">
          <span>请稍候</span>
          <span>{progress}%</span>
        </div>
      </div>
    </div>
  );
}
