import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { expect, it, vi } from 'vitest';
import { marked } from 'marked';
import { buildPages } from '../scripts/build-pages.js';

const read = (path) => readFile(resolve(path), 'utf8');

const parse = (html) => {
	const template = document.createElement('template');
	template.innerHTML = html;
	return template.content;
};

it('authors permanent Code-first tabs on every full demo without moving live fields', async () => {
	for (const name of ['index', 'esm', 'unpkg']) {
		const doc = parse(await read(`demo/${name}.html`));
		expect(doc.querySelector('#demo-tabs-controls button')).not.toBeNull();
		expect(doc.querySelector('#demo-tabs-status')).not.toBeNull();
		for (const pair of doc.querySelectorAll('.code-demo-pair')) {
			const host = pair.querySelector(
				':scope > tabbed-interface[data-demo-tabs]',
			);
			expect(host).not.toBeNull();
			expect(host.getAttribute('presentation')).toBe('linear');
			expect(
				host.querySelector(':scope > [data-demo-tab="code"]').hidden,
			).toBe(true);
			expect(
				host.querySelector(':scope > [data-demo-tab="live"]').hidden,
			).toBe(true);
			expect(
				host.querySelector(':scope > micro-lighter > pre'),
			).not.toBeNull();
			expect(
				host.querySelector(':scope > .demo form-obfuscator'),
			).not.toBeNull();
		}
	}
});

it('gives each code/live walkthrough its own unique heading destination', async () => {
	for (const name of ['index', 'esm', 'unpkg']) {
		const doc = parse(await read(`demo/${name}.html`));
		const ids = [...doc.querySelectorAll('[id]')].map((node) => node.id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const pair of doc.querySelectorAll('.code-demo-pair')) {
			let block = pair.parentElement;
			while (block && !block.querySelector(':scope > h2, :scope > h3')) {
				block = block.parentElement;
			}
			expect(block).not.toBeNull();
			expect(block.id).toMatch(/^[a-z][a-z0-9-]+$/);
			expect(block.querySelectorAll('.code-demo-pair')).toHaveLength(1);
			expect(block.querySelector(':scope > p')).not.toBeNull();
		}
	}
});

it('links demo API references to real README headings', async () => {
	const readme = await read('README.md');
	const anchors = [...readme.matchAll(/^#{1,6} (.+)$/gm)].map((match) =>
		match[1]
			.toLowerCase()
			.replace(/[^\w -]/g, '')
			.replaceAll(' ', '-'),
	);
	for (const name of ['index', 'esm', 'unpkg']) {
		const doc = parse(await read(`demo/${name}.html`));
		for (const link of doc.querySelectorAll('a[href*="README.md#"]')) {
			expect(anchors).toContain(link.getAttribute('href').split('#')[1]);
		}
	}
});

it('shows the actual CDN module registration in runnable script wrappers', async () => {
	for (const name of ['esm', 'unpkg']) {
		const doc = parse(await read(`demo/${name}.html`));
		const executed = [
			...doc.querySelectorAll('script[type="module"]:not([src])'),
		]
			.map((script) => script.textContent.trim())
			.join('\n');
		const shown = doc.querySelector('pre code').textContent;
		const displayedScript = shown.match(
			/<script type="module">([\s\S]*?)<\/script>/,
		);
		expect(displayedScript).not.toBeNull();
		const normalize = (code) => code.replace(/\s+/g, ' ').trim();
		expect(normalize(displayedScript[1])).toBe(normalize(executed));
	}
});

it('keeps the basic fictional reference and scoped event example reproducible', async () => {
	const doc = parse(await read('demo/index.html'));
	const basic = doc.getElementById('basic-obfuscation');
	expect(basic).not.toBeNull();
	const input = basic.querySelector('.demo input');
	expect(input.name).toBe('reference');
	expect(input.value).toBe('DEMO-1234');
	const events = doc.getElementById('event-handling');
	expect(events).not.toBeNull();
	const shown = events.querySelector('pre code').textContent;
	expect(shown).toContain('<form-obfuscator id="event-obfuscator">');
	expect(shown).toContain("root.querySelector('#event-obfuscator')");
	// The displayed example must attach listeners after its instance exists.
	expect(shown.indexOf('<form-obfuscator')).toBeLessThan(
		shown.indexOf('<script type="module">'),
	);
});

it('trims block-edge margins inside demo sections', async () => {
	expect(await read('demo/demo-shell.css')).toMatch(
		/\.demo-section(?:,\s*\.api-reference)?\s*\{[^}]*\bmargin-trim:\s*block;/,
	);
});

it('retains surface pairs without accent focus, faded controls, or forced-color prose overrides', async () => {
	const css = await read('demo/styles.css');
	expect(css).not.toMatch(/GrayText|ActiveText|Highlight|SelectedItem/);
	expect(css).not.toMatch(/:focus-visible|opacity:|forced-color-adjust/);
	const shared = await read('demo/demo-shell.css');
	expect(shared).toMatch(
		/code\s*\{[^}]*background-color:\s*Canvas;[^}]*color:\s*CanvasText/s,
	);
	expect(shared).toMatch(/\.demo\s*\{[^}]*color:\s*CanvasText/s);
	expect(shared).toMatch(/\.note\s*\{[^}]*background:\s*Canvas;/s);
	expect(shared).toMatch(/\.note\s*\{[^}]*color:\s*CanvasText/s);
	expect(shared).toContain('prefers-contrast: more');
});

it('provides paired examples, fallback guidance, and credits on every import page', async () => {
	for (const name of ['index', 'esm', 'unpkg']) {
		const html = await read(`demo/${name}.html`);
		expect(html).toContain('class="code-demo-pair"');
		expect(html).toContain('class="demo"');
		expect(html).toContain('<footer>');
		expect(html).toContain('<noscript>');
		expect(html).not.toMatch(/<pre>/);
		expect(html).toContain('not encryption');
		expect(html).toContain(
			'https://github.com/aarongustafson/form-obfuscator/blob/main/README.md',
		);
	}
});

it('preserves release scripts, versioned class import, and guarded registration', async () => {
	const pkg = JSON.parse(await read('package.json'));
	expect(pkg.scripts.version).toBe(
		'node scripts/update-demo-versions.js && npm run examples:build -- --stage && git add examples/esm/registration.html',
	);
	expect(pkg.scripts.postversion).toBe('git push --follow-tags');
	expect(await read('demo/esm.html')).toContain(
		`form-obfuscator@${pkg.version}/form-obfuscator.js`,
	);
	expect(await read('demo/unpkg.html')).toContain(
		'form-obfuscator@latest/define.js?module',
	);
	expect(await read('form-obfuscator.js')).not.toMatch(
		/Canvas|ButtonFace|Highlight|createElement\(['"]style/,
	);
});

it('pairs the generated README page and retains native link colors', async () => {
	const builder = await read('scripts/build-pages.js');
	expect(builder).toContain('color:CanvasText;background:Canvas');
	expect(builder).toContain('color:LinkText');
	expect(builder).not.toContain('hotpink');
	const workflow = await read('.github/workflows/pages.yml');
	expect(workflow).toContain('run: npm run pages:build');
	expect(workflow).toContain("path: '_site'");
	expect(workflow).toContain('needs: build');
});

it('retains the version helper without bumping, staging, tagging, or pushing', async () => {
	const before = await read('demo/esm.html');
	execFileSync(process.execPath, ['scripts/update-demo-versions.js']);
	expect(await read('demo/esm.html')).toBe(before);
	const publish = await read('.github/workflows/publish.yml');
	expect(publish).toContain('npm publish --provenance --access public');
	expect(publish).toContain('npm publish --dry-run --access public');
	expect(publish).toContain('test "$GITHUB_REF_NAME" = "$expected_tag"');
});

for (const failing of [false, true]) {
	it(`README conversion ${failing ? 'failure stops deployment' : 'success preserves focusable code and proceeds'}`, async () => {
		const fixture = await mkdtemp(resolve(tmpdir(), 'obfuscator-pages-'));
		let parser;
		try {
			for (const file of [
				'examples',
				'demo',
				'package.json',
				'README.md',
				'LICENSE',
				'index.js',
				'define.js',
				'form-obfuscator.js',
				'custom-elements.json',
			])
				await cp(resolve(file), resolve(fixture, file), {
					recursive: true,
				});
			await mkdir(resolve(fixture, '_site'));
			await writeFile(
				resolve(fixture, '_site/previous.txt'),
				'Previous working site.',
			);
			if (failing) {
				parser = vi
					.spyOn(marked, 'parse')
					.mockRejectedValueOnce(new Error('Conversion failed'));
				await expect(buildPages({ cwd: fixture })).rejects.toThrow(
					'Conversion failed',
				);
				expect(
					await readFile(
						resolve(fixture, '_site/previous.txt'),
						'utf8',
					),
				).toBe('Previous working site.');
				await expect(
					readFile(resolve(fixture, '_site/index.html')),
				).rejects.toMatchObject({ code: 'ENOENT' });
			} else {
				const output = await buildPages({ cwd: fixture });
				const html = await readFile(
					resolve(output, 'index.html'),
					'utf8',
				);
				expect(html).toContain('<pre tabindex="0"><code');
				expect(html).not.toContain('<pre>');
				for (const file of [
					'package.json',
					'examples/index.json',
					'scripts/build-pages.js',
				])
					await expect(
						readFile(resolve(output, file)),
					).rejects.toMatchObject({ code: 'ENOENT' });
				expect(
					await readFile(
						resolve(output, 'examples/event-handling/behavior.js'),
						'utf8',
					),
				).toBe(await read('examples/event-handling/behavior.js'));
			}
		} finally {
			parser?.mockRestore();
			await rm(fixture, { recursive: true, force: true });
		}
	});
}

it('keeps Field/Mark assertions outside the native-button expected failure', async () => {
	const browserTests = await read('test/browser/colors.spec.js');
	const normalTest = browserTests.match(
		/test\(`\$\{name\} \$\{colorScheme\}: Field\/Mark text contrast`,([\s\S]*?)\n\t\t}\);/,
	);
	expect(normalTest).not.toBeNull();
	expect(normalTest[1]).not.toContain('test.fail');
	expect(normalTest[1]).toContain('assertTextContrast');
});
