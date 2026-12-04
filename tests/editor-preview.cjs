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
			element: { createElement: (tag, props, ...children) => ({ tag, props, children }) },
			i18n: { __: message => message },
		},
	},
	URL,
};

const script = fs.readFileSync(path.join(__dirname, '../block/editor.js'), 'utf8');
vm.runInNewContext(script, editContext);

function iframe(node) {
	if (node.tag === 'iframe') {
		return node;
	}
	return node.children?.map(iframe).find(Boolean);
}

function preview(url) {
	return iframe(block.edit({ attributes: { url, initialPage: 2, height: 600 } }));
}

assert.equal(preview('/uploads/example.pdf').props.src, 'https://example.org/uploads/example.pdf#page=2');
assert.equal(preview('https://example.com/example.pdf#page=1').props.src, 'https://example.com/example.pdf#page=2');
assert.equal(preview('data:application/pdf;base64,JVBERg=='), undefined);
assert.equal(preview('ftp://example.org/example.pdf'), undefined);
assert.equal(preview('https://'), undefined);
assert.equal(preview(''), undefined);
console.log('PDF Embed editor preview checks passed.');
