/**
 * 纯逻辑层单元测试（src/lib/derive.ts）。
 *
 * 重点是那两处最容易读错的规则：
 *  1. 结果盘面只取 affect 为真的题目 —— 分母是 7 而不是 13（线上 14.2857% = 1/7）
 *  2. 流程推进里"已作答的题会清空引导缓冲"的行为
 *
 * 运行：pnpm test
 */
import { strict as assert } from 'node:assert';
import test from 'node:test';
import type { FlowStep, Quest, Selection, Story } from '../src/types.ts';

// 纯逻辑模块不含 JSX，可以直接被 Node 的类型剥离加载。
// 用相对 import.meta.url 的绝对 URL，避免解析基准落到 cwd 上。
const libUrl = new URL('../src/lib/derive.ts', import.meta.url).href;
const { deriveAnswers, deriveDistribution, formatRank, selectCurrent, fillNickname } = await import(libUrl);

/** 13 题，其中 7 题 affect 为真（与线上抓取到的数据一致） */
const questions: Quest[] = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9', 'q10', 'q11', 'q12', 'q13'].map(
  (key, i) => ({
    key,
    content: '',
    affect: i >= 3 && i <= 9, // q4..q10 -> 7 题
    options: [
      { key: 't' as const, content: '同意' },
      { key: 'f' as const, content: '不同意' },
    ],
  }),
);

const liveSelection: Selection = {
  q1: 'f', q2: 't', q3: 'f', q4: 'f', q5: 'f', q6: 'f', q7: 't',
  q8: 'f', q9: 'f', q10: 'f', q11: 'f', q12: 't', q13: 't',
};

test('affect 题目共 7 道，与线上观察到的 7 行一致', () => {
  assert.equal(questions.filter((q) => q.affect).length, 7);
});

test('deriveAnswers 只取 affect 为真的题目并转大写', () => {
  const list = deriveAnswers(questions, liveSelection);
  assert.equal(list.length, 7);
  assert.deepEqual(list, ['F', 'F', 'F', 'T', 'F', 'F', 'F']);
});

test('进度条比例等于线上实测的 14.2857% / 85.7143%', () => {
  const { agree, disagree, agreePct, disagreePct } = deriveDistribution(deriveAnswers(questions, liveSelection));
  assert.equal(agree, 1);
  assert.equal(disagree, 6);
  // 线上 DOM 里就是这两个字符串（原站模板 `${100*agree/list.length}%`）
  assert.equal(Number(agreePct.toFixed(4)), 14.2857);
  assert.equal(Number(disagreePct.toFixed(4)), 85.7143);
  assert.equal(`${agreePct}%`.startsWith('14.2857142857142'), true);
});

test('缺少作答的 affect 题回退为 F（原站会抛异常，本实现做保护）', () => {
  const list = deriveAnswers(questions, { q4: 't' });
  assert.equal(list.length, 7);
  assert.equal(list[0], 'T');
  assert.deepEqual(list.slice(1), ['F', 'F', 'F', 'F', 'F', 'F']);
});

test('格式：rank 补零到 7 位，0/空值不显示', () => {
  assert.equal(formatRank(35629), '0035629');
  assert.equal(formatRank(0), '');
  assert.equal(formatRank(null), '');
  assert.equal(formatRank(undefined), '');
});

test('{nickname} 替换：取 # 前一段；无角色时才用"博士"', () => {
  // 线上角色是 null#7393 -> 替换成字面量 "null"（原站行为，不做美化）
  assert.equal(fillNickname('你好，{nickname}。', 'null#7393'), '你好，null。');
  assert.equal(fillNickname('你好，{nickname}。', null), '你好，博士。');
  assert.equal(fillNickname('你好，{nickname}。', undefined), '你好，博士。');
  // nickName 只有 '#' 时取到空串 -> 结果是空（原站如此；'博士' 只在 nickName 本身为空时兜底）
  assert.equal(fillNickname('{nickname}{nickname}', '#7393'), '');
  // 全局替换
  assert.equal(fillNickname('{nickname}与{nickname}', '博士#1'), '博士与博士');
});

const story: Story = {
  guides: { g1: { content: 'a' }, g2: { content: 'b' } },
  questions,
};

const flow: FlowStep[] = [
  { type: 'quest', key: 'q1' },
  { type: 'guide', key: 'g1' },
  { type: 'quest', key: 'q2' },
];

test('未作答的题优先于缓冲中的引导', () => {
  const r = selectCurrent(flow, story, {}, []);
  assert.equal(r?.kind, 'quest');
  assert.equal(r && 'qId' in r ? r.qId : null, 'q1');
});

test('引导后面还有未答题时，本轮先返回 null（原站的让位行为）', () => {
  // flow = q1, g1, q2；q1 已答 -> g1 进缓冲 -> 遇到未答的 q2 -> 原站 return 1 提前退出 -> null。
  // 这是原站算法本身的一个死角（缓冲了引导却因为后面还有未答题而渲染不出内容），
  // 本实现逐字保留该行为，见 README「已知差异与死角」。
  assert.equal(selectCurrent(flow, story, { q1: 't' }, []), null);
});

test('流程末尾是引导时，已作答的题会让位给引导', () => {
  const tailFlow: FlowStep[] = [
    { type: 'quest', key: 'q1' },
    { type: 'guide', key: 'g1' },
  ];
  const r = selectCurrent(tailFlow, story, { q1: 't' }, []);
  assert.equal(r?.kind, 'guide');
  assert.equal(r && 'gId' in r ? r.gId : null, 'g1');
});

test('已访问的引导不再出现，继续推进到下一题', () => {
  const r = selectCurrent(flow, story, { q1: 't' }, ['g1']);
  assert.equal(r?.kind, 'quest');
  assert.equal(r && 'qId' in r ? r.qId : null, 'q2');
});

test('已作答的题会清空引导缓冲（回访玩家据此越过看过的引导）', () => {
  // flow = q1, g1, q2；两道题都已答 -> 缓冲被 q2 清空 -> 没有可渲染内容
  assert.equal(selectCurrent(flow, story, { q1: 't', q2: 'f' }, []), null);
});

test('全部完成且引导都访问过时返回 null（交给 end 切结果盘面）', () => {
  assert.equal(selectCurrent(flow, story, { q1: 't', q2: 'f' }, ['g1']), null);
});

test('真实 flow：首题未作答时渲染 q1', () => {
  const realFlow: FlowStep[] = [
    { type: 'quest', key: 'q1' }, { type: 'quest', key: 'q2' }, { type: 'quest', key: 'q3' },
    { type: 'guide', key: 'g1' }, { type: 'quest', key: 'q4' },
  ];
  const r = selectCurrent(realFlow, { guides: { g1: { content: 'a' } }, questions }, {}, []);
  assert.equal(r?.kind, 'quest');
  assert.equal(r && 'qId' in r ? r.qId : null, 'q1');
});

test('真实 flow：g1 排在前面的题之后，只有前面的题答完才会出现', () => {
  const realFlow: FlowStep[] = [
    { type: 'quest', key: 'q1' }, { type: 'quest', key: 'q2' }, { type: 'quest', key: 'q3' },
    { type: 'guide', key: 'g1' }, { type: 'quest', key: 'q4' },
  ];

  // (1) 只答到 q2：q3 未答，直接渲染 q3
  const atQ3 = selectCurrent(realFlow, { guides: { g1: { content: 'a' } }, questions }, { q1: 'f', q2: 't' }, []);
  assert.equal(atQ3 && 'qId' in atQ3 ? atQ3.qId : atQ3, 'q3');

  // (2) q1-q3 都答完、q4 未答：g1 进缓冲，立刻被未答的 q4 挡住 -> null（原站让位死角）
  const blocked = selectCurrent(
    realFlow,
    { guides: { g1: { content: 'a' } }, questions },
    { q1: 'f', q2: 't', q3: 'f' },
    [],
  );
  assert.equal(blocked, null, 'g1 被后面的未答题挡住');

  // (3) 连 q4 也答完：g1 在缓冲里被 q4 的"已作答"清空 -> 不会回放（原站的回访语义）
  const flushed = selectCurrent(
    realFlow,
    { guides: { g1: { content: 'a' } }, questions },
    { q1: 'f', q2: 't', q3: 'f', q4: 'f' },
    [],
  );
  assert.equal(flushed, null, '已作答的题会清空缓冲，引导不再回放');
});

test('真实 flow：13 题全答完且引导都已访问 -> null（交给 end 显示结果盘面）', () => {
  const realFlow: FlowStep[] = [
    { type: 'quest', key: 'q1' }, { type: 'quest', key: 'q2' }, { type: 'quest', key: 'q3' },
    { type: 'guide', key: 'g1' }, { type: 'quest', key: 'q4' }, { type: 'guide', key: 'g2' },
  ];
  const allAnswered: Selection = Object.fromEntries(questions.map((q) => [q.key, 'f']));
  const r = selectCurrent(
    realFlow,
    { guides: { g1: { content: 'a' }, g2: { content: 'b' } }, questions },
    allAnswered,
    ['g1', 'g2'],
  );
  assert.equal(r, null);
});
