import { useEffect, useState, type ReactNode } from 'react';
import type { AppSnapshot } from '@shared/types';

/**
 * 首次启动引导（三步）。首次进入且尚未登录任一平台时，用一层轻量浮层带用户走完：
 *   1. 认识这个窗口（在课 / 待签到 / 作业一屏）
 *   2. 登录雨课堂（跳「雨课堂」页）
 *   3. 登录学习通 + 打开通知（跳「学习通」/「设置」页）
 * 完成后写 localStorage，不再打扰；用户也可随时「跳过」。
 */

const SEEN_KEY = 'coursedesk.onboarded.v1';

export function shouldShowOnboarding(snap: AppSnapshot): boolean {
  try {
    if (localStorage.getItem(SEEN_KEY) === '1') return false;
  } catch {
    return false;
  }
  // 已经登录了任一平台就不再推引导，避免老用户升级后被打扰
  return !snap.yuketang.auth.logged && !snap.chaoxing.auth.logged;
}

export function markOnboarded(): void {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* ignore */
  }
}

const STEPS = [
  {
    n: 1,
    title: '先认识这个窗口',
    desc: '在课、待签到、作业、动态都收在「今天」一屏。签到和开课一有动静，顶栏中央的胶囊会亮起来提醒你。',
    cta: '下一步',
    tab: null as 'yuketang' | 'chaoxing' | null,
  },
  {
    n: 2,
    title: '登录雨课堂',
    desc: '点「去登录」，用内嵌浏览器扫码即可。登录态只存在本机，下次打开直接可用。',
    cta: '去登录雨课堂',
    tab: 'yuketang' as const,
  },
  {
    n: 3,
    title: '登录学习通，打开通知',
    desc: '学习通同样扫码或账密登录。再去「设置」把手机推送（企业微信）填上，人不在电脑前也能收到签到提醒。',
    cta: '去登录学习通',
    tab: 'chaoxing' as const,
  },
];

export function Onboarding({
  onNavigate,
  onClose,
}: {
  onNavigate: (tab: 'yuketang' | 'chaoxing' | 'settings') => void;
  onClose: () => void;
}): ReactNode {
  const [step, setStep] = useState(0);
  const cur = STEPS[step];

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        markOnboarded();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const finish = (): void => {
    markOnboarded();
    onClose();
  };

  const next = (): void => {
    if (cur.tab) onNavigate(cur.tab);
    if (step < STEPS.length - 1) setStep(step + 1);
    else finish();
  };

  return (
    <div className="s-onb" role="dialog" aria-modal="true" aria-label="首次使用引导">
      <div className="s-onb__scrim" onClick={finish} />
      <div className="s-onb__card">
        <button type="button" className="s-onb__skip" onClick={finish} aria-label="跳过">
          跳过
        </button>

        <div className="s-onb__dots" aria-hidden>
          {STEPS.map((s, i) => (
            <span key={s.n} className={`s-onb__dot${i === step ? ' is-active' : ''}${i < step ? ' is-done' : ''}`} />
          ))}
        </div>

        <div className="s-onb__body">
          <div className="s-onb__index">{String(cur.n).padStart(2, '0')}</div>
          <h2 className="s-onb__title">{cur.title}</h2>
          <p className="s-onb__desc">{cur.desc}</p>
        </div>

        <div className="s-onb__actions">
          {step > 0 ? (
            <button type="button" className="s-onb__ghost" onClick={() => setStep(step - 1)}>
              上一步
            </button>
          ) : (
            <span />
          )}
          <button type="button" className="s-onb__primary" onClick={next}>
            {cur.cta}
          </button>
        </div>
      </div>
    </div>
  );
}
