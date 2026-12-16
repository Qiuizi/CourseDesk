import { request } from './net';
import { log } from './log';
import { buildWecomPayload, type WecomPushFormat, type WecomPushKind } from './pure';

/**
 * 手机推送：企业微信群机器人 webhook。
 *
 * 只做「把本地已生成的提醒发到手机」——不代签、不代答、不反向拉取。
 * webhook 地址与 AI Key 一样存加密 secrets（主进程持有），渲染层只拿到
 * hasWebhook / webhookHint 用于回显。
 *
 * 企业微信群机器人文档：
 *   POST https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=KEY
 *   body: { msgtype: 'markdown', markdown: { content } }
 *   body: { msgtype: 'text',     text:     { content, mentioned_list } }
 *
 * 推送格式（notify.wecom.format）：
 *   - 'markdown' 只在企业微信客户端里能好好显示；微信端（微信插件）看不了。
 *   - 'text' 纯文本，企业微信 / 微信 两端都能看 —— 默认用它。
 */

export type WecomKind = WecomPushKind;
export type WecomFormat = WecomPushFormat;

export interface WecomMessage {
  title: string;
  /** 正文（markdown 时支持 <font color="warning"> 等企业微信语法） */
  body: string;
  /** 附带一条可选链接（点开回到 CourseDesk 面板；桌面端暂不带 URL，仅作占位） */
  kind: WecomKind;
  /** 推送格式，缺省 'text'（微信端也能看） */
  format?: WecomFormat;
}

interface WecomResp {
  errcode?: number;
  errmsg?: string;
}

/** 校验 webhook 是否是合法的企业微信机器人地址 */
export function isWecomWebhook(url: string): boolean {
  return /^https:\/\/qyapi\.weixin\.qq\.com\/cgi-bin\/webhook\/send\?key=[\w-]+/i.test(url.trim());
}

/** webhook 掩码：只在设置页显示末尾 6 位，避免整串暴露 */
export function webhookHint(url: string): string {
  const m = /key=([\w-]+)/i.exec(url);
  if (!m) return '';
  const key = m[1];
  return key.length <= 6 ? `…${key}` : `…${key.slice(-6)}`;
}

/** 发一条企业微信推送。返回是否成功（不抛错）。 */
export async function sendWecom(webhook: string, msg: WecomMessage): Promise<{ ok: boolean; message: string }> {
  if (!isWecomWebhook(webhook)) {
    return { ok: false, message: 'webhook 地址不合法（应以 https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key= 开头）' };
  }

  try {
    const res = await request(webhook.trim(), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(buildWecomPayload(msg)),
      allowError: true,
      timeoutMs: 12_000,
    });
    const data = (res.json ?? {}) as WecomResp;
    if (res.ok && (data.errcode === 0 || data.errcode === undefined)) {
      log.info('push', `企业微信推送成功：${msg.title}`);
      return { ok: true, message: '已推送' };
    }
    const detail = data.errcode !== undefined ? `errcode=${data.errcode} ${data.errmsg ?? ''}` : `HTTP ${res.status}`;
    log.warn('push', `企业微信推送失败：${msg.title} — ${detail}`);
    return { ok: false, message: `推送失败：${detail}` };
  } catch (err) {
    log.warn('push', '企业微信推送异常', String(err));
    return { ok: false, message: String(err) };
  }
}

/** 设置页「发送测试消息」 */
export async function wecomTest(webhook: string, format: WecomFormat = 'text'): Promise<{ ok: boolean; message: string }> {
  return sendWecom(webhook, {
    title: 'CourseDesk 手机推送测试',
    body: '看到这条，说明签到 / 开课提醒已经能推到你手机了。默认只推重要事件，可在设置里调整。',
    kind: 'test',
    format,
  });
}
