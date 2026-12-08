=== WP PDF Embed ===
Tags: pdf, embed, document, viewer, block
Requires at least: 6.5
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 1.0.12
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Embed PDFs from the Media Library with a Gutenberg block or classic-editor shortcode. No external service is required.

== Description ==

WP PDF Embed renders local Media Library PDFs in a responsive, self-hosted PDF.js viewer. It includes the quality-of-life features normally associated with paid PDF viewers.

Features:

* PDF Embed block for the block editor.
* "Add PDF Embed" button for the classic editor.
* `[wp_pdf_embed]` shortcode.
* Responsive page rendering with zoom and navigation.
* Continuous page scrolling and direct page-number navigation.
* Text search with highlighted matches.
* Working internal PDF links and configurable external links.
* Optional toolbar and download button.
* Optional view and download counts shown in Media Library details.
* Full-screen viewing and configurable mobile behavior.
* Elementor widget when Elementor is active.
* Native Avada Builder design element when Avada Builder is active.
* Password-protected PDF support.
* No CDN, account, tracking, or subscription.

== Installation ==

1. Install and activate [WP Site Versions](https://wordpress.tools.tadl.org/plugins/wp-site-versions).
2. Copy the `wp-pdf-embed` directory to `/wp-content/plugins/`.
3. Activate "WP PDF Embed" in the Plugins screen.
4. Add a "PDF Embed" block, or click "Add PDF Embed" above the classic editor.

= Updating WP PDF Embed =

Sites running 1.0.5 or earlier need a one-time ZIP upgrade to receive updates from TADL.

1. Download the latest published ZIP (version 1.0.6 or later). [WP PDF Embed downloads](https://wordpress.tools.tadl.org/plugins/wp-pdf-embed)
2. In WordPress, open **Plugins → Add New Plugin → Upload Plugin**, select the ZIP and click **Install Now**.
3. On the comparison screen, choose **Replace current with uploaded**. Under **Plugins → Installed Plugins**, confirm that WP PDF Embed is active and shows the uploaded version.

For subsequent releases, keep WP PDF Embed active. Open **Dashboard → Updates** and click **Check again**. When an update appears, select WP PDF Embed and click **Update Plugins**, or open **Plugins → Installed Plugins** and click **Update now** in its row. To have WordPress install future releases automatically, choose **Enable auto-updates** in that row.

== Shortcode ==

Embed a Media Library PDF:

`[wp_pdf_embed id="123"]`

Configure a Media Library PDF with options:

`[wp_pdf_embed id="123" width="100%" height="700" page="1" toolbar="true" download="true" continuous="true" search="true" newwindow="true" track="false"]`

Supported attributes are `id`, `title`, `alternative`, `width`, `height`, `page`, `toolbar`, `download`, `continuous`, `search`, `newwindow`, `track`, `mobilewidth`, and `mobiletext`. Use `alternative` to link to an equivalent accessible HTML page. A legacy `url` attribute remains available for compatibility, but Media Library attachment IDs are recommended.

== Frequently Asked Questions ==

= Does this send PDFs to another service? =

No. The included PDF.js library renders the file in the visitor's browser.

= Why does a PDF hosted on another domain fail to load? =

Browsers require the remote server to allow your site's origin with CORS headers. Upload the PDF to the WordPress Media Library if you do not control the remote server.

== Changelog ==

= 1.0.12 =
* Verify compatibility with WordPress 7.2.

= 1.0.11 =

* Require WordPress 6.5 and WP Site Versions.

= 1.0.10 =

* Add a reflowed PDF text view, a permanent link to the original PDF, and support for an equivalent accessible HTML version.
* Improve keyboard navigation, focus, search announcements, and narrow-screen controls. Allow browser pinch zoom throughout the viewer.

= 1.0.9 =

* Require an opt-in token when recording PDF views or downloads and keep totals in the Media Library.
* Validate PDF preview URLs before loading them in the block editor.

= 1.0.8 =

* Confirm compatibility with WordPress 7.1.5.

= 1.0.7 =

* Hide the viewer toolbar when Show toolbar is turned off in the block or `toolbar="false"` is used in a shortcode.

= 1.0.6 =

* Enable manual and automatic plugin updates from TADL WordPress Tools.

= 1.0.5 =

* Credit Traverse Area District Library as the plugin author.

= 1.0.4 =

* Update the self-hosted PDF.js viewer to 6.5.438, fixing CVE-2024-4367. Fonts, character maps, color profiles and image decoders are served from the plugin.

= 1.0.3 =

* Improve Avada's PDF selection preview and place document controls in the General tab.
* Prevent Avada theme styles from stretching the viewer's page-number field.

= 1.0.2 =

* Add a native PDF Embed element for Avada Builder and Avada Live.

= 1.0.1 =

* Add repeatable release packaging and version-bump tools.
* Add an end-user guide for site editors and content managers.

= 1.0.0 =

* Initial release.
