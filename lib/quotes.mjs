// 鼓励语：按状态分池，随机但不重复上一条。
// 语气是「搭子」不是「教练」—— 不说「坚持就是胜利」这种话。

const POOLS = {
  streak: [
    '连着几天了，这条带子该记住你的手劲了。',
    '你现在的状态，像刚开机的那十分钟。',
    '不用多，一天三波，剩下的交给时间。',
    '这周你已经比上周的自己多了几条理由。',
    '椅子还是那把椅子，你已经不是那个你了。',
    '别人在开会，你在攒次数。',
    '继续，别让这条带子白挂在那儿。',
    '你今天的手感，比昨天稳。',
  ],
  comeback: [
    '断了也没事，带子还在桌上等你。',
    '回来的第一天最难，你已经过了。',
    '不用补上之前的，今天做一组就算赢了。',
    '昨天没做，今天做了，这就叫继续。',
    '重新开始不需要仪式，拉一下就行。',
    '你上次也是这么回来的，后来连了十几天。',
  ],
  half: [
    '一波也是波，半勤也是勤。',
    '至少你今天站起来过一次。',
    '还差一点，别欠到明天。',
    '慢一点没关系，别停。',
  ],
  rest: [
    '今天休息，带子也放假。',
    '休息日不欠账，明天再说。',
    '今天不用做，坐着也算本事。',
  ],
  missed: [
    '还没开始，也就三分钟的事。',
    '今天一条都还没做，现在补还来得及。',
    '别让它变成明天的事。',
  ],
  idle: [
    '现在五分钟，晚上省半小时。',
    '起身之前，先拉一组？',
    '肩膀是不是又往前塌了。',
    '别等到腰开始抗议才想起来。',
    '这条带子挂在那儿一上午了。',
  ],
  done: [
    '今天的量打完了，收工。',
    '三波全中，稳。',
    '可以理直气壮地去接水了。',
    '今天到此为止，明天照旧。',
  ],
  noon: [
    '午休时间，不动了，好好吃饭。',
    '吃你的饭，下午两点半见。',
  ],
};

const lastPick = {};

export function pickQuote(pool, seedKey = '') {
  const list = POOLS[pool] || POOLS.idle;
  if (list.length === 1) return list[0];
  let i = Math.floor(Math.random() * list.length);
  if (seedKey && lastPick[seedKey] === i) i = (i + 1) % list.length;
  if (seedKey) lastPick[seedKey] = i;
  return list[i];
}

export function quoteFor({ phase = 'idle', done = 0, total = 0, streak = 0, isLunch = false }) {
  if (isLunch) return pickQuote('noon', 'noon');
  if (phase === 'rest') return pickQuote('rest', 'rest');
  if (total > 0 && done >= total) return pickQuote('done', 'done');
  if (phase === 'half') return pickQuote('half', 'half');
  if (phase === 'missed') return pickQuote('missed', 'missed');
  if (streak >= 3) return pickQuote('streak', 'streak');
  if (streak > 0) return pickQuote('comeback', 'comeback');
  return pickQuote('idle', 'idle');
}

export { POOLS };
