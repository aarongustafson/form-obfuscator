import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
	await page.route('**/lifecycle.html', (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: `<!doctype html><html lang="en"><title>Masking lifecycle</title>
				<form>
					<form-obfuscator>
						<label>Reference <input id="reference" name="reference" value="DEMO-1234"></label>
					</form-obfuscator>
					<label>Outside <input></label>
				</form>
				<script type="module" src="/define.js"></script></html>`,
		}),
	);
	await page.goto('/lifecycle.html');
});

test('repeated reconnects retain submission stores, real values, and keyboard editing', async ({
	page,
}) => {
	const field = page.getByRole('textbox', { name: 'Reference', exact: true });
	await expect(page.locator('input[type="hidden"]')).toHaveValue('DEMO-1234');
	await page.locator('form-obfuscator').evaluate((host) => {
		window.originalStore = host.querySelector('input[type="hidden"]');
		for (let cycle = 0; cycle < 3; cycle++) {
			host.remove();
			document.querySelector('form').prepend(host);
		}
	});
	await page.evaluate(
		() => new Promise((resolve) => requestAnimationFrame(resolve)),
	);
	await expect(page.locator('input[type="hidden"]')).toHaveCount(1);
	expect(
		await page
			.locator('input[type="hidden"]')
			.evaluate((store) => store === window.originalStore),
	).toBe(true);
	await expect(field).toHaveValue('*********');
	expect(
		await page.locator('form').evaluate((form) => [...new FormData(form)]),
	).toEqual([['reference', 'DEMO-1234']]);
	await field.focus();
	await expect(field).toHaveValue('DEMO-1234');
	await field.fill('Edited reference');
	await page.keyboard.press('Tab');
	await expect(page.getByRole('textbox', { name: 'Outside' })).toBeFocused();
	await expect(field).toHaveValue('****************');
	await expect(page.locator('input[type="hidden"]')).toHaveValue(
		'Edited reference',
	);
	await page.keyboard.press('Shift+Tab');
	await expect(field).toBeFocused();
	await expect(field).toHaveValue('Edited reference');
});

test('removing a focused edited field before blur preserves the edit on reconnect', async ({
	page,
}) => {
	const field = page.getByRole('textbox', { name: 'Reference', exact: true });
	await expect(page.locator('input[type="hidden"]')).toHaveValue('DEMO-1234');
	await field.focus();
	await field.fill('Edited reference');
	await page.locator('form-obfuscator').evaluate((host) => {
		host.remove();
		document.querySelector('form').prepend(host);
	});
	await page.evaluate(
		() => new Promise((resolve) => requestAnimationFrame(resolve)),
	);
	await expect(page.locator('input[type="hidden"]')).toHaveCount(1);
	await expect(page.locator('input[type="hidden"]')).toHaveValue(
		'Edited reference',
	);
	await expect(field).toHaveValue('****************');
	expect(
		await page.locator('form').evaluate((form) => [...new FormData(form)]),
	).toEqual([['reference', 'Edited reference']]);
	await field.focus();
	await expect(field).toBeFocused();
	await expect(field).toHaveValue('Edited reference');
});

test('disconnecting before the setup frame leaves native input names and values intact', async ({
	page,
}) => {
	const state = await page.evaluate(async () => {
		await customElements.whenDefined('form-obfuscator');
		const host = document.createElement('form-obfuscator');
		const field = document.createElement('input');
		field.name = 'pending';
		field.value = 'Native reference';
		host.append(field);
		document.querySelector('form').append(host);
		host.remove();
		await new Promise((resolve) => requestAnimationFrame(resolve));
		return {
			name: field.name,
			value: field.value,
			hidden: host.querySelectorAll('input[type="hidden"]').length,
		};
	});
	expect(state).toEqual({
		name: 'pending',
		value: 'Native reference',
		hidden: 0,
	});
});
