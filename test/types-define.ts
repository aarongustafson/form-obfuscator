import { defineFormObfuscator } from '@aarongustafson/form-obfuscator/define.js';

const available: boolean = defineFormObfuscator();
const custom: boolean = defineFormObfuscator('private-reference');
const component = document.createElement('form-obfuscator');
component.character = '#';
component.maxlength = null;
component.addEventListener('form-obfuscator:hide', (event) => {
	const hidden: HTMLInputElement = event.detail.hidden;
	console.log(hidden);
});
component.addEventListener('form-obfuscator:reveal', (event) => {
	const field: HTMLInputElement = event.detail.field;
	console.log(field);
});
// @ts-expect-error Registration tag names are strings.
defineFormObfuscator(12);
console.log(available, custom);
