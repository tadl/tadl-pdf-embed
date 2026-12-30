'use strict';

// Exercise the packaged viewer and worker without downloading a sample PDF.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit } = require('playwright-core');

function documentBytes(count) {
	const pages = Array.from({ length: count }, (_, i) => (i + 5) + ' 0 R');
	// Each font change forces a separate PDF.js item, even within a single word.
	const stream = 'BT /F1 14 Tf 54 690 Td (Book Book Book Book Book) Tj ' +
		'0 -30 Td (Library ) Tj /F1 15 Tf (ca) Tj /F1 14 Tf (rd.) Tj ' +
		'0 -30 Td (Library card.) Tj ET\n';
	const objects = [
		'<< /Type /Catalog /Pages 2 0 R >>',
		'<< /Type /Pages /Kids [' + pages.join(' ') + '] /Count ' + count + ' >>',
		'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
		'<< /Length ' + stream.length + ' >>\nstream\n' + stream + 'endstream',
		...pages.map(() => '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents 4 0 R >>'),
	];
	let body = '%PDF-1.4\n';
	let xref = 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n';
	objects.forEach((object, index) => {
		xref += String(body.length).padStart(10, '0') + ' 00000 n \n';
		body += (index + 1) + ' 0 obj\n' + object + '\nendobj\n';
	});
	return Buffer.from(body + xref + 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + body.length + '\n%%EOF\n');
}

async function check(browser, continuous) {
	const page = await browser.newPage({ reducedMotion: 'reduce' });
	const errors = [];
	page.on('pageerror', error => errors.push(error.message));
	page.setDefaultTimeout(12000);
	const html = fs.readFileSync(path.join(__dirname, 'manual-viewer.html'), 'utf8')
		.replace(/https:\/\/mozilla.github.io\/[^"]+/g, '/test.pdf')
		.replace('data-page="1"', 'data-page="17"')
		.replace('data-continuous="true"', 'data-continuous="' + continuous + '"');
	await page.route('**/*', route => {
		const { pathname } = new URL(route.request().url());
		if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: html });
		if (pathname === '/test.pdf') return route.fulfill({ contentType: 'application/pdf', body: documentBytes(200) });
		if (!pathname.startsWith('/assets/')) return route.abort();
		const asset = path.join(__dirname, '..', pathname);
		return route.fulfill({ path: asset, ...(pathname.endsWith('.mjs') ? { contentType: 'application/javascript' } : {}) });
	});
	try {
		await page.goto('https://example.test/');
		const jump = page.locator('.wp-pdf-embed__page-input');
		const waitForPage = number => page.waitForFunction(n => {
			const canvas = document.querySelector('[data-page-number="' + n + '"] canvas');
			return canvas?.width && canvas.getContext('2d').getImageData(0, 0, 1, 1).data[3];
		}, number);
		await waitForPage(17);
		assert.equal(await page.locator('.wp-pdf-embed').evaluate(el => el.offsetHeight), 700);
		const firstPaint = await page.evaluate(() => Math.round(performance.now()));
		for (const number of [45, 99, 187, 120]) {
			await jump.fill(String(number));
			await jump.press('Enter');
			await waitForPage(number);
		}
		await page.waitForFunction(() => document.querySelector('[data-page-number="17"] canvas').width === 0);
		const retained = await page.evaluate(() => Array.from(document.querySelectorAll('canvas')).filter(c => c.width > 0).length);
		assert.ok(retained > 0 && retained < 8, 'Keep canvas buffers near the viewport only.');
		await page.locator('.wp-pdf-embed__search-toggle').click();
		const start = Date.now();
		await page.locator('.wp-pdf-embed__search-input').fill('Book');
		await page.getByText('Match 1 of 1000 on page 1', { exact: true }).waitFor();
		const search = Date.now() - start;
		await waitForPage(1);
		const next = page.locator('.wp-pdf-embed__search-next');
		for (let i = 0; i < 5; i++) await next.click();
		await page.getByText('Match 6 of 1000 on page 2', { exact: true }).waitFor();
		await waitForPage(2);
		assert.equal(await page.locator('.wp-pdf-embed__highlight.is-current').count(), 1);
		await page.locator('.wp-pdf-embed__search-input').fill('library card.');
		await page.getByText('Match 1 of 400 on page 1', { exact: true }).waitFor();
		const current = page.locator('.wp-pdf-embed__highlight.is-current');
		assert.equal(await current.count(), 3, 'Highlight every fragment of one phrase.');
		await next.click();
		await page.getByText('Match 2 of 400 on page 1', { exact: true }).waitFor();
		assert.equal(await current.count(), 1, 'Move to the next whole match, not the next fragment.');
		await next.click();
		await page.getByText('Match 3 of 400 on page 2', { exact: true }).waitFor();
		await waitForPage(2);
		assert.equal(await current.count(), 3);
		await page.locator('.wp-pdf-embed__search-input').fill('card. Library');
		await page.getByText('Match 1 of 200 on page 1', { exact: true }).waitFor();
		assert.equal(await current.count(), 3, 'Find a wrapped phrase on the same page.');
		await page.locator('.wp-pdf-embed__search-input').fill('library card?');
		await page.getByText('No matches found', { exact: true }).waitFor();
		assert.equal(await current.count(), 0);
		await page.locator('.wp-pdf-embed__text-toggle').click();
		await page.waitForFunction(() => document.querySelectorAll('.wp-pdf-embed__text-page').length === 200);
		assert.deepEqual(errors, []);
		console.log(browser.browserType().name(), { continuous, firstPaint, retained, search });
	} finally {
		await page.close();
	}
}

(async () => {
	for (const engine of [chromium, webkit]) {
		const browser = await engine.launch();
		try {
			await check(browser, true);
			await check(browser, false);
		} finally {
			await browser.close();
		}
	}
})().catch(error => {
	console.error(error);
	process.exitCode = 1;
});
