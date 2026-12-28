# Free web hosting

The static, local-first release can be packaged with `npm run release:bundle`.
It builds with a 1,152 MB Node heap limit by default, validates required files,
and creates `releases/agrifarma-web.zip`. The archive contains the
`agrifarma/` website, a short deployment guide and SHA-256 checksums.

## Cloudflare

Use a Cloudflare account with access to the domain. Deploy the generated
`releases/agrifarma-web/agrifarma/` directory as a static-assets Worker using
the current [Cloudflare instructions](https://developers.cloudflare.com/workers/static-assets/).
The official CLI supports deploying a prebuilt static directory with
`cf deploy <directory>`. Check the intended Worker name and account in the
deployment preview before publishing. Do not overwrite an existing Worker.
After deployment, add the custom domain to that Worker in the dashboard.
Cloudflare supplies the DNS and certificate setup. Check the site over HTTPS.

Cloudflare's free allowances have limits. Check the account's plan and usage
before enabling paid products. No billing or DNS changes are made by packaging.

## Configuration

Edit `.env.production` for the support email and web settings. The public
domain also appears in `index.html`, `public/robots.txt` and
`public/sitemap.xml`. Update `public/privacy.html` for the operator contact.
The Android URL is in `webview_android/gradle.properties`. No APK is built.

The bundle disables server economy, rewarded ads, consent integrations and
optional metrics. Career progress is local to the browser. For monetized
production, complete `docs/LAUNCH_HANDOFF.md` and run
`npm run release:preflight` and `npm run release:web` before deployment.
Cloudflare hosting alone does not deploy Firebase Functions or Firestore rules.
