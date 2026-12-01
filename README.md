# WP PDF Embed

A self-contained WordPress plugin for embedding local Media Library PDFs with a Gutenberg block, classic-editor media button, Avada Builder element, Elementor widget, or the `[wp_pdf_embed]` shortcode. PDFs are rendered in the browser with a vendored copy of Mozilla PDF.js; there is no hosted service or subscription.

The viewer includes continuous scrolling, jump-to-page navigation, text search and highlighting, internal and external PDF links, full-screen/mobile behavior, optional downloads, and opt-in view/download counts.

See [`docs/USER-GUIDE.md`](docs/USER-GUIDE.md) for general instructions or [`docs/AVADA-USER-GUIDE.md`](docs/AVADA-USER-GUIDE.md) for the complete Avada workflow.

## Shortcode

```text
[wp_pdf_embed id="123" width="100%" height="700" page="1" toolbar="true" download="true" continuous="true" search="true" newwindow="true" track="false"]
```

Additional mobile attributes are `mobilewidth`, `mobiletext`, and `disablezoom`. Tracking is deliberately opt-in; counts appear in the PDF attachment details in the Media Library.

## Updating WP PDF Embed

Sites running 1.0.5 or earlier need a one-time ZIP upgrade to receive updates from TADL.

1. Download the latest published ZIP (version 1.0.6 or later). [WP PDF Embed downloads](https://wordpress.tools.tadl.org/plugins/wp-pdf-embed)
2. In WordPress, open **Plugins → Add New Plugin → Upload Plugin**, select the ZIP and click **Install Now**.
3. On the comparison screen, choose **Replace current with uploaded**. Under **Plugins → Installed Plugins**, confirm that WP PDF Embed is active and shows the uploaded version.

For subsequent releases, keep WP PDF Embed active. Open **Dashboard → Updates** and click **Check again**. When an update appears, select WP PDF Embed and click **Update Plugins**, or open **Plugins → Installed Plugins** and click **Update now** in its row. To have WordPress install future releases automatically, choose **Enable auto-updates** in that row.

## Development

There is no JavaScript build step. Install this directory directly as a plugin, or create a clean release ZIP in `dist/`:

```sh
./scripts/build-release.sh
```

The release contains the plugin runtime files, `README.md`, and WordPress `readme.txt`. Development scripts, tests, and the `docs/` directory are excluded.

Update all plugin version fields before building a new release:

```sh
./scripts/bump-version.sh 1.0.1
./scripts/build-release.sh
```

Add the release notes to the changelog in `readme.txt` before committing the version bump.

Run basic syntax checks:

```sh
find . -name '*.php' -not -path './node_modules/*' -exec php -l {} \;
node --check assets/js/viewer.js
node --check assets/js/classic-editor.js
node --check block/editor.js
```

For an interactive viewer check, serve the repository over HTTP and open `tests/manual-viewer.html`. The harness uses Mozilla's public PDF.js sample document.

The viewer uses Mozilla’s legacy browser build. Its browser support includes Chrome 125+ and Safari 18+. The web server must serve `.mjs` files with a JavaScript MIME type. [PDF.js browser support](https://github.com/mozilla/pdf.js/wiki/Frequently-Asked-Questions#which-browsers-are-supported)

The two modules in `assets/vendor/pdfjs-6.5.438/` come from the `legacy/build/` directory of the `pdfjs-dist` 6.5.438 npm package. Its `gitHead` matches the upstream release tag. The character maps, fonts, color profiles and image decoders alongside them come from the same package. Keep these assets and their accompanying licenses together when upgrading. The PDF.js license is in `assets/vendor/LICENSE`. [Mozilla release](https://github.com/mozilla/pdf.js/releases/tag/v6.5.438) · [npm package](https://www.npmjs.com/package/pdfjs-dist/v/6.5.438)
