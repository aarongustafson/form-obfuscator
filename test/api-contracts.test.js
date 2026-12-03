import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { FormObfuscatorElement } from '../form-obfuscator.js';

const read = (path) => readFileSync(resolve(path), 'utf8');
const manifest = JSON.parse(read('custom-elements.json'));
const sourceModule = manifest.modules.find(
	(entry) => entry.path === 'form-obfuscator.js',
);
const component = sourceModule.declarations.find(
	(entry) => entry.name === 'FormObfuscatorElement',
);

it('lets manifest consumers discover every reflected configuration property', () => {
	expect(component.attributes.map((attribute) => attribute.name)).toEqual(
		FormObfuscatorElement.observedAttributes,
	);
	for (const attribute of component.attributes) {
		const member = component.members.find(
			(entry) => entry.attribute === attribute.name,
		);
		expect(member).toMatchObject({
			kind: 'field',
			name: attribute.name,
			reflects: true,
			type: attribute.type,
		});
		const descriptor = Object.getOwnPropertyDescriptor(
			FormObfuscatorElement.prototype,
			member.name,
		);
		expect(descriptor.get).toBeTypeOf('function');
		expect(descriptor.set).toBeTypeOf('function');
		expect(member.description).toContain('setup');
	}
});

it('describes both existing masking events and their sensitive detail references', () => {
	expect(component.events).toEqual([
		expect.objectContaining({
			name: 'form-obfuscator:hide',
			type: { text: 'CustomEvent<FormObfuscatorHideDetail>' },
		}),
		expect.objectContaining({
			name: 'form-obfuscator:reveal',
			type: { text: 'CustomEvent<FormObfuscatorRevealDetail>' },
		}),
	]);
	for (const event of component.events) {
		expect(event.description.toLowerCase()).toContain('non-bubbling');
		expect(event.description).toContain('non-composed');
		expect(event.description).toContain('non-cancelable');
		expect(event.description).toContain('field');
		expect(event.description).toContain('hidden');
	}
});

it('resolves class-only and automatic-registration exports to their real modules', () => {
	expect(sourceModule.exports.map((entry) => entry.kind)).toEqual(['js']);
	const root = manifest.modules.find((entry) => entry.path === 'index.js');
	expect(root.exports).toContainEqual({
		kind: 'js',
		name: 'FormObfuscatorElement',
		declaration: {
			name: 'FormObfuscatorElement',
			module: 'form-obfuscator.js',
		},
	});
	const registration = manifest.modules.find(
		(entry) => entry.path === 'define.js',
	);
	expect(registration.exports).toContainEqual({
		kind: 'custom-element-definition',
		name: 'form-obfuscator',
		declaration: {
			name: 'FormObfuscatorElement',
			module: 'form-obfuscator.js',
		},
	});
	expect(registration.exports).toContainEqual({
		kind: 'js',
		name: 'defineFormObfuscator',
		declaration: { name: 'defineFormObfuscator' },
	});
	expect(registration.declarations).toContainEqual(
		expect.objectContaining({
			kind: 'function',
			name: 'defineFormObfuscator',
			parameters: [
				expect.objectContaining({
					name: 'tagName',
					optional: true,
					type: { text: 'string' },
				}),
			],
			return: { type: { text: 'boolean' } },
		}),
	);
	const pkg = JSON.parse(read('package.json'));
	expect(pkg.exports['./define.js'].types).toBe('./define.d.ts');
	expect(pkg.files).toContain('define.d.ts');
	expect(read('define.d.ts')).toContain("import './form-obfuscator.js'");
});
