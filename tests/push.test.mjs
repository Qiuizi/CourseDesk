/**
 * 手机推送格式的单元测试：text / markdown 两种 payload 的形状。
 *
 * 背景：企业微信群机器人的 markdown 只在企业微信客户端显示，微信端看不到；
 * 默认改发 text（微信端可见），用户可在设置里选回 markdown。
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { buildWecomPayload } from '../src/main/core/pure.ts';

test('默认（未指定 format）走 text，微信端可见', () => {
  const p = buildWecomPayload({ title: '有课了', body: '计算机基础 现在开课', kind: 'lesson' });
  assert.equal(p.msgtype, 'text');
  assert.ok(String(p.text.content).includes('有课了'));
  assert.ok(String(p.text.content).includes('计算机基础 现在开课'));
  assert.ok(!String(p.text.content).includes('<font'));
});

test("format:'markdown' 保留企业微信富文本格式", () => {
  const p = buildWecomPayload({ title: '签到提醒', body: '开始签到', kind: 'signin', format: 'markdown' });
  assert.equal(p.msgtype, 'markdown');
  assert.ok(String(p.markdown.content).includes('### 📌 签到提醒'));
  assert.ok(String(p.markdown.content).includes('<font color="comment">'));
});

test('text 模式不含 markdown 语法（标题不带 ###）', () => {
  const p = buildWecomPayload({ title: '上课了', body: 'x', kind: 'lesson', format: 'text' });
  assert.equal(p.msgtype, 'text');
  assert.ok(!String(p.text.content).includes('###'));
});

test('各类 kind 的图标对应正确', () => {
  const signin = buildWecomPayload({ title: 't', body: 'b', kind: 'signin' });
  const lesson = buildWecomPayload({ title: 't', body: 'b', kind: 'lesson' });
  const drift = buildWecomPayload({ title: 't', body: 'b', kind: 'drift' });
  const testMsg = buildWecomPayload({ title: 't', body: 'b', kind: 'test' });
  assert.ok(String(signin.text.content).startsWith('📌'));
  assert.ok(String(lesson.text.content).startsWith('🔔'));
  assert.ok(String(drift.text.content).startsWith('⚠️'));
  assert.ok(String(testMsg.text.content).startsWith('✅'));
});
