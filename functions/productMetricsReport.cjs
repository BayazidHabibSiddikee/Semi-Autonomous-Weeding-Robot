const EVENT_NAMES=['session_started','hint_requested','hint_granted','hint_unavailable','career_level_completed'];
function summarizeMetrics(documents) {
  const platforms={ web:{}, android:{} };
  for (const platform of Object.keys(platforms)) {
    platforms[platform]=Object.fromEntries(EVENT_NAMES.map(name=>[name,0]));
    platforms[platform].levels={};
  }
  for (const doc of documents) {
    if (!doc || typeof doc !== 'object') continue;
    for (const platform of Object.keys(platforms)) {
      for (const event of EVENT_NAMES) {
        const key=platform+'_'+event;
        if (event==='career_level_completed') {
          for (let level=2;level<=10;level++) {
            const n=doc[key+'_'+level];
            if (!Number.isSafeInteger(n) || n<0) continue;
            platforms[platform][event]+=n;
            platforms[platform].levels[level]=(platforms[platform].levels[level] ?? 0)+n;
          }
        } else {
          const n=doc[key];
          if (Number.isSafeInteger(n) && n>=0) platforms[platform][event]+=n;
        }
      }
    }
  }
  for (const p of Object.values(platforms)) {
    p.hintGrantRatio=p.hint_requested ? p.hint_granted/p.hint_requested : null;
  }
  return platforms;
}
module.exports={summarizeMetrics};
