import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { buildExamples } from '../scripts/build-examples.js';

const read = (file) => readFile(resolve(file), 'utf8');

it('publishes the authored examples and their scoped behavior as one catalog', async () => {
	const catalog = JSON.parse(await read('examples/catalog.json'));
	const pkg = JSON.parse(await read('package.json'));
	expect(catalog.component.package).toBe(pkg.name);
	expect(catalog.component.version).toBe(pkg.version);
	expect(catalog.examples.map(({ id }) => id)).toEqual([
		'basic-obfuscation',
		'custom-characters',
		'pattern-obfuscation',
		'maximum-display-length',
		'custom-replacer',
		'card-replacer',
		'email-domain-replacer',
		'limited-pattern-display',
		'real-world-example',
		'event-handling',
		'manual-registration',
		'guarded-registration',
	]);
	expect(pkg.exports['./examples/catalog.json']).toBe(
		'./examples/catalog.json',
	);
	expect(pkg.files).toContain('examples/catalog.json');
	const events = catalog.examples.find(({ id }) => id === 'event-handling');
	expect(events.behaviorPath).toBe('../examples/event-handling/behavior.js');
	expect(events.behavior).toContain('export function mount(root)');
	expect(events.html).not.toContain('<script');
	const pair = catalog.examples.find(({ id }) => id === 'custom-replacer');
	expect(pair.html).not.toContain('customReplacer');
	expect(pair.html).toContain('replacer=');
});

it('rebuilds and stages versioned catalog and CDN output in an isolated release fixture', async () => {
	const root = await mkdtemp(resolve(tmpdir(), 'obfuscator-release-'));
	try {
		for (const file of [
			'examples',
			'demo',
			'package.json',
			'index.js',
			'define.js',
			'form-obfuscator.js',
			'custom-elements.json',
		])
			await cp(resolve(file), resolve(root, file), { recursive: true });
		await mkdir(resolve(root, 'scripts'));
		await cp(
			'scripts/update-demo-versions.js',
			resolve(root, 'scripts/update-demo-versions.js'),
		);
		const pkg = JSON.parse(
			await readFile(resolve(root, 'package.json'), 'utf8'),
		);
		pkg.version = '3.2.1-test.0';
		await writeFile(resolve(root, 'package.json'), JSON.stringify(pkg));
		execFileSync('git', ['init', '--quiet'], { cwd: root });
		execFileSync(process.execPath, ['scripts/update-demo-versions.js'], {
			cwd: root,
		});
		const outputs = await buildExamples({ cwd: root, stage: true });
		execFileSync('git', ['add', 'examples/esm/registration.html'], {
			cwd: root,
		});
		for (const file of ['demo/esm.html', 'examples/catalog.json']) {
			const staged = execFileSync('git', ['show', `:${file}`], {
				cwd: root,
				encoding: 'utf8',
			});
			expect(staged).toBe(outputs.get(file));
			expect(staged).toContain('@3.2.1-test.0/');
		}
		expect(
			execFileSync('git', ['show', ':examples/esm/registration.html'], {
				cwd: root,
				encoding: 'utf8',
			}),
		).toContain('@3.2.1-test.0/');
		expect(pkg.scripts.postversion).toBe('git push --follow-tags');
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});
