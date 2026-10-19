/** The mechanical part of a one-sentence definition. */

export interface DefinitionCheck {
	readonly ok: boolean;
	readonly reasons: readonly string[];
}

/**
 * The longest substring the definition shares with the input. Two characters is
 * the floor: it keeps the definition tied to the user's words without needing a
 * Chinese word segmenter.
 */
export function sharedSubstring(definition: string, inputText: string): string {
	const maxLength = Math.min(definition.length, 12);
	for (let length = maxLength; length >= 2; length -= 1) {
		for (let start = 0; start + length <= definition.length; start += 1) {
			const candidate = definition.slice(start, start + length);
			if (!/[\p{L}\p{N}]/u.test(candidate)) continue;
			if (inputText.includes(candidate)) return candidate;
		}
	}
	return "";
}

/** A candidate expresses one property; it only needs to be one sentence. */
export function checkOneSentence(definition: string): DefinitionCheck {
	const trimmed = definition.trim();
	if (trimmed.length === 0) return { ok: false, reasons: ["definition is empty"] };
	const reasons: string[] = [];
	const endings = trimmed.match(/[。.!?！？]+/g) ?? [];
	if (endings.length !== 1 || !/[。.!?！？]$/.test(trimmed)) {
		reasons.push("definition must be exactly one sentence");
	}
	return { ok: reasons.length === 0, reasons };
}

/** A root definition is one sentence, carries a defining predicate, and stays tied to the user's words. */
export function checkDefinition(
	definition: string,
	inputText: string,
	options: { readonly requireKeyword?: boolean } = {},
): DefinitionCheck {
	const trimmed = definition.trim();
	if (trimmed.length === 0) return { ok: false, reasons: ["definition is empty"] };
	const reasons: string[] = [...checkOneSentence(trimmed).reasons];
	if (trimmed.length < 20) reasons.push("definition is shorter than 20 characters");
	if (!/[是指作为即意味着]|:/.test(trimmed)) {
		reasons.push("definition has no defining predicate");
	}
	if (options.requireKeyword !== false && sharedSubstring(trimmed, inputText).length < 2) {
		reasons.push("definition does not share a keyword with the input");
	}
	return { ok: reasons.length === 0, reasons };
}
