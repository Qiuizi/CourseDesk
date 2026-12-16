/**
 * 内嵌浏览器窗口。
 *
 * 用途：
 *  - 登录雨课堂（微信扫码）→ cookie 落进 persist:coursedesk 分区
 *  - 登录学习通（网页版扫码/验证码）→ 同上
 *  - 打开课堂页 / 课程页（网页端点名的出勤凭证、需要页面自身 WS 的场景）
 *
 * 关闭窗口时把最终 URL 与 cookie 数量回报，便于 UI 判断"是不是登录成功了"。
 */

import { BrowserWindow, shell } from 'electron';
import { PARTITION, DESKTOP_UA } from './net';
import { log } from './log';

const openWindows = new Set<BrowserWindow>();

export interface BrowserWindowResult {
  closed: boolean;
  url: string;
  cookieCount: number;
}

export function openBrowserWindow(
  url: string,
  title: string,
  options: { width?: number; height?: number } = {},
): Promise<BrowserWindowResult> {
  return new Promise((resolve) => {
    const win = new BrowserWindow({
      width: options.width ?? 1180,
      height: options.height ?? 820,
      title,
      autoHideMenuBar: true,
      backgroundColor: '#0b0f0d',
      show: false,
      webPreferences: {
        partition: PARTITION,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
      },
    });
    openWindows.add(win);
    win.webContents.setUserAgent(DESKTOP_UA);

    // window 销毁后 webContents 就不能再碰了（会抛 Object has been destroyed），
    // 所以 session / 导航后的 URL 都提前记在闭包里。
    const ses = win.webContents.session;
    let lastUrl = url;

    win.once('ready-to-show', () => win.show());

    // 课堂页/登录页会挂 beforeunload（"确定要离开?"）。不拦的话 Electron 会弹原生
    // 确认框并把窗口留在原地 —— 用户看到的就是「窗口关不掉，只能强杀进程」。
    // 我们自己的窗口一律允许关闭：忽略页面的 beforeunload。
    win.webContents.on('will-prevent-unload', (event) => {
      log.debug('browser', `忽略页面 beforeunload，允许关闭窗口：${lastUrl}`);
      event.preventDefault();
    });

    // 站外链接交回系统浏览器，避免登录流程把窗口带到奇怪的地方
    win.webContents.setWindowOpenHandler(({ url: target }) => {
      if (/^https?:/.test(target)) {
        void shell.openExternal(target);
      }
      return { action: 'deny' };
    });

    win.webContents.on('did-navigate', (_e, target) => {
      lastUrl = target;
      log.debug('browser', `→ ${target}`);
    });
    win.webContents.on('did-navigate-in-page', (_e, target) => {
      lastUrl = target;
    });
    win.webContents.on('did-fail-load', (_e, code, desc) => {
      log.warn('browser', `加载失败 ${code} ${desc}`, url);
    });

    win.on('closed', () => {
      openWindows.delete(win);
      // 只读提前捕获的 session（window 销毁后不能再碰 webContents，会抛
      // Object has been destroyed → resolve 永远等不到 → 调用方 await 永久挂起）。
      const host = (() => {
        try {
          return new URL(lastUrl).hostname;
        } catch {
          return '';
        }
      })();
      void (async () => {
        let cookieCount = 0;
        try {
          if (host) cookieCount = (await ses.cookies.get({ domain: host })).length;
        } catch {
          cookieCount = 0;
        } finally {
          resolve({ closed: true, url: lastUrl, cookieCount });
        }
      })();
    });

    void win.loadURL(url);
  });
}

export function closeAllBrowserWindows(): void {
  for (const win of openWindows) {
    if (!win.isDestroyed()) win.close();
  }
  openWindows.clear();
}
