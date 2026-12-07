'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

let block;
const component = () => {};
const editContext = {
	window: {
		location: { href: 'https://example.org/wp-admin/post.php' },
		wp: {
			blocks: { registerBlockType: (_name, definition) => { block = definition; } },
			blockEditor: { useBlockProps: props => props, InspectorControls: component },
			components: new Proxy({}, { get: () => component }),
			element: { createElement: (tag, props, ...children) => ({ tag, props, children }), useRef: () => ({ current: null }) },
			i18n: { __: message => message },
		},
	},
	URL,
};

const script = fs.readFileSync(path.join(__dirname, '../block/editor.js'), 'utf8');
vm.runInNewContext(script, editContext);

function find(node, predicate) {
	if (node && predicate(node)) {
		return node;
	}
	return node?.children?.map(child => find(child, predicate)).find(Boolean);
}

function preview(url) {
	return find(block.edit({ attributes: { url, initialPage: 2, height: 600 } }), node => node.tag === 'iframe');
}

assert.equal(preview('/uploads/example.pdf').props.src, 'https://example.org/uploads/example.pdf#page=2');
assert.equal(preview('https://example.com/example.pdf#page=1').props.src, 'https://example.com/example.pdf#page=2');
assert.equal(preview('data:application/pdf;base64,JVBERg=='), undefined);
assert.equal(preview('ftp://example.org/example.pdf'), undefined);
assert.equal(preview('https://'), undefined);
assert.equal(preview(''), undefined);

const populated = block.edit({ attributes: {
	url: '/uploads/example.pdf', title: 'Synthetic schedule', initialPage: 2, height: 600,
	alternativeUrl: '/accessible-schedule/',
} });
assert.equal(find(populated, node => node.tag === 'iframe').props.title, 'Synthetic schedule');
assert.equal(find(populated, node => node.tag === 'a').props.href, 'https://example.org/uploads/example.pdf#page=2');
assert.equal(find(populated, node => node.props?.label === 'Accessible version URL').props.value, '/accessible-schedule/');
console.log('PDF Embed editor preview checks passed.');
