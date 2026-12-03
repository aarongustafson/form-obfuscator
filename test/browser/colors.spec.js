import { readFile } from 'node:fs/promises';
import { get } from 'node:http';
import { test, expect } from '@playwright/test';
import { readDemoStyles } from './demo-fixture.js';

test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => {
		localStorage.setItem('web-component-demo-tabs', 'off');
	});
	for (const file of ['define.js', 'tabbed-interface.js']) {
		await page.route(
			`https://cdn.jsdelivr.net/npm/@aarongustafson/tabbed-interface@3.2.0/${file}`,
			async (route) =>
				route.fulfill({
					contentType: 'text/javascript',
					body: await readFile(
						new URL(
							`../../node_modules/@aarongustafson/tabbed-interface/${file}`,
							import.meta.url,
						),
						'utf8',
					),
				}),
		);
	}
	await page.route(
		'https://cdn.jsdelivr.net/npm/microlighter@2.2.0/dist/**',
		(route) => route.abort(),
	);
});

const read = (path) =>
	readFile(new URL(`../../${path}`, import.meta.url), 'utf8');
const source = await read('form-obfuscator.js');
const definition = await read('define.js');
const css = await readDemoStyles();
const pages = ['index', 'esm', 'unpkg'];
const fieldMarkSurfaces =
	'pre, pre code, mark, input:not([type="hidden"]), .note, .note code';
const buttonSurfaces = 'h1, code:not(pre code):not(.note code), button, output';
const tokens = [
	'Canvas',
	'CanvasText',
	'ButtonFace',
	'ButtonText',
	'Field',
	'FieldText',
	'Mark',
	'MarkText',
];
// Read-only study fixtures: 62 observations, 19 distinct palettes. Preserve alpha.
// github.com/aarongustafson/system-color-study, November 2026 captures.
const palettes = [
	['#ffffff', '#000000', '#efefef', '#000000', '#ffffff', '#000000'],
	['#121212', '#ffffff', '#6b6b6b', '#ffffff', '#3b3b3b', '#ffffff'],
	['#ffffff', '#000000', '#e9e9ed', '#000000', '#ffffff', '#000000'],
	['#1c1b22', '#fbfbfe', '#2b2a33', '#fbfbfe', '#2b2a33', '#fbfbfe'],
	['#ffffff', '#000000', '#c0c0c0', '#000000d8', '#ffffff', '#000000d8'],
	['#1e1e1e', '#ffffff', '#ffffff3f', '#ffffffd8', '#ffffff3f', '#ffffffd8'],
	['#ffffff', '#000000', '#f0f0f0', '#000000', '#ffffff', '#000000'],
	['#202020', '#ffffff', '#202020', '#ffffff', '#202020', '#ffffff'],
	['#fffaef', '#3d3d3d', '#fffaef', '#202020', '#fffaef', '#3d3d3d'],
	['#2d3236', '#ffffff', '#2d3236', '#b6f6f0', '#2d3236', '#ffffff'],
	['#000000', '#ffffff', '#000000', '#ffee32', '#000000', '#ffffff'],
	['#000000', '#ffffff', '#000000', '#ffee32', '#000000', '#ffee32'],
	['#2d3236', '#ffffff', '#2d3236', '#b6f6f0', '#2d3236', '#b6f6f0'],
	['#fffaef', '#3d3d3d', '#fffaef', '#202020', '#fffaef', '#202020'],
	['#ffffff', '#000000', '#c0c0c0', '#000000', '#ffffff', '#000000'],
	['#000000', '#ffffff', '#c0c0c0', '#000000', '#ffffff', '#000000'],
	['#ffffff', '#000000', '#ffffff', '#000000d8', '#ffffff', '#000000d8'],
	['#282828', '#ffffff', '#202020', '#ffffff', '#202020', '#ffffff'],
	['#202020', '#ffffff', '#00000000', '#ffffff', '#00000000', '#ffffff'],
];

function substitute(styles, palette) {
	const values = Object.fromEntries(
		tokens.map((token, index) => [
			token.toLowerCase(),
			[...palette, '#ffff00', '#000000'][index],
		]),
	);
	return styles.replace(
		/\b(CanvasText|Canvas|ButtonFace|ButtonText|FieldText|Field|MarkText|Mark)\b/gi,
		(token) => values[token.toLowerCase()],
	);
}

async function demo(page, name = 'index', fail = false) {
	await page.route('https://esm.sh/**', (route) =>
		fail
			? route.abort()
			: route.fulfill({ contentType: 'text/javascript', body: source }),
	);
	await page.route('https://unpkg.com/**', (route) =>
		fail
			? route.abort()
			: route.fulfill({
					contentType: 'text/javascript',
					body: definition.replace(
						"'./form-obfuscator.js'",
						"'http://127.0.0.1:4189/form-obfuscator.js'",
					),
				}),
	);
	if (fail) await page.route('**/define.js', (route) => route.abort());
	await page.goto(`/demo/${name}.html`);
	if (!fail)
		await expect(
			page.locator('input[type="hidden"]').first(),
		).toBeAttached();
}

async function measureAll(locator) {
	return locator.evaluateAll((elements) => {
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = 1;
		const context = canvas.getContext('2d', { willReadFrequently: true });
		const pixel = () => [...context.getImageData(0, 0, 1, 1).data];
		const paint = (color) => {
			context.fillStyle = color;
			context.fillRect(0, 0, 1, 1);
			return pixel();
		};
		const parent = (node) =>
			node.assignedSlot || node.parentElement || node.getRootNode().host;
		const background = (node) => {
			context.clearRect(0, 0, 1, 1);
			const ancestors = [];
			for (; node; node = parent(node)) ancestors.unshift(node);
			for (const ancestor of ancestors) {
				const style = getComputedStyle(ancestor);
				if (style.opacity !== '1')
					throw new Error('Opacity requires group compositing.');
				paint(style.backgroundColor);
				if (style.backgroundImage !== 'none') {
					const uniform = style.backgroundImage.match(
						/^linear-gradient\((.+), \1\)$/,
					);
					if (!uniform) throw new Error('Unsupported background.');
					paint(uniform[1]);
				}
			}
			if (pixel()[3] !== 255) throw new Error('Expected opaque surface.');
			return pixel();
		};
		const luminance = (rgb) =>
			rgb.slice(0, 3).reduce((sum, channel, index) => {
				const value = channel / 255;
				return (
					sum +
					(value <= 0.04045
						? value / 12.92
						: ((value + 0.055) / 1.055) ** 2.4) *
						[0.2126, 0.7152, 0.0722][index]
				);
			}, 0);
		const ratio = (a, b) => {
			const values = [luminance(a), luminance(b)].sort((a, b) => b - a);
			return (values[0] + 0.05) / (values[1] + 0.05);
		};
		return elements
			.filter((element) => element.checkVisibility())
			.map((element) => {
				const style = getComputedStyle(element);
				const surround = background(
					element.tagName === 'BODY' ? element : parent(element),
				);
				const fill = background(element);
				const text = ratio(paint(style.color), fill);
				background(element);
				const border = paint(style.borderTopColor);
				const paintsBorder =
					parseFloat(style.borderTopWidth) > 0 &&
					!['none', 'hidden'].includes(style.borderTopStyle);
				return {
					tag: element.tagName,
					text,
					boundary: paintsBorder
						? Math.max(ratio(border, fill), ratio(border, surround))
						: 1,
				};
			});
	});
}

async function measurements(locator) {
	return (await measureAll(locator))[0];
}

async function assertTextContrast(locator) {
	const values = await measureAll(locator);
	expect(values.length).toBeGreaterThan(0);
	for (const value of values)
		expect(value.text, `${value.tag} text contrast`).toBeGreaterThanOrEqual(
			4.5,
		);
	return values;
}

function rawStatus(path) {
	return new Promise((resolve, reject) => {
		get({ hostname: '127.0.0.1', port: 4189, path }, (response) => {
			response.resume();
			response.on('end', () => resolve(response.statusCode));
		}).on('error', reject);
	});
}

test('palette replacement handles normalized CSSOM keyword casing', async ({
	page,
}) => {
	await page.setContent(
		'<style>.probe {color:canvastext;background:cAnVaS}</style><p class="probe">Text</p>',
	);
	const serialized = await page
		.locator('style')
		.evaluate((style) => style.sheet.cssRules[0].cssText);
	await page.addStyleTag({ content: substitute(serialized, palettes[1]) });
	await expect(page.locator('.probe')).toHaveCSS(
		'color',
		'rgb(255, 255, 255)',
	);
	await expect(page.locator('.probe')).toHaveCSS(
		'background-color',
		'rgb(18, 18, 18)',
	);
});

for (const name of pages) {
	for (const colorScheme of ['light', 'dark']) {
		test(`${name} ${colorScheme}: reading surfaces and native focus`, async ({
			page,
		}) => {
			await page.emulateMedia({ colorScheme });
			await demo(page, name);
			for (const selector of [
				'body',
				'.demo-section',
				'.demo',
				'footer',
				'small',
			]) {
				for (const element of await page.locator(selector).all())
					expect(
						(await measurements(element)).text,
						selector,
					).toBeGreaterThanOrEqual(4.5);
			}
			const field = page.locator('input:not([type="hidden"])').first();
			await field.focus();
			await page.keyboard.press('Tab');
			await page.keyboard.press('Shift+Tab');
			await expect(field).toBeFocused();
			expect(
				await field.evaluate((field) => {
					const style = getComputedStyle(field);
					return (
						field.matches(':focus-visible') &&
						style.outlineStyle !== 'none' &&
						parseFloat(style.outlineWidth) > 0
					);
				}),
			).toBe(true);
			expect(await field.getAttribute('aria-label')).toBeNull();
			expect(await field.getAttribute('id')).toBeTruthy();
		});

		test(`${name} ${colorScheme}: Field/Mark text contrast`, async ({
			page,
		}) => {
			await page.emulateMedia({ colorScheme });
			await demo(page, name);
			const values = await assertTextContrast(
				page.locator(fieldMarkSurfaces),
			);
			for (const tag of ['PRE', 'MARK', 'INPUT'])
				expect(
					values.some((value) => value.tag === tag),
					tag,
				).toBe(true);
		});

		test(`${name} ${colorScheme}: heading, inline code, and native control text contrast`, async ({
			page,
			browserName,
		}) => {
			await page.emulateMedia({ colorScheme });
			await demo(page, name);
			const values = await measureAll(page.locator(buttonSurfaces));
			expect(values.length).toBeGreaterThan(0);
			test.fail(
				process.platform === 'linux' &&
					browserName === 'webkit' &&
					colorScheme === 'dark' &&
					values.some((value) =>
						['BUTTON', 'OUTPUT'].includes(value.tag),
					),
				'Bundled Ubuntu WebKit native dark ButtonText/ButtonFace is 1.82:1.',
			);
			for (const value of values)
				expect
					.soft(value.text, `${value.tag} text contrast`)
					.toBeGreaterThanOrEqual(4.5);
		});
	}

	test(`${name}: all 19 recorded palettes, inherited and transparent surfaces`, async ({
		page,
	}) => {
		test.setTimeout(120000);
		await demo(page, name);
		await page.locator('main').evaluate((main) => {
			main.insertAdjacentHTML(
				'beforeend',
				'<aside class="note"><p>Note <code>code</code> <a href="#sample">link</a></p><small>Note help</small></aside><aside class="api-reference"><p>API <code>code</code> <a href="#sample">link</a></p><small>API help</small></aside><button type="reset">Reset <small>Button help</small></button>',
			);
		});
		await page
			.locator('link[rel="stylesheet"]')
			.evaluateAll((links) => links.forEach((link) => link.remove()));
		const styles = await page.addStyleTag({ content: css });
		for (const palette of palettes) {
			await styles.evaluate(
				(style, content) => {
					style.textContent = content;
				},
				substitute(css, palette),
			);
			for (const value of await measureAll(
				page.locator(
					'body, .demo-section, .demo, pre, code, mark, label, small, output, footer, .note p, .note a, .api-reference p, .api-reference a, input:not([type="hidden"]), button',
				),
			)) {
				expect(
					value.text,
					`${palette[0]} ${value.tag}`,
				).toBeGreaterThanOrEqual(4.5);
				if (['INPUT', 'BUTTON'].includes(value.tag))
					expect(value.boundary).toBeGreaterThanOrEqual(3);
			}
			for (const button of await page.locator('button:visible').all()) {
				await button.hover();
				expect(
					(await measurements(button)).text,
				).toBeGreaterThanOrEqual(4.5);
				await expect(button).toHaveCSS('text-decoration-line', 'none');
				await page.mouse.move(0, 0);
			}
		}
	});

	for (const failure of ['no-js', 'module-failure']) {
		test(`${name}: ${failure} leaves native labeled, editable fields`, async ({
			browser,
		}) => {
			const context = await browser.newContext({
				baseURL: 'http://127.0.0.1:4189',
				javaScriptEnabled: failure !== 'no-js',
			});
			await context.route(
				'https://cdn.jsdelivr.net/npm/microlighter@2.2.0/dist/**',
				(route) => route.abort(),
			);
			const page = await context.newPage();
			await demo(page, name, true);
			const field = page.locator('input:not([type="hidden"])').first();
			await field.fill('Public sample only');
			await expect(field).toHaveValue('Public sample only');
			await expect(page.locator('input[type="hidden"]')).toHaveCount(0);
			await expect(
				page.getByText('not encryption', { exact: false }).first(),
			).toBeVisible();
			await expect(field).toHaveAccessibleName(/.+/);
			if (name === 'index') {
				expect(
					await page
						.locator('#real-world-form')
						.evaluate((form) =>
							Object.fromEntries(new FormData(form)),
						),
				).toEqual({
					reference: 'DEMO-1234',
					ssn: '123-45-6789',
					credit_card: '1234-5678-9012-3456',
				});
			}
			await context.close();
		});
	}

	test(`${name}: code-left/live-right and 320px reflow with enlarged text`, async ({
		page,
	}) => {
		await demo(page, name);
		await page.setViewportSize({ width: 1200, height: 800 });
		const pair = page.locator('.code-demo-pair').first();
		const code = await pair.locator('micro-lighter').boundingBox();
		const live = await pair
			.locator('> tabbed-interface > .demo')
			.boundingBox();
		expect(code.x + code.width).toBeLessThanOrEqual(live.x);
		for (const size of [16, 32]) {
			await page.setViewportSize({ width: 320, height: 800 });
			await page.addStyleTag({ content: `html {font-size:${size}px}` });
			expect(
				await page.evaluate(() => document.documentElement.scrollWidth),
			).toBeLessThanOrEqual(320);
			const first = await pair.locator('micro-lighter').boundingBox();
			const second = await pair
				.locator('> tabbed-interface > .demo')
				.boundingBox();
			expect(first.y + first.height).toBeLessThanOrEqual(second.y);
		}
		const block = pair.locator('pre');
		await block.focus();
		await expect(block).toBeFocused();
		await expect
			.poll(async () => {
				await page.keyboard.press('ArrowRight');
				return block.evaluate((pre) => pre.scrollLeft);
			})
			.toBeGreaterThan(0);
		expect(
			await block.evaluate((pre) => getComputedStyle(pre).outlineStyle),
		).not.toBe('none');
	});
}

for (const colorScheme of ['light', 'dark']) {
	test(`${colorScheme}: Field/Mark negative controls reject their own contrast regressions`, async ({
		page,
	}) => {
		await page.emulateMedia({ colorScheme });
		await demo(page);
		await assertTextContrast(page.locator(fieldMarkSurfaces));
		for (const [selector, tag] of [
			['input:not([type="hidden"])', 'INPUT'],
			['pre, pre code', 'PRE'],
			['mark', 'MARK'],
		]) {
			const style = await page.addStyleTag({
				content: `${selector} { color: #fff !important; background: #fff !important; }`,
			});
			try {
				await expect(
					assertTextContrast(page.locator(fieldMarkSurfaces)),
				).rejects.toThrow(`${tag} text contrast`);
			} finally {
				await style.evaluate((style) => style.remove());
			}
			await assertTextContrast(page.locator(fieldMarkSurfaces));
		}
	});
}

test('keyboard reveals and hides values with hidden submission and stable labels', async ({
	page,
}) => {
	await demo(page);
	const field = page
		.getByRole('textbox', { name: 'Account reference', exact: true })
		.last();
	await expect(field).toHaveValue('*********');
	await expect(field).not.toHaveAttribute('name');
	const hidden = page.locator(
		'#real-world-form input[type="hidden"][name="reference"]',
	);
	await expect(hidden).toHaveValue('DEMO-1234');
	await field.focus();
	await expect(field).toHaveValue('DEMO-1234');
	await field.fill('Edited sample');
	await page.keyboard.press('Tab');
	await expect(field).toHaveValue('*************');
	expect(
		await page
			.locator('#real-world-form')
			.evaluate((form) => Object.fromEntries(new FormData(form))),
	).toEqual({
		reference: 'Edited sample',
		ssn: '123-45-6789',
		credit_card: '1234-5678-9012-3456',
	});
	await page.keyboard.press('Shift+Tab');
	await expect(field).toBeFocused();
	await expect(field).toHaveValue('Edited sample');
	await page.locator('#real-world-form').evaluate((form) => {
		form.addEventListener('submit', (event) => {
			event.preventDefault();
			form.dataset.submitted = JSON.stringify(
				Object.fromEntries(new FormData(form)),
			);
		});
	});
	await page.getByRole('button', { name: 'Submit', exact: true }).focus();
	await page.keyboard.press('Enter');
	await expect(page.locator('#real-world-form')).toHaveAttribute(
		'data-submitted',
		JSON.stringify({
			reference: 'Edited sample',
			ssn: '123-45-6789',
			credit_card: '1234-5678-9012-3456',
		}),
	);
	const eventField = page.getByRole('textbox', { name: 'Event Demo' });
	await eventField.focus();
	await eventField.fill('<b>Fictional sample</b>');
	await page.keyboard.press('Tab');
	await eventField.focus();
	await expect(page.locator('#event-log')).toContainText(
		'Obfuscated field: event-example',
	);
	await expect(page.locator('#event-log')).toContainText(
		'Revealed field: event-example',
	);
	await expect(page.locator('#event-log')).not.toContainText(
		'<b>Fictional sample</b>',
	);
	await expect(page.locator('#event-log b')).toHaveCount(0);
});

test('tabs preserve obfuscator fields, hidden stores, and edited values on every demo page', async ({
	page,
}) => {
	for (const name of pages) {
		await demo(page, name);
		const pair = page.locator('.code-demo-pair').first();
		const field = pair.locator('input:not([type="hidden"])').first();
		const hidden = pair.locator('input[type="hidden"]').first();
		await field.focus();
		await field.fill('Edited fictional reference');
		await page.keyboard.press('Tab');
		await expect(hidden).toHaveValue('Edited fictional reference');
		const count = await pair.locator('input[type="hidden"]').count();
		await hidden.evaluate((store) => {
			window.demoOriginalStore = store;
		});
		const toggle = page.getByRole('button', {
			name: 'Use tabs for examples',
		});
		await toggle.click();
		await expect(
			pair.getByRole('tab', { name: 'Code', exact: true }),
		).toHaveAttribute('aria-selected', 'true');
		await pair
			.getByRole('tab', { name: 'Live example', exact: true })
			.click();
		await field.focus();
		await expect(field).toBeFocused();
		await expect(field).toHaveValue('Edited fictional reference');
		await toggle.click();
		await expect(field).toBeVisible();
		await expect(hidden).toHaveValue('Edited fictional reference');
		await expect(pair.locator('input[type="hidden"]')).toHaveCount(count);
		expect(
			await hidden.evaluate(
				(store) => store === window.demoOriginalStore,
			),
		).toBe(true);
	}
});

test('keyboard leaves excluded and late-added inputs unchanged without masking events', async ({
	page,
}) => {
	await page.route('**/managed-inputs.html', (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: `<!doctype html><html lang="en"><title>Managed input fixture</title>
				<form>
					<form-obfuscator>
						<label>Reference <input id="managed" name="reference" value="DEMO-1234"></label>
						<input type="button" value="Continue">
						<label><input type="checkbox" name="choice" value="yes" checked> Include</label>
					</form-obfuscator>
					<label>Outside <input></label>
				</form>
				<script type="module" src="/define.js"></script></html>`,
		}),
	);
	await page.goto('/managed-inputs.html');
	await expect(page.locator('input[type="hidden"]')).toHaveValue('DEMO-1234');
	await page.locator('form-obfuscator').evaluate((host) => {
		host.dataset.events = '[]';
		for (const type of ['form-obfuscator:hide', 'form-obfuscator:reveal']) {
			host.addEventListener(type, (event) => {
				const events = JSON.parse(host.dataset.events);
				events.push(event.detail.field.id);
				host.dataset.events = JSON.stringify(events);
			});
		}
		const label = document.createElement('label');
		label.textContent = 'Late reference ';
		const input = document.createElement('input');
		input.name = 'late';
		input.value = 'Leave readable';
		label.append(input);
		host.append(label);
	});

	await page.getByRole('textbox', { name: 'Reference', exact: true }).focus();
	await page.keyboard.press('Tab');
	await page.getByRole('button', { name: 'Continue' }).focus();
	await expect(page.getByRole('button', { name: 'Continue' })).toBeFocused();
	await page.keyboard.press('Tab');
	await page.getByRole('checkbox', { name: 'Include' }).focus();
	await expect(page.getByRole('checkbox', { name: 'Include' })).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(
		page.getByRole('textbox', { name: 'Late reference' }),
	).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(page.getByRole('textbox', { name: 'Outside' })).toBeFocused();

	await expect(page.locator('input[type="button"]')).toHaveValue('Continue');
	await expect(page.getByRole('checkbox')).toHaveValue('yes');
	await expect(page.getByRole('checkbox')).toBeChecked();
	await expect(
		page.getByRole('textbox', { name: 'Late reference' }),
	).toHaveValue('Leave readable');
	await expect(page.locator('form-obfuscator')).toHaveAttribute(
		'data-events',
		JSON.stringify(['managed', 'managed']),
	);
	expect(
		await page
			.locator('form')
			.evaluate((form) => Object.fromEntries(new FormData(form))),
	).toEqual({
		reference: 'DEMO-1234',
		choice: 'yes',
		late: 'Leave readable',
	});
});

test('generated README baseline keeps reading links and transparent code surfaces readable', async ({
	page,
}) => {
	const workflow = await read('.github/workflows/pages.yml');
	const baseline = workflow.match(/<style>(.+)<\/style>/)[1];
	for (const colorScheme of ['light', 'dark']) {
		await page.emulateMedia({ colorScheme });
		await page.setContent(
			`<style>${baseline}</style><p>Documentation <a href="#sample">link</a></p><code>Inline code</code><pre><code>Example</code></pre>`,
		);
		for (const value of await measureAll(page.locator('body, a')))
			expect(value.text).toBeGreaterThanOrEqual(4.5);
	}
	for (const palette of palettes) {
		await page.setContent(
			`<style>${substitute(baseline, palette)}</style><p>Documentation</p><code>Inline code</code><pre><code>Example</code></pre>`,
		);
		for (const value of await measureAll(page.locator('body, code, pre')))
			expect(value.text).toBeGreaterThanOrEqual(4.5);
	}
});
for (const preference of ['forced', 'more-contrast']) {
	test(`${preference}: system pairs and non-color hover cue survive`, async ({
		page,
		browserName,
	}) => {
		test.skip(
			preference === 'forced' && browserName === 'webkit',
			'WebKit does not emulate forced colors.',
		);
		await page.emulateMedia(
			preference === 'forced'
				? { forcedColors: 'active' }
				: { contrast: 'more' },
		);
		await demo(page);
		const button = page.getByRole('button', {
			name: 'Submit',
			exact: true,
		});
		await button.hover();
		await expect(button).toHaveCSS('text-decoration-line', 'underline');
		await expect(page.locator('footer')).toHaveCSS(
			'color',
			await page
				.locator('body')
				.evaluate((body) => getComputedStyle(body).color),
		);
		for (const selector of ['.demo', 'small', 'footer', 'mark', 'output'])
			expect(
				(await measurements(page.locator(selector).first())).text,
			).toBeGreaterThanOrEqual(4.5);
	});
}

test('fixture is no-cache, read-only, and does not expose dotfiles or dependencies', async ({
	request,
}) => {
	const response = await request.get('/demo/index.html');
	expect(response.headers()['cache-control']).toBe('no-store');
	expect((await request.get('/.git/config')).status()).toBe(403);
	expect(
		(await request.get('/node_modules/vitest/package.json')).status(),
	).toBe(403);
	expect((await request.post('/demo/index.html')).status()).toBe(405);
});

test('malformed raw fixture URLs return 400 and leave the next request usable', async ({
	request,
}) => {
	for (const path of ['//[', '/%']) {
		expect(await rawStatus(path), path).toBe(400);
		expect((await request.get('/demo/index.html')).status()).toBe(200);
	}
});

test('forced-color author rules keep solid pairs when gradients are suppressed', async ({
	page,
}) => {
	// Exercise the author media branch with a recorded palette, independently
	// of OS repainting. Suppress gradients as forced-color browsers do.
	const palette = palettes[15];
	const forced = (styles) =>
		substitute(styles, palette).replaceAll(
			'(forced-colors: active)',
			'(min-width: 0px)',
		);
	await page.emulateMedia({
		forcedColors: 'none',
		contrast: 'no-preference',
	});
	await demo(page);
	await page
		.locator('link[rel="stylesheet"]')
		.evaluateAll((links) => links.forEach((link) => link.remove()));
	await page.addStyleTag({ content: forced(css) });
	await page.addStyleTag({
		content:
			'code, pre, input, button, output { background-image: none !important; }',
	});
	for (const [selector, color] of [
		['h1', 'rgba(0, 0, 0, 0)'],
		['micro-lighter', 'rgb(255, 255, 255)'],
		['micro-lighter pre', 'rgba(0, 0, 0, 0)'],
		['input:not([type="hidden"])', 'rgb(255, 255, 255)'],
		['button', 'rgb(192, 192, 192)'],
		['output', 'rgb(192, 192, 192)'],
	]) {
		const element = page.locator(selector).first();
		expect
			.soft(
				await element.evaluate(
					(element) => getComputedStyle(element).backgroundColor,
				),
				selector,
			)
			.toBe(color);
		expect
			.soft((await measurements(element)).text, selector)
			.toBeGreaterThanOrEqual(4.5);
	}
	await expect(page.locator('pre code').first()).toHaveCSS(
		'background-color',
		'rgba(0, 0, 0, 0)',
	);
	const button = page.locator('button').first();
	await button.hover();
	await expect(button).toHaveCSS('background-image', 'none');
	await expect(button).toHaveCSS('background-color', 'rgb(192, 192, 192)');
	await page
		.locator('.note')
		.first()
		.evaluate((note) => {
			const code = document.createElement('code');
			code.textContent = 'Note code';
			note.append(code);
		});
	const noteCode = page.locator('.note code').first();
	await expect(noteCode).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
	expect((await measurements(noteCode)).text).toBeGreaterThanOrEqual(4.5);

	const workflow = await read('.github/workflows/pages.yml');
	const baseline = workflow.match(/<style>(.+)<\/style>/)[1];
	await page.setContent(
		`<style>${forced(baseline)} code,pre{background-image:none!important}</style><code>Inline</code><pre><code>Block</code></pre>`,
	);
	for (const selector of ['body > code', 'pre']) {
		await expect(page.locator(selector)).toHaveCSS(
			'background-color',
			'rgb(192, 192, 192)',
		);
		expect(
			(await measurements(page.locator(selector))).text,
		).toBeGreaterThanOrEqual(4.5);
	}
	await expect(page.locator('pre code')).toHaveCSS(
		'background-color',
		'rgba(0, 0, 0, 0)',
	);
});
