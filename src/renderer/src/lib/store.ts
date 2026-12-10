import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppSnapshot } from '@shared/types';
import { toast } from './toast';

const FALLBACK: AppSnapshot = {
  version: '—',
  startedAt: Date.now(),
  settings: {
    yuketang: {
      host: 'www.yuketang.cn',
      pollIntervalSec: 20,
      notifyOnLesson: true,
      autoEnterClass: false,
      checkinSource: 5,
      checkinMode: 'both',
      answerPolicy: 'off',
      videoHeartbeat: false,
      video: { speed: 2, tickSec: 10, autoStart: false },
      homeworkWatch: true,
    },
    chaoxing: {
      pollIntervalSec: 30,
      autoSign: false,
      notifyOnNewActive: true,
      location: { latitude: '30.5560', longitude: '103.9890', address: '校园默认位置' },
      signTypes: { normal: true, location: true, gesture: true, code: true },
      courseScanLimit: 8,
    },
    ai: { enabled: false, baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat', temperature: 0.2, timeoutSec: 40 },
    notify: { system: true, sound: false, quietHours: { enabled: false, from: 23, to: 7 }, minLevel: 'all', wecom: { enabled: false, pushOn: 'signin' } },
    ui: { accent: 'lime', density: 'comfortable' },
    drift: { enabled: true, intervalHours: 6, notify: true },
    behavior: { closeToTray: true, launchAtLogin: false, notifyWhenHidden: true },
    startMinimized: false,
  },
  yuketang: {
    auth: { logged: false },
    courses: [],
    onLesson: [],
    lesson: null,
    homework: [],
    monitor: { running: false, pollCount: 0 },
    videoFarm: {
      status: 'idle',
      speed: 2,
      tickSec: 10,
      items: [],
      currentIndex: 0,
      autoStarted: false,
    },
  },
  chaoxing: {
    auth: { logged: false },
    courses: [],
    actives: [],
    signs: [],
    homework: [],
    monitor: { running: false, pollCount: 0 },
  },
  events: [],
  health: { yuketang: { ok: true, notes: [] }, chaoxing: { ok: true, notes: [] } },
  drift: { enabled: true, intervalHours: 6, running: false, results: [], unknownOps: {}, hasDrift: false },
  update: { status: 'idle' },
  busy: {},
};

export type Call = <T>(fn: (api: Window['coursedesk']) => Promise<T>) => Promise<T | undefined>;

export interface PageProps {
  snap: AppSnapshot;
  call: Call;
}

/** 顶层快照字段级的快速相等判断：顶层引用相同即相同；否则逐 key 浅比。
 *  快照是主进程整份重建的，深层对象每个 push 都会换新引用，
 *  所以这里对"值没变但引用变了"的常见字段用 JSON 兜底只比较易变的小字段集。 */
function sameSnapshot(a: AppSnapshot, b: AppSnapshot): boolean {
  if (a === b) return true;
  // 快照顶层 key 数量固定，逐 key 比引用；同一份主进程对象跨 push 复用的字段引用相同
  const ak = Object.keys(a) as (keyof AppSnapshot)[];
  const bk = Object.keys(b) as (keyof AppSnapshot)[];
  if (ak.length !== bk.length) return false;
  for (const k of ak) {
    if (a[k] !== b[k]) return false;
  }
  return true;
}

export function useEngine(): {
  snap: AppSnapshot;
  ready: boolean;
  call: <T = unknown>(fn: (api: Window['coursedesk']) => Promise<T>) => Promise<T | undefined>;
} {
  const [snap, setSnap] = useState<AppSnapshot>(FALLBACK);
  const [ready, setReady] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const api = window.coursedesk;
    if (!api) return;
    void api
      .snapshot()
      .then((s) => {
        if (mounted.current) {
          setSnap(s);
          setReady(true);
        }
      })
      .catch((err: unknown) => {
        toast(`读取状态失败：${err instanceof Error ? err.message : String(err)}`);
      });
    const off = api.onSnapshot((next) => {
      if (!mounted.current) return;
      // 浅比较短路：主进程广播的快照若与当前引用/内容一致，不触发重渲染。
      // 避免"只有时钟字段变"把整页组件树重算一遍。
      setSnap((prev) => (sameSnapshot(prev, next) ? prev : next));
    });
    return () => {
      mounted.current = false;
      off();
    };
  }, []);

  const call = useCallback(async <T,>(fn: (api: Window['coursedesk']) => Promise<T>): Promise<T | undefined> => {
    const api = window.coursedesk;
    if (!api) {
      toast('界面与主进程的连接还没建立好，请稍后重试');
      return undefined;
    }
    try {
      const result = await fn(api);
      // 主进程统一用 { ok:false, msg } 表达失败：这里兜底提示，避免"点了没反应"
      const failure = result as { ok?: unknown; msg?: unknown; detail?: unknown } | null;
      if (failure && typeof failure === 'object' && failure.ok === false) {
        const text = [failure.msg, failure.detail].find((v): v is string => typeof v === 'string' && v.trim() !== '');
        toast(text ?? '操作没有成功');
      }
      return result;
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err));
      return undefined;
    }
  }, []);

  return { snap, ready, call };
}

/**
 * 共享秒脉冲：所有 useTick 订阅同一个 interval，而不是每个组件各开一个 setInterval。
 * 4 个页面 × 各自 1s 定时器 → 全局 1 个；页面不可见时整个脉冲停掉，切后台零空转。
 * 订阅者各自按自己的 intervalMs 决定是否要这次 tick（只在跨过自己的步长时才 setNow）。
 */
type TickListener = (now: number) => void;
const tickListeners = new Set<TickListener>();
let tickTimer = 0;
let tickNow = Date.now();

function pumpTick(): void {
  tickNow = Date.now();
  for (const fn of tickListeners) fn(tickNow);
}

function startTickPump(): void {
  if (tickTimer || typeof window === 'undefined') return;
  if (document.hidden) return;
  // 250ms 心跳，够精度又不费；各订阅者自己节流到 1s / 2s
  tickTimer = window.setInterval(pumpTick, 250);
}

function stopTickPump(): void {
  if (tickTimer) {
    clearInterval(tickTimer);
    tickTimer = 0;
  }
}

if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopTickPump();
    else {
      tickNow = Date.now();
      startTickPump();
    }
  });
}

export function useTick(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  const lastRef = useRef(0);
  useEffect(() => {
    lastRef.current = 0;
    startTickPump();
    const listener: TickListener = (t) => {
      // 只在跨过本组件步长时才更新，避免 250ms 心跳把 1s 组件也刷新 4 倍
      if (t - lastRef.current >= intervalMs - 20) {
        lastRef.current = t;
        setNow(t);
      }
    };
    tickListeners.add(listener);
    return () => {
      tickListeners.delete(listener);
      if (tickListeners.size === 0) stopTickPump();
    };
  }, [intervalMs]);
  return now;
}
