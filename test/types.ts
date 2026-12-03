import {
	FormObfuscatorElement,
	type FormObfuscatorHideDetail,
	type FormObfuscatorRevealDetail,
} from '@aarongustafson/form-obfuscator';
import { FormObfuscatorElement as SourceElement } from '@aarongustafson/form-obfuscator/form-obfuscator.js';

const component: FormObfuscatorElement =
	document.createElement('form-obfuscator');
const source: typeof FormObfuscatorElement = SourceElement;
component.character = '#';
component.maxlength = 8;
component.pattern = '\\d{4}$';
component.replacer = 'return arguments[0];';
for (const reset of [null, undefined]) {
	component.character = reset;
	component.maxlength = reset;
	component.pattern = reset;
	component.replacer = reset;
}
const character: string = component.character;
const limit: number | null = component.maxlength;
const pattern: string | null = component.pattern;
const replacer: string | null = component.replacer;
component.addEventListener('form-obfuscator:hide', function (event) {
	const host: FormObfuscatorElement = this;
	const detail: FormObfuscatorHideDetail = event.detail;
	const field: HTMLInputElement = detail.field;
	const hidden: HTMLInputElement = detail.hidden;
	console.log(host, field, hidden);
	// @ts-expect-error Event detail references an input, not its value string.
	const value: string = detail.hidden;
	console.log(value);
});
component.addEventListener('form-obfuscator:reveal', (event) => {
	const detail: FormObfuscatorRevealDetail = event.detail;
	console.log(detail.field, detail.hidden);
});
component.addEventListener('keydown', (event) => {
	const key: string = event.key;
	console.log(key);
});
component.removeEventListener('form-obfuscator:hide', (event) => {
	const input: HTMLInputElement = event.detail.field;
	console.log(input);
});
component.addEventListener('custom-event', null);
// @ts-expect-error Replacement configuration is code text, not a function.
component.replacer = () => 'replacement';
// @ts-expect-error The maximum display length is numeric.
component.maxlength = '4';
console.log(source, character, limit, pattern, replacer);
