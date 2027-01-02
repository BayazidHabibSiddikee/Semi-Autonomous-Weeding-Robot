# AgriFarma web production

The web release uses Cloudflare Pages Free with a direct upload. The production
branch is `agrifarma-release`; the Pages project is `agrifarma` and the custom
hostname is `agrifarm.swordhall.tech`. No Android package is part of this release.

## Prepare and verify

The `AgriFarma Pages release candidate` GitHub Actions workflow builds the app,
runs the regression suite, checks the hosting artifact and exercises browser
gameplay against the packaged output. Download its `agrifarma-pages-candidate`
artifact only after the workflow succeeds. The artifact contains `dist/` and
`release-metadata/pages-manifest.json`.

The packaging step splits the optional Godot WebAssembly runtime into gzip parts
under the Pages per-file limit. The browser streams and decompresses them during
load. The main farm does not load that runtime until the 3D experience is opened.
Devices reporting 4 GB of memory or less, data saver, and phones without a
memory signal start in the lightweight farm. A saved player choice takes priority.
The manifest records the content hashes needed for a Pages direct upload.

## Release and rollback

Upload the verified files using the Cloudflare Pages direct-upload API or a
scoped Cloudflare Pages credential with Wrangler. Upload the manifest assets,
include `dist/_headers` as the Pages headers configuration, and select
`agrifarma-release` as the production branch. Check the deployment URL before
promoting the same artifact to production. Use the Pages deployment history to
roll back to a previous successful production deployment if needed.

Keep the DNS record for `agrifarm.swordhall.tech` pointed at the Pages project
and verify the custom domain is active in Pages. Do not commit credentials.

## Launch boundaries

Careers are saved locally in the browser. Clearing site data can remove them;
export a save before switching devices or clearing storage. Server economy and
product metrics are disabled in this static deployment. Offline access depends
on the browser having cached the relevant assets first.

The publisher ID and `ads.txt` are provided for account verification. Live
advertising is disabled until the account, site, placement and consent setup are
ready. Android rewarded ads require a separately distributed Android app and
an AdMob integration; this web release does not include an APK. Rewards must be
granted only after the ad provider confirms completion. Review
`docs/REVENUE_OPERATIONS.md` and `docs/PRIVACY_OPERATIONS.md` before enabling ads.
