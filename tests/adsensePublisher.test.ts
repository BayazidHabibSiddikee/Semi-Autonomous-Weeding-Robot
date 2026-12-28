import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { loadAdsense } from '../src/services/adsenseLoader';

it('matches the site verification tag, seller record and the single consent-gated loader', async () => {
  const html = readFileSync('index.html','utf8');
  const client = html.match(/name="google-adsense-account" content="(ca-pub-\d{16})"/)?.[1];
  expect(client).toBeTruthy();
  expect(html).not.toContain('adsbygoogle.js');
  expect(readFileSync('public/ads.txt','utf8').split('\n')).toContain(
    'google.com, '+client!.slice(3)+', DIRECT, f08c47fec0942fa0');
  const scripts: HTMLScriptElement[] = [];
  vi.stubGlobal('window',{setTimeout,clearTimeout});
  vi.stubGlobal('document',{createElement:()=>({dataset:{}}),
    head:{appendChild:(s:HTMLScriptElement)=>scripts.push(s)}});
  try {
    const first=loadAdsense(client!), second=loadAdsense(client!);
    expect(scripts).toHaveLength(1);
    const script=scripts[0];
    expect(script.src).toBe('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+client);
    expect(script.crossOrigin).toBe('anonymous');
    expect(script.async).toBe(true);
    script.onload!(new Event('load'));
    await Promise.all([first,second]);
  } finally {vi.unstubAllGlobals();}
});
