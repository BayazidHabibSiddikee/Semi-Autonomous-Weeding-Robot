let loading: Promise<void> | undefined;
let loadedClient = '';

export function loadAdsense(client: string, options: { rewardedSlot?: string; test?: boolean } = {}): Promise<void> {
  if (!/^ca-pub-\d+$/.test(client)) return Promise.reject(new Error('Invalid AdSense publisher ID.'));
  if (loadedClient && loadedClient !== client) return Promise.reject(new Error('AdSense publisher IDs must match.'));
  if (loading) return loading;
  loadedClient = client;
  loading = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.async = true; script.crossOrigin = 'anonymous';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
    script.dataset.agrifarmaAdsense = 'true';
    if (options.rewardedSlot) script.dataset.admobRewardedSlot = options.rewardedSlot;
    if (options.test) script.dataset.adbreakTest = 'on';
    const timer = window.setTimeout(() => fail(), 12000);
    const fail = () => { clearTimeout(timer); script.remove(); loading = undefined; loadedClient = ''; reject(new Error('AdSense could not load.')); };
    script.onload = () => { clearTimeout(timer); resolve(); };
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loading;
}
