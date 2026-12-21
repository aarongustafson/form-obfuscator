export function mount(root) {
	const obfuscator = root.querySelector('#event-obfuscator');
	const output = root.querySelector('#event-log');
	const initial = output.textContent;
	const logs = [];
	const record = (event) => {
		const message =
			event.type === 'form-obfuscator:hide'
				? output.dataset.hideMessage
				: output.dataset.revealMessage;
		logs.push(
			`[${new Date().toLocaleTimeString()}] ${message.replace('{field}', event.detail.field.id)}`,
		);
		output.textContent = logs.join('\n');
	};
	obfuscator.addEventListener('form-obfuscator:hide', record);
	obfuscator.addEventListener('form-obfuscator:reveal', record);
	return () => {
		obfuscator.removeEventListener('form-obfuscator:hide', record);
		obfuscator.removeEventListener('form-obfuscator:reveal', record);
		output.textContent = initial;
	};
}
