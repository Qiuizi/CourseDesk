import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ClassEvent } from '@shared/types';

/**
 * 灵动岛式通知胶囊（借鉴 Apple Dynamic Island）。
 *
 * 平时收缩成一条细胶囊，只显示「监控中 · N 门在课」；
 * 当有新签到 / 开课 / 接口漂移等需要看一眼的事件时，平滑展开成一张小卡，
 * 停留约 5 秒后自动收起——这是 v1.1 顶栏的"记忆点"，也补上了
 * 「窗口在前台时也能看到及时通知」的缺口（窗口在后台才走系统 Toast）。
 *
 * 数据源：直接吃 snap.events 里最新一条 warn / error / sign / lesson 事件。
 * 用 event.id 作为"是否是新事件"的判据，避免同一条反复展开。
 */

type IslandTone = 'info' | 'warn' | 'err';

export interface IslandProps {
  /** 全量事件（取最新一条高优先事件） */
  events: ClassEvent[];
  /** 监控中 · N 门在课（收缩态显示的一句话） */
  idleText: string;
  /** 点「去看看」 */
  onOpen: (event: ClassEvent) => void;
}

const PEEK_MS = 5200;
/** 只有这些 kind / level 才值得打断收缩态去展开 */
function isWorthy(e: ClassEvent): boolean {
  if (e.level === 'error' || e.level === 'warn') return true;
  return e.kind === 'sign' || e.kind === 'lesson' || e.kind === 'homework';
}
function toneOf(e: ClassEvent): IslandTone {
  if (e.level === 'error') return 'err';
  if (e.level === 'warn') return 'warn';
  return 'info';
}
function relTime(at: number, now: number): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return `${s} 秒前`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} 分钟前`;
  return `${Math.round(m / 60)} 小时前`;
}

export function Island({ events, idleText, onOpen }: IslandProps): ReactNode {
  const latest = events[events.length - 1];
  const [shown, setShown] = useState<ClassEvent | null>(null);
  const [expanded, setExpanded] = useState(false);
  const lastId = useRef<string>('');
  const timer = useRef<number>(0);

  // 首帧轻微延迟，避免整页加载时立刻弹
  useEffect(() => {
    if (!latest || !isWorthy(latest)) return;
    if (latest.id === lastId.current) return;
    // 事件太旧（超过 2 分钟）不打扰
    if (Date.now() - latest.at > 120_000) return;
    lastId.current = latest.id;
    setShown(latest);
    // 先收缩态切到新事件，再展开
    setExpanded(false);
    const t = window.setTimeout(() => setExpanded(true), 260);
    return () => window.clearTimeout(t);
  }, [latest]);

  // 展开后自动收起
  useEffect(() => {
    if (!expanded) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setExpanded(false), PEEK_MS);
    return () => window.clearTimeout(timer.current);
  }, [expanded, shown]);

  const now = Date.now();
  const tone = shown ? toneOf(shown) : 'info';

  return (
    <div
      className={`e-island${expanded ? ' is-open' : ''}${shown ? ` is-${tone}` : ''}`}
      aria-live="polite"
    >
      {!expanded && (
        <button
          type="button"
          className="e-island__idle"
          onClick={() => shown && setExpanded(true)}
          title={shown ? shown.title : idleText}
        >
          <span className="e-island__beacon" aria-hidden />
          <span className="e-island__idle-text">{idleText}</span>
        </button>
      )}

      {expanded && shown && (
        <div className="e-island__card">
          <span className={`e-island__icon e-island__icon--${tone}`} aria-hidden>
            {tone === 'err' ? '!' : tone === 'warn' ? '!' : '+'}
          </span>
          <div className="e-island__body">
            <div className="e-island__title">
              {shown.title}
              <span className="e-island__time">{relTime(shown.at, now)}</span>
            </div>
            {shown.detail && <div className="e-island__detail">{shown.detail}</div>}
          </div>
          <div className="e-island__actions">
            <button type="button" className="e-island__go" onClick={() => onOpen(shown)}>
              去看看
            </button>
            <button
              type="button"
              className="e-island__close"
              aria-label="收起"
              onClick={() => setExpanded(false)}
            >
              ×
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
