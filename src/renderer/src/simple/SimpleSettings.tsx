import { useState, type ReactNode } from 'react';
import type { PageProps } from '../lib/store';
import { useTick } from '../lib/store';
import { ago, hhmm } from '../lib/format';
import { CHECKIN_HOSTS, CHECKIN_SOURCES } from '../lib/options';
import { FARM_SPEED_OPTIONS, clampFarmSpeed, clampTickSec } from '../lib/video';
import { SBadge, SBtn, SCard, SDot, SEmpty, SField, SInput, SMeter, SRow, SSelect, SToggle } from './ui';

const UPDATE_LABEL: Record<string, string> = {
  idle: '未检查',
  checking: '检查中',
  available: '发现新版本',
  downloading: '下载中',
  downloaded: '可安装',
  none: '已是最新',
  error: '检查失败',
  unsupported: '不支持',
};

export function SimpleSettings({ snap, call }: PageProps): ReactNode {
  const s = snap.settings;
  const now = useTick(2000);
  const [apiKey, setApiKey] = useState('');
  const [wecomUrl, setWecomUrl] = useState('');
  const [note, setNote] = useState('');
  const patch = (p: Parameters<Window['coursedesk']['updateSettings']>[0]): void => {
    void call((api) => api.updateSettings(p));
  };
  const driftChanged = snap.drift.results.filter((r) => r.changed);

  return (
    <div className="s-container">
      <div className="s-hero">
        <h1 className="s-hero__title">设置</h1>
        <p className="s-hero__sub">所有配置只保存在本机 · 检查间隔按需调整</p>
      </div>

      <div className="s-grid">
        <div className="s-stack">
          {/* 接口变更提醒 —— 本轮新增的核心能力 */}
          <SCard
            title="接口变更提醒"
            hint="定期比对雨课堂 / 学习通的响应结构，变了就通知你"
            actions={
              <SBadge tone={driftChanged.length ? 'warn' : 'ok'}>
                {driftChanged.length
                  ? `${driftChanged.length} 项有变化`
                  : snap.drift.results.length === 0
                    ? '尚未检测'
                    : '结构稳定'}
              </SBadge>
            }
          >
            <SToggle
              checked={s.drift.enabled}
              onChange={(v) => patch({ drift: { ...s.drift, enabled: v } })}
              label="自动检测"
              hint={`每 ${s.drift.intervalHours} 小时一次；发现变化会发系统通知`}
            />
            <SToggle
              checked={s.drift.notify}
              onChange={(v) => patch({ drift: { ...s.drift, notify: v } })}
              label="变化时通知我"
            />
            <SField label="检测间隔">
              <SSelect
                value={String(s.drift.intervalHours)}
                onChange={(v) => patch({ drift: { ...s.drift, intervalHours: Number(v) } })}
                options={[
                  { value: '1', label: '每 1 小时' },
                  { value: '3', label: '每 3 小时' },
                  { value: '6', label: '每 6 小时' },
                  { value: '12', label: '每 12 小时' },
                  { value: '24', label: '每天' },
                ]}
              />
            </SField>
            <div style={{ display: 'flex', gap: 8, margin: '14px 0 6px' }}>
              <SBtn
                variant="primary"
                size="sm"
                busy={snap.drift.running}
                onClick={async () => {
                  const res = await call((api) => api.driftCheck());
                  setNote(res ? `已检测 ${res.checked} 项，${res.changed} 项有变化` : '检测失败');
                }}
              >
                立即检测
              </SBtn>
              {driftChanged.length > 0 && (
                <SBtn
                  variant="ghost"
                  size="sm"
                  onClick={async () => {
                    await call((api) => api.driftAccept());
                    setNote('已接受新的结构基线');
                  }}
                >
                  忽略这次变化
                </SBtn>
              )}
            </div>
            {note && <div style={{ fontSize: 12.5, color: 'var(--s-dim)' }}>{note}</div>}
            <div style={{ fontSize: 12.5, color: 'var(--s-dim-2)', marginTop: 6 }}>
              上次检测 {ago(snap.drift.lastCheckAt, now)}
              {snap.drift.nextCheckAt ? ` · 下次约 ${hhmm(snap.drift.nextCheckAt)}` : ''}
            </div>

            <div style={{ marginTop: 12 }}>
              {snap.drift.results.length === 0 ? (
                <SEmpty title="还没有检测记录" hint="点「立即检测」建立基线" />
              ) : (
                snap.drift.results.map((r) => (
                  <SRow
                    key={r.probeId}
                    leading={<SDot tone={!r.ok ? 'err' : r.changed ? 'warn' : 'ok'} />}
                    title={r.label}
                    sub={
                      r.changed
                        ? `结构有变化：新增 ${r.added.length} 项 / 消失 ${r.removed.length} 项`
                        : r.ok
                          ? `${r.pathCount} 个字段 · ${r.baselineHash ? '与基线一致' : '已建立基线'}`
                          : (r.note ?? '检测失败')
                    }
                    trailing={
                      r.changed ? (
                        <SBtn size="sm" variant="ghost" onClick={() => void call((api) => api.driftAccept(r.probeId))}>
                          接受
                        </SBtn>
                      ) : (
                        <SBadge tone={r.ok ? 'ok' : 'err'}>{r.ok ? '正常' : `HTTP ${r.status}`}</SBadge>
                      )
                    }
                  />
                ))
              )}
            </div>

            {driftChanged.length > 0 && (
              <div className="s-note" style={{ marginTop: 12 }}>
                <div>
                  {driftChanged.map((r) => (
                    <div key={r.probeId} style={{ marginBottom: 6 }}>
                      <strong>{r.label}</strong>
                      {r.added.length > 0 && (
                        <div style={{ opacity: 0.85 }}>新增：{r.added.slice(0, 6).join('、')}</div>
                      )}
                      {r.removed.length > 0 && (
                        <div style={{ opacity: 0.85 }}>消失：{r.removed.slice(0, 6).join('、')}</div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </SCard>

          <SCard title="雨课堂" hint="域名与轮询">
            <SField label="学校域名">
              <SSelect
                value={s.yuketang.host}
                onChange={(v) => patch({ yuketang: { ...s.yuketang, host: v } })}
                options={CHECKIN_HOSTS.map((h) => ({ value: h.value, label: h.label }))}
              />
            </SField>
            <SField label="检查间隔（秒）" hint="太快容易被风控，建议 ≥ 20">
              <SInput
                type="number"
                value={String(s.yuketang.pollIntervalSec)}
                onCommit={(v) => patch({ yuketang: { ...s.yuketang, pollIntervalSec: Math.max(15, Number(v) || 20) } })}
              />
            </SField>
            <SField label="签到渠道" hint="进入课堂时上报的来源">
              <SSelect
                value={String(s.yuketang.checkinSource)}
                onChange={(v) => patch({ yuketang: { ...s.yuketang, checkinSource: Number(v) } })}
                options={CHECKIN_SOURCES.map((x) => ({ value: String(x.value), label: x.label }))}
              />
            </SField>
            <SToggle
              checked={s.yuketang.autoEnterClass}
              onChange={(v) => patch({ yuketang: { ...s.yuketang, autoEnterClass: v } })}
              label="开课后自动进入"
              hint="检测到就立即进课堂（会记录出勤）"
            />
            <SToggle
              checked={s.yuketang.notifyOnLesson}
              onChange={(v) => patch({ yuketang: { ...s.yuketang, notifyOnLesson: v } })}
              label="开课提醒"
            />
            <SField label="答题方式">
              <SSelect
                value={s.yuketang.answerPolicy}
                onChange={(v) => patch({ yuketang: { ...s.yuketang, answerPolicy: v as typeof s.yuketang.answerPolicy } })}
                options={[
                  { value: 'off', label: '自己答（不调用 AI）' },
                  { value: 'confirm', label: 'AI 给答案，我确认后提交' },
                  { value: 'auto', label: '客观题自动提交' },
                ]}
              />
            </SField>
            <SToggle
              checked={s.yuketang.videoHeartbeat}
              onChange={(v) => patch({ yuketang: { ...s.yuketang, videoHeartbeat: v } })}
              label="允许上报视频进度"
              hint="按真实播放器节奏排队上报；关闭后刷课无法启动"
            />
            <SToggle
              checked={s.yuketang.video.autoStart}
              onChange={(v) =>
                patch({ yuketang: { ...s.yuketang, video: { ...s.yuketang.video, autoStart: v } } })
              }
              label="课件出现时自动开刷"
              hint="课堂上老师开始放课件/视频时自动排队（需要上面的开关）"
            />
            <SField label="每批间隔（秒）" hint="越小越快被风控，建议 8–15">
              <SInput
                type="number"
                value={String(s.yuketang.video.tickSec)}
                onCommit={(v) =>
                  patch({
                    yuketang: {
                      ...s.yuketang,
                      video: { ...s.yuketang.video, tickSec: clampTickSec(v) },
                    },
                  })
                }
              />
            </SField>
            <SField label="上报倍速" hint="2× = 真实 1 秒推进 2 秒视频">
              <SSelect
                value={String(s.yuketang.video.speed)}
                onChange={(v) =>
                  patch({ yuketang: { ...s.yuketang, video: { ...s.yuketang.video, speed: clampFarmSpeed(v) } } })
                }
                options={FARM_SPEED_OPTIONS}
              />
            </SField>
          </SCard>

          <SCard title="学习通" hint="签到与位置">
            <SField label="检查间隔（秒）">
              <SInput
                type="number"
                value={String(s.chaoxing.pollIntervalSec)}
                onCommit={(v) => patch({ chaoxing: { ...s.chaoxing, pollIntervalSec: Math.max(15, Number(v) || 30) } })}
              />
            </SField>
            <SField label="每次检查课程数" hint="课程多时调小，避免请求过密">
              <SInput
                type="number"
                value={String(s.chaoxing.courseScanLimit)}
                onCommit={(v) => patch({ chaoxing: { ...s.chaoxing, courseScanLimit: Math.max(1, Number(v) || 8) } })}
              />
            </SField>
            <SToggle
              checked={s.chaoxing.autoSign}
              onChange={(v) => patch({ chaoxing: { ...s.chaoxing, autoSign: v } })}
              label="自动签到"
              hint="只处理普通 / 位置 / 手势 / 签到码"
            />
            <SToggle
              checked={s.chaoxing.notifyOnNewActive}
              onChange={(v) => patch({ chaoxing: { ...s.chaoxing, notifyOnNewActive: v } })}
              label="新签到提醒"
            />
            <div className="s-grid" style={{ gap: 10, marginTop: 10 }}>
              <SField label="纬度">
                <SInput
                  value={s.chaoxing.location.latitude}
                  onCommit={(v) => patch({ chaoxing: { ...s.chaoxing, location: { ...s.chaoxing.location, latitude: v } } })}
                />
              </SField>
              <SField label="经度">
                <SInput
                  value={s.chaoxing.location.longitude}
                  onCommit={(v) => patch({ chaoxing: { ...s.chaoxing, location: { ...s.chaoxing.location, longitude: v } } })}
                />
              </SField>
            </div>
            <SField label="地址文字" hint="教师未指定位置时使用">
              <SInput
                value={s.chaoxing.location.address}
                onCommit={(v) => patch({ chaoxing: { ...s.chaoxing, location: { ...s.chaoxing.location, address: v } } })}
              />
            </SField>
          </SCard>
        </div>

        <div className="s-stack">
          <SCard title="AI 作答" hint="可选，不填也不影响其他功能">
            <SToggle
              checked={s.ai.enabled}
              onChange={(v) => patch({ ai: { ...s.ai, enabled: v } })}
              label="启用 AI"
              hint="关闭时完全不会请求外部接口"
            />
            <SField label="服务地址">
              <SInput value={s.ai.baseUrl} onCommit={(v) => patch({ ai: { ...s.ai, baseUrl: v } })} />
            </SField>
            <SField label="模型">
              <SInput value={s.ai.model} onCommit={(v) => patch({ ai: { ...s.ai, model: v } })} />
            </SField>
            <SField label="API Key" hint={s.ai.hasKey ? '已保存（加密存储）' : '还没有配置'}>
              <SInput value={apiKey} onCommit={setApiKey} type="password" placeholder="sk-…" />
            </SField>
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <SBtn
                size="sm"
                variant="primary"
                disabled={!apiKey}
                onClick={async () => {
                  await call((api) => api.aiKeySet(apiKey));
                  setApiKey('');
                  setNote('API Key 已保存');
                }}
              >
                保存 Key
              </SBtn>
              <SBtn
                size="sm"
                variant="ghost"
                onClick={async () => {
                  const r = await call((api) => api.aiTest());
                  setNote(r ? (r.ok ? `可用 · ${r.detail}` : `失败：${r.detail}`) : '失败');
                }}
              >
                测试
              </SBtn>
            </div>
          </SCard>

          <SCard
            title="更新"
            hint={snap.version ? `当前 v${snap.version}` : undefined}
            actions={
              <SBadge
                tone={
                  snap.update.status === 'error'
                    ? 'err'
                    : snap.update.status === 'downloaded'
                      ? 'ok'
                      : snap.update.status === 'checking' || snap.update.status === 'downloading'
                        ? 'info'
                        : 'idle'
                }
              >
                {UPDATE_LABEL[snap.update.status] ?? snap.update.status}
              </SBadge>
            }
          >
            <SRow
              title={snap.update.version ? `新版本 ${snap.update.version}` : '自动更新'}
              sub={
                snap.update.status === 'downloading'
                  ? `正在下载 ${snap.update.percent ?? 0}%`
                  : (snap.update.message ?? '启动 12 秒后自动检查，之后每 4 小时一次')
              }
            />
            {snap.update.status === 'downloading' && <SMeter value={snap.update.percent ?? 0} />}
            <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
              <SBtn
                size="sm"
                variant="primary"
                busy={snap.update.status === 'checking'}
                onClick={async () => {
                  const r = await call((api) => api.updateCheck());
                  setNote(r?.status === 'none' ? '已经是最新版本' : (r?.message ?? '已开始检查'));
                }}
              >
                检查更新
              </SBtn>
              {snap.update.status === 'downloaded' && (
                <SBtn size="sm" variant="soft" onClick={() => void call((api) => api.updateInstall())}>
                  重启并安装
                </SBtn>
              )}
              <span style={{ alignSelf: 'center', fontSize: 12.5, color: 'var(--s-dim-2)' }}>
                安装版自动更新 · 便携版请到 Releases 手动下载
              </span>
            </div>
          </SCard>

          <SCard title="通知与界面">
            <SToggle
              checked={s.notify.system}
              onChange={(v) => patch({ notify: { ...s.notify, system: v } })}
              label="系统通知"
              hint="开课、签到、接口变化"
            />
            <SToggle checked={s.notify.sound} onChange={(v) => patch({ notify: { ...s.notify, sound: v } })} label="通知声音" />
            <SRow
              title="只推送重要通知"
              sub="开启后仅开课、签到、接口变化等关键事件会提醒，忽略一般动态"
              trailing={
                <SToggle
                  checked={s.notify.minLevel === 'important'}
                  onChange={(v) => patch({ notify: { ...s.notify, minLevel: v ? 'important' : 'all' } })}
                  label=""
                />
              }
            />
            <SToggle
              checked={s.notify.quietHours.enabled}
              onChange={(v) => patch({ notify: { ...s.notify, quietHours: { ...s.notify.quietHours, enabled: v } } })}
              label="勿扰时段"
              hint="时段内静音普通提醒（关键的开课 / 签到仍会推送）"
            />
            {s.notify.quietHours.enabled && (
              <div className="s-quiet">
                <SField label="从">
                  <SSelect
                    value={String(s.notify.quietHours.from)}
                    onChange={(v) => patch({ notify: { ...s.notify, quietHours: { ...s.notify.quietHours, from: Number(v) } } })}
                    options={Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: `${String(h).padStart(2, '0')}:00` }))}
                  />
                </SField>
                <SField label="到">
                  <SSelect
                    value={String(s.notify.quietHours.to)}
                    onChange={(v) => patch({ notify: { ...s.notify, quietHours: { ...s.notify.quietHours, to: Number(v) } } })}
                    options={Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: `${String(h).padStart(2, '0')}:00` }))}
                  />
                </SField>
              </div>
            )}
            <SToggle
              checked={s.behavior.notifyWhenHidden}
              onChange={(v) => patch({ behavior: { ...s.behavior, notifyWhenHidden: v } })}
              label="后台时也提醒"
              hint="窗口收进托盘、正在上课时仍然弹通知"
            />
            <SToggle
              checked={s.behavior.closeToTray}
              onChange={(v) => patch({ behavior: { ...s.behavior, closeToTray: v } })}
              label="关闭窗口后继续在后台运行"
              hint="点 × 收进托盘而不是退出；退出请用托盘菜单"
            />
            <SToggle
              checked={s.behavior.launchAtLogin}
              onChange={(v) => patch({ behavior: { ...s.behavior, launchAtLogin: v } })}
              label="开机自启"
              hint="登录 Windows 后自动启动并常驻托盘"
            />
            <div style={{ marginTop: 6 }}>
              <SBtn
                size="sm"
                variant="ghost"
                onClick={async () => {
                  const r = await call((api) => api.notifyTest());
                  setNote(r?.message ?? '已发送');
                }}
              >
                发一条测试通知
              </SBtn>
            </div>
            <div style={{ marginTop: 10 }}>
              <SBtn
                size="sm"
                variant="danger"
                onClick={() => {
                  void call((api) => api.ytLogout());
                  void call((api) => api.cxLogout());
                }}
              >
                清除两个平台的登录状态
              </SBtn>
            </div>
          </SCard>

          <SCard title="手机推送" hint="可选 · 推到企业微信群，人在外面也不错过签到">
            <SToggle
              checked={s.notify.wecom.enabled}
              onChange={(v) => patch({ notify: { ...s.notify, wecom: { ...s.notify.wecom, enabled: v } } })}
              label="启用手机推送"
              hint="通过企业微信群机器人把签到 / 开课提醒发到手机（默认关）"
            />
            <SField
              label="Webhook 地址"
              hint={s.notify.wecom.hasWebhook ? `已配置 ${s.notify.wecom.webhookHint ?? ''}（加密存储）` : '企业微信群 → 添加机器人 → 复制 Webhook 地址'}
            >
              <SInput
                value={wecomUrl}
                onCommit={setWecomUrl}
                placeholder="https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=…"
              />
            </SField>
            <SRow
              title="推送内容"
              sub="选择哪些事件发到手机"
              trailing={
                <SSelect
                  value={s.notify.wecom.pushOn}
                  onChange={(v) => patch({ notify: { ...s.notify, wecom: { ...s.notify.wecom, pushOn: v as 'signin' | 'lesson' | 'all' } } })}
                  options={[
                    { value: 'signin', label: '仅签到' },
                    { value: 'lesson', label: '仅开课' },
                    { value: 'all', label: '全部' },
                  ]}
                />
              }
            />
            <SRow
              title="推送格式"
              sub="微信端看不到 markdown，要微信里也能看就选纯文本"
              trailing={
                <SSelect
                  value={s.notify.wecom.format ?? 'text'}
                  onChange={(v) => patch({ notify: { ...s.notify, wecom: { ...s.notify.wecom, format: v as 'markdown' | 'text' } } })}
                  options={[
                    { value: 'text', label: '纯文本（微信也能看）' },
                    { value: 'markdown', label: 'markdown（企业微信端）' },
                  ]}
                />
              }
            />
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <SBtn
                size="sm"
                variant="primary"
                disabled={!wecomUrl}
                onClick={async () => {
                  const r = await call((api) => api.wecomSet(wecomUrl));
                  if (r?.ok) {
                    setWecomUrl('');
                    setNote('Webhook 已保存（加密存储）');
                  }
                }}
              >
                保存 Webhook
              </SBtn>
              <SBtn
                size="sm"
                variant="ghost"
                onClick={async () => {
                  const r = await call((api) => api.wecomTest());
                  setNote(r ? (r.ok ? '已推送到手机，请查看企业微信' : `失败：${r.message}`) : '失败');
                }}
              >
                发送测试
              </SBtn>
            </div>
          </SCard>

          <SCard title="关于">
            <SRow title="版本" sub={`CourseDesk v${snap.version}`} />
            <SRow title="数据位置" sub="配置、日志、登录态都在本机用户目录" />
            <SRow title="协议依据" sub="GitHub 开源项目（docs/协议依据.md）" />
            <div style={{ marginTop: 12 }}>
              <SBtn size="sm" variant="ghost" onClick={() => void call((api) => api.quit())}>
                完全退出 CourseDesk
              </SBtn>
              <span style={{ marginLeft: 10, fontSize: 12.5, color: 'var(--s-dim-2)' }}>
                关窗只是收进托盘；彻底退出用这个或托盘菜单
              </span>
            </div>
          </SCard>
        </div>
      </div>
    </div>
  );
}
