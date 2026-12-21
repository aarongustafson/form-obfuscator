import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { serveDemo } from './demo-fixture.js';

test('generated replacers work without page globals and preserve native submission', async ({
	page,
}) => {
	await serveDemo(page, { tabs: false });
	await page.goto('http://code-demo.test/demo/index.html');
	for (const [id, masked, real] of [
		['replacer-example', 'H▪l▪o▪o▪l▪', 'HelloWorld'],
		['cc-replacer', '****-****-****-3456', '1234-5678-9012-3456'],
		['email-replacer', '****@example.com', 'user@example.com'],
	]) {
		const field = page.locator(`input#${id}`);
		await expect(field).toHaveValue(masked);
		await field.focus();
		await expect(field).toHaveValue(real);
		await page.keyboard.press('Tab');
		await expect(field).toHaveValue(masked);
	}
	expect(
		await page.evaluate(() => [
			typeof window.customReplacer,
			typeof window.cardNumberReplacer,
			typeof window.emailReplacer,
		]),
	).toEqual(['undefined', 'undefined', 'undefined']);
	expect(
		await page
			.locator('#real-world-form')
			.evaluate((form) => [...new FormData(form)]),
	).toEqual([
		['reference', 'DEMO-1234'],
		['ssn', '123-45-6789'],
		['credit_card', '1234-5678-9012-3456'],
	]);
});

test('event behavior stays inside its root and cleans up before remounting', async ({
	page,
}) => {
	await serveDemo(page);
	await page.goto('http://code-demo.test/demo/index.html');
	const markup = await readFile(
		new URL('../../examples/event-handling/example.html', import.meta.url),
		'utf8',
	);
	const result = await page.evaluate(async (html) => {
		const { mount } = await import(
			new URL('../examples/event-handling/behavior.js', location.href)
				.href
		);
		const roots = [
			document.createElement('div'),
			document.createElement('div'),
		];
		for (const root of roots) {
			root.innerHTML = html;
			document.body.append(root);
		}
		await customElements.whenDefined('form-obfuscator');
		await new Promise((resolve) => requestAnimationFrame(resolve));
		const [first, second] = roots;
		const cleanupFirst = mount(first);
		const cleanupSecond = mount(second);
		const field = first.querySelector('input:not([type="hidden"])');
		field.focus();
		field.value = 'FICTIONAL-PRIVATE-VALUE';
		field.dispatchEvent(new Event('input', { bubbles: true }));
		field.blur();
		const firstOutput = first.querySelector('output');
		const secondOutput = second.querySelector('output');
		const isolated =
			firstOutput.textContent.includes('Revealed field: event-example') &&
			secondOutput.textContent === 'Event log appears here...' &&
			!firstOutput.textContent.includes('FICTIONAL-PRIVATE-VALUE');
		cleanupFirst();
		field.blur();
		const cleaned = firstOutput.textContent === 'Event log appears here...';
		firstOutput.dataset.revealMessage = 'Campo mostrado: {field}';
		const cleanupRemount = mount(first);
		field.focus();
		const remounted =
			firstOutput.textContent.includes('Campo mostrado: event-example') &&
			firstOutput.textContent.split('\n').length === 1;
		cleanupRemount();
		cleanupSecond();
		roots.forEach((root) => root.remove());
		return { isolated, cleaned, remounted };
	}, markup);
	expect(result).toEqual({ isolated: true, cleaned: true, remounted: true });
});

test('authored examples remain readable and submittable without JavaScript', async ({
	browser,
}) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	try {
		const page = await context.newPage();
		await page.goto('http://127.0.0.1:4189/demo/index.html');
		await expect(page.locator('#basic-example')).toHaveValue('DEMO-1234');
		await expect(page.locator('#cc-replacer')).toHaveValue(
			'1234-5678-9012-3456',
		);
		await expect(page.locator('#email-replacer')).toHaveValue(
			'user@example.com',
		);
		await expect(page.locator('input[type="hidden"]')).toHaveCount(0);
		await expect(
			page.getByRole('button', { name: 'Submit', exact: true }),
		).toBeVisible();
	} finally {
		await context.close();
	}
});
