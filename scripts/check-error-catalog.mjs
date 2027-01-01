const { KNOWN_CODES, paramsSchemaOf } = await import('../shared/errors/catalog.ts');
const { ERROR_MESSAGES } = await import('../shared/errors/messages.ts');

function placeholdersOf(message) {
	const names = new Set();
	for (const match of message.matchAll(/\{([^{}]+)\}/g)) names.add(match[1]);
	return names;
}

const codes = [...KNOWN_CODES].sort();

for (const code of codes) {
	const key = `errors.${code}`;
	const message = ERROR_MESSAGES[key];
	if (typeof message !== 'string' || message.length === 0) {
		throw new Error(`Missing error message for public code "${code}" (expected key "${key}")`);
	}

	const schema = paramsSchemaOf(code);
	const schemaKeys = new Set(schema ? Object.keys(schema.entries ?? {}) : []);
	const placeholders = placeholdersOf(message);

	for (const name of placeholders) {
		if (!schemaKeys.has(name)) {
			throw new Error(`Message for "${code}" uses placeholder {${name}} that is not defined in its params schema`);
		}
	}
	for (const name of schemaKeys) {
		if (!placeholders.has(name)) {
			throw new Error(`Params schema key "${name}" for "${code}" is not used as a placeholder in its message`);
		}
	}
}

const fallbackKeys = new Set(['errors._4xx', 'errors._5xx', 'errors._unknown']);
for (const code of codes) {
	fallbackKeys.add(`errors.${code.split('.')[0]}._default`);
}
for (const key of Object.keys(ERROR_MESSAGES)) {
	if (key.startsWith('errors.') && key.endsWith('._default')) fallbackKeys.add(key);
}

for (const key of fallbackKeys) {
	const message = ERROR_MESSAGES[key];
	if (typeof message !== 'string' || message.length === 0) {
		throw new Error(`Missing fallback error message for key "${key}"`);
	}

	const placeholders = [...placeholdersOf(message)];
	if (placeholders.length > 0) {
		throw new Error(`Fallback error message for key "${key}" must not contain placeholders: ${placeholders.join(', ')}`);
	}
}
