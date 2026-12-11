<?php
/**
 * Verify tracking against a disposable WordPress installation with the candidate plugin active.
 * Run: php tests/tracking.php /path/to/wordpress/wp-load.php
 *
 * @package WP_PDF_Embed
 */

namespace TADL\PdfEmbed\Tests;

if ( 'cli' !== PHP_SAPI ) {
	exit;
}
if ( 2 !== $argc || ! is_file( $argv[1] ) ) {
	fwrite( STDERR, "Usage: php tests/tracking.php /path/to/wordpress/wp-load.php\n" );
	exit( 1 );
}
require $argv[1];

class AjaxComplete extends \RuntimeException {}

function check( $condition, $message ) {
	if ( ! $condition ) {
		throw new \RuntimeException( $message );
	}
}

function viewer_token( $html, $event ) {
	preg_match( '/data-track-' . $event . '="([a-f0-9]{64})"/', $html, $matches );
	return $matches[1] ?? '';
}

function record( $post_data ) {
	$_POST = $post_data;
	http_response_code( 200 );
	ob_start();
	try {
		do_action( 'wp_ajax_nopriv_wp_pdf_embed_track' );
		throw new \RuntimeException( 'WordPress did not finish the tracking request.' );
	} catch ( AjaxComplete $complete ) {
		return array( http_response_code(), json_decode( ob_get_contents(), true ) );
	} finally {
		ob_end_clean();
	}
}

check( has_action( 'wp_ajax_nopriv_wp_pdf_embed_track' ), 'Activate the candidate plugin before testing.' );
add_filter( 'wp_doing_ajax', '__return_true' );
add_filter(
	'wp_die_ajax_handler',
	static function () {
		return static function () {
			throw new AjaxComplete();
		};
	}
);

$attachment_ids = array();
try {
	foreach ( array( 'tracked', 'untracked' ) as $name ) {
		$id = wp_insert_attachment(
			array(
				'post_title'     => 'PDF Embed tracking fixture ' . $name,
				'post_mime_type' => 'application/pdf',
				'guid'           => 'https://example.org/' . $name . '.pdf',
			),
			false,
			0,
			true
		);
		check( is_int( $id ) && $id > 0, 'Could not create a synthetic attachment.' );
		$attachment_ids[] = $id;
	}
	list( $tracked, $untracked ) = $attachment_ids;

	$html           = do_shortcode( '[wp_pdf_embed id="' . $tracked . '" track="true"]' );
	$view_token     = viewer_token( $html, 'view' );
	$download_token = viewer_token( $html, 'download' );
	check( '' !== $view_token && '' !== $download_token && $view_token !== $download_token, 'An opted-in embed authorizes each enabled event separately.' );
	$html = do_shortcode( '[wp_pdf_embed id="' . $untracked . '"]' );
	check( '' === viewer_token( $html, 'view' ) && '' === viewer_token( $html, 'download' ), 'Tracking is disabled by default.' );
	$html = do_shortcode( '[wp_pdf_embed id="' . $untracked . '" track="true" download="false"]' );
	check( '' !== viewer_token( $html, 'view' ) && '' === viewer_token( $html, 'download' ), 'A disabled download control emits no download token.' );

	$event = array( 'attachment_id' => (string) $tracked, 'event' => 'view' );
	check( 403 === record( $event )[0], 'An event must include a token.' );
	check( 403 === record( $event + array( 'token' => $download_token ) )[0], 'A download token cannot be used for a view.' );
	$event['attachment_id'] = (string) $untracked;
	check( 403 === record( $event + array( 'token' => $view_token ) )[0], 'A token cannot be used for a different attachment.' );
	check( '' === get_post_meta( $untracked, '_wp_pdf_embed_views', true ), 'Rejected events leave counts untouched.' );

	$event['attachment_id'] = (string) $tracked;
	check( array( 200, array( 'success' => true ) ) === record( $event + array( 'token' => $view_token ) ), 'An authorized view succeeds without returning counts.' );
	check( 1 === (int) get_post_meta( $tracked, '_wp_pdf_embed_views', true ), 'Only the authorized view is counted.' );
	// Simulate a second worker committing after this process primed its metadata cache.
	global $wpdb;
	$wpdb->update( $wpdb->postmeta, array( 'meta_value' => '2' ), array( 'post_id' => $tracked, 'meta_key' => '_wp_pdf_embed_views' ) );
	check( 200 === record( $event + array( 'token' => $view_token ) )[0], 'Another view succeeds.' );
	check( 3 === (int) get_post_meta( $tracked, '_wp_pdf_embed_views', true ), 'Preserve concurrent increments and evict the stale metadata cache.' );
	$event['event'] = 'download';
	// The other worker creates its first counter between core's uniqueness check and INSERT.
	$peer = static function ( $post_id, $key ) use ( $wpdb, $tracked ) {
		if ( $tracked === $post_id && '_wp_pdf_embed_downloads' === $key ) {
			$wpdb->insert( $wpdb->postmeta, array( 'post_id' => $post_id, 'meta_key' => $key, 'meta_value' => '1' ) );
		}
	};
	add_action( 'add_post_meta', $peer, 10, 2 );
	check( array( 200, array( 'success' => true ) ) === record( $event + array( 'token' => $download_token ) ), 'An authorized download succeeds.' );
	remove_action( 'add_post_meta', $peer, 10 );
	check( array( '2' ) === get_post_meta( $tracked, '_wp_pdf_embed_downloads' ), 'Keep both simultaneous downloads in one counter.' );

	echo "PDF Embed tracking checks passed.\n";
} finally {
	foreach ( $attachment_ids as $id ) {
		wp_delete_attachment( $id, true );
	}
}
