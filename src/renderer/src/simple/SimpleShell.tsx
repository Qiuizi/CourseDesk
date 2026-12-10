import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { AppSnapshot } from '@shared/types';
import type { Call } from '../lib/store';
import { LoadingScreen } from '../components/LoadingScreen';
import { WindowControls } from '../components/WindowControls';
import { Island } from '../components/Island';
import { Today } from './Today';
import { SimpleYuketang } from './SimpleYuketang';
import { SimpleChaoxing } from './SimpleChaoxing';
import { SimpleLog } from './SimpleLog';
import { SimpleSettings } from './SimpleSettings';
import brandLogo from '../assets/logo.png';
import { Onboarding, shouldShowOnboarding } from './Onboarding';

type STab = 'today' | 'yuketang' | 'chaoxing' | 'log' | 'settings';

const TABS: { id: STab; label: string }[] = [
  { id: 'today', label: '今天' },
  { id: 'yuketang', label: '雨课堂' },
  { id: 'chaoxing', label: '学习通' },
  { id: 'log', label: '记录' },
  { id: 'settings', label: '设置' },
];

const TAB_IDS = TABS.map((t) => t.id) as string[];

/** 旧版页面 id → 现页面，用于兼容历史 hash 链接 */
const FROM_DEV: Record<string, STab> = { overview: 'today', events: 'log', drift: 'settings' };

function readHash(): STab {
  const fromHash = window.location.hash.replace('#', '');
  if (TAB_IDS.includes(fromHash)) return fromHash as STab;
  return FROM_DEV[fromHash] ?? 'today';
}

export function SimpleShell({ snap, call }: { snap: AppSnapshot; call: Call }): ReactNode {
  const [tab, setTab] = useState<STab>(readHash);
  const [showOnb, setShowOnb] = useState<boolean>(() => shouldShowOnboarding(snap));
  const yt = snap.yuketang;
  const cx = snap.chaoxing;
  const important = snap.events.filter((e) => e.level === 'warn' || e.level === 'error').length;

  useEffect(() => {
    document.body.classList.add('is-simple');
    return () => document.body.classList.remove('is-simple');
  }, []);

  // 量正文滚动条占位，让顶栏右侧与正文滚动区对齐，避免顶栏比正文偏右几像素
  useEffect(() => {
    const measure = (): void => {
      const main = document.querySelector('.s-main') as HTMLElement | null;
      const sbw = main ? Math.max(0, main.offsetWidth - main.clientWidth) : 0;
      document.documentElement.style.setProperty('--s-sbw', `${sbw}px`);
    };
    measure();
    const raf = window.requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
    };
  }, []);

  // 浏览器前进 / 后退时，以 hash 为准
  useEffect(() => {
    const onHash = (): void => setTab(readHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const go = useCallback((next: STab) => {
    setTab(next);
    if (window.location.hash !== `#${next}`) window.history.replaceState(null, '', `#${next}`);
  }, []);

  const page =
    tab === 'yuketang' ? (
      <SimpleYuketang snap={snap} call={call} />
    ) : tab === 'chaoxing' ? (
      <SimpleChaoxing snap={snap} call={call} />
    ) : tab === 'log' ? (
      <SimpleLog snap={snap} call={call} />
    ) : tab === 'settings' ? (
      <SimpleSettings snap={snap} call={call} />
    ) : (
      <Today snap={snap} call={call} onNavigate={(t) => go(t as STab)} />
    );

  const activeIndex = TABS.findIndex((t) => t.id === tab);

  // 灵动岛收缩态文案：监控中 · N 门在课
  const lessonCount = yt.onLesson ? 1 : 0;
  const monitoring = yt.monitor.running || cx.monitor.running;
  const idleText = monitoring
    ? `监控中${lessonCount > 0 ? ` · ${lessonCount} 门在课` : ''}`
    : '自动检查已暂停';

  return (
    <div className="s-app">
      <header className="s-topbar">
        <div className="s-topbar__inner">
          <div className="s-topbar__side">
            <div className="s-brand">
              <img className="s-brand__logo" src={brandLogo} alt="" aria-hidden />
              CourseDesk
            </div>
          </div>

          {/* 导航分段胶囊：滑块跟随选中项 */}
          <nav className="s-island" aria-label="主导航">
            <span className="s-island__thumb" style={{ transform: `translateX(${activeIndex * 100}%)` }} aria-hidden />

            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`s-island__seg${tab === t.id ? ' is-active' : ''}`}
                onClick={() => go(t.id)}
              >
                {t.label}
                {t.id === 'log' && important > 0 && (
                  <span className="s-island__badge">{important > 99 ? '99+' : important}</span>
                )}
              </button>
            ))}
          </nav>

          <div className="s-topbar__side s-topbar__side--right">
            {/* 灵动岛通知胶囊：新签到/开课/漂移时展开 */}
            <Island
              events={snap.events}
              idleText={idleText}
              onOpen={(e) => go(e.platform === 'yuketang' ? 'yuketang' : e.kind === 'sign' ? 'chaoxing' : 'log')}
            />
            <WindowControls />
          </div>
        </div>
      </header>
      <main className="s-main">{page}</main>
      {showOnb && (
        <Onboarding
          onNavigate={(t) => {
            go(t as STab);
          }}
          onClose={() => setShowOnb(false)}
        />
      )}
    </div>
  );
}

export function SimpleSplash({ ready, onDone }: { ready: boolean; onDone: () => void }): ReactNode {
  const [pct, setPct] = useState(1);
  const started = useRef(0);
  const finished = useRef(false);

  // 1% → 99% 的渐进：约 1.2 秒走完，之后停在 99 等主进程就绪
  useEffect(() => {
    started.current = performance.now();
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - started.current;
      const next = Math.min(99, Math.round(1 + (elapsed / 1200) * 98));
      setPct((prev) => (next > prev ? next : prev));
    }, 50);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!ready || finished.current) return;
    const elapsed = performance.now() - started.current;
    const waitForRamp = Math.max(0, 1250 - elapsed);
    const toFull = window.setTimeout(() => setPct(100), waitForRamp);
    const done = window.setTimeout(() => {
      finished.current = true;
      onDone();
    }, waitForRamp + 320);
    return () => {
      window.clearTimeout(toFull);
      window.clearTimeout(done);
    };
  }, [ready, onDone]);

  return <LoadingScreen progress={pct} maximum={100} title="正在连接工作台" hint="配置、日志、登录态都只在本机" />;
}
