import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Toaster } from './components/Toaster';
import { useEngine } from './lib/store';
import { SimpleShell, SimpleSplash } from './simple/SimpleShell';

/**
 * 顶层路由：v1.0 起只有一套界面（简化的浅色工作台，面向普通学生）。
 * v1.1 起只有一套面向同学的浅色界面。
 *
 * 首启先走一次启动页（SimpleSplash），主进程快照就绪后淡入主界面。
 */
export default function App(): ReactNode {
  const { snap, ready, call } = useEngine();
  const [booted, setBooted] = useState(false);

  // 收进托盘 / 切到后台时暂停所有动画，别让脉冲灯和 spinner 继续烧 GPU
  useEffect(() => {
    const sync = (): void => {
      document.body.classList.toggle('is-hidden', document.hidden);
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  const finishBoot = useCallback(() => setBooted(true), []);
  const shell = !ready || !booted ? (
    <SimpleSplash ready={ready} onDone={finishBoot} />
  ) : (
    <SimpleShell snap={snap} call={call} />
  );

  return (
    <>
      {shell}
      <Toaster />
    </>
  );
}
