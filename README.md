# TADL PDF Embed

A self-contained WordPress plugin for embedding local Media Library PDFs with a Gutenberg block, classic-editor media button, Avada Builder element, Elementor widget, or the `[wp_pdf_embed]` shortcode. PDFs are rendered in the browser with a vendored copy of Mozilla PDF.js; there is no hosted service or subscription.

The viewer includes continuous scrolling, jump-to-page navigation, text search and highlighting, internal and external PDF links, full-screen/mobile behavior, optional downloads, and opt-in view/download counts.

See the usage guide for general instructions or the Avada guide for the full builder workflow. [Usage guide](https://github.com/tadl/tadl-pdf-embed/blob/main/USAGE.md) · [Avada guide](docs/AVADA-USER-GUIDE.md)

## Shortcode

```text
[wp_pdf_embed id="123" width="100%" height="700" page="1" toolbar="true" download="true" continuous="true" search="true" newwindow="true" track="false"]
```

Use `alternative` to link to an equivalent accessible HTML page. Additional mobile attributes are `mobilewidth` and `mobiletext`. Tracking is opt-in, and counts appear in the PDF attachment details in the Media Library.

## Plugin updates

The usage guide explains how to check for updates in WordPress. [Usage guide](https://github.com/tadl/tadl-pdf-embed/blob/main/USAGE.md)

## Development

On a WordPress 6.5 or newer test site, install and activate TADL Site Versions first. [TADL Site Versions catalog page](https://wordpress.tools.tadl.org/plugins/tadl-site-versions)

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
node tests/editor-preview.cjs
# With playwright-core and its Chromium and WebKit browsers available:
node tests/long-document.cjs
```

With the candidate installed and active on a disposable WordPress site, verify tracking authorization with `php tests/tracking.php /path/to/wordpress/wp-load.php`.

For an interactive viewer check, serve the repository over HTTP and open `tests/manual-viewer.html`. The harness uses Mozilla's public PDF.js sample document.

The viewer uses Mozilla’s legacy browser build. Its browser support includes Chrome 125+ and Safari 18+. The web server must serve `.mjs` files with a JavaScript MIME type. [PDF.js browser support](https://github.com/mozilla/pdf.js/wiki/Frequently-Asked-Questions#which-browsers-are-supported)

The two modules in `assets/vendor/pdfjs-6.5.438/` come from the `legacy/build/` directory of the `pdfjs-dist` 6.5.438 npm package. Its `gitHead` matches the upstream release tag. The character maps, fonts, color profiles and image decoders alongside them come from the same package. Keep these assets and their accompanying licenses together when upgrading. The PDF.js license is in `assets/vendor/LICENSE`. [Mozilla release](https://github.com/mozilla/pdf.js/releases/tag/v6.5.438) · [npm package](https://www.npmjs.com/package/pdfjs-dist/v/6.5.438)
