// Type definitions for form-obfuscator web component
// Project: form-obfuscator
// Definitions by: Aaron Gustafson

export interface FormObfuscatorHideDetail {
	field: HTMLInputElement;
	hidden: HTMLInputElement;
}

export interface FormObfuscatorRevealDetail {
	field: HTMLInputElement;
	hidden: HTMLInputElement;
}

export interface FormObfuscatorEventMap extends HTMLElementEventMap {
	'form-obfuscator:hide': CustomEvent<FormObfuscatorHideDetail>;
	'form-obfuscator:reveal': CustomEvent<FormObfuscatorRevealDetail>;
}

/** Configuration is reflected; active masking reads it once during setup. */
export class FormObfuscatorElement extends HTMLElement {
	/**
	 * The character used for obfuscation (default: '*').
	 */
	get character(): string;
	set character(value: string | null | undefined);
	/**
	 * The maximum length of the obfuscated value.
	 */
	get maxlength(): number | null;
	set maxlength(value: number | null | undefined);
	/**
	 * The regular expression pattern to keep visible.
	 */
	get pattern(): string | null;
	set pattern(value: string | null | undefined);
	/**
	 * The replacer function as a string (if used).
	 */
	get replacer(): string | null;
	set replacer(value: string | null | undefined);

	addEventListener<K extends keyof FormObfuscatorEventMap>(
		type: K,
		listener: (
			this: FormObfuscatorElement,
			event: FormObfuscatorEventMap[K],
		) => unknown,
		options?: boolean | AddEventListenerOptions,
	): void;
	addEventListener(
		type: string,
		listener: EventListenerOrEventListenerObject | null,
		options?: boolean | AddEventListenerOptions,
	): void;
	removeEventListener<K extends keyof FormObfuscatorEventMap>(
		type: K,
		listener: (
			this: FormObfuscatorElement,
			event: FormObfuscatorEventMap[K],
		) => unknown,
		options?: boolean | EventListenerOptions,
	): void;
	removeEventListener(
		type: string,
		listener: EventListenerOrEventListenerObject | null,
		options?: boolean | EventListenerOptions,
	): void;
}

declare global {
	interface HTMLElementTagNameMap {
		'form-obfuscator': FormObfuscatorElement;
	}
}
