import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { PlSqlLexer } from '../grammar/typescript/generated/PlSqlLexer.ts';
import { tokenizeSource, tokenName } from '../grammar/typescript/tokenStream.ts';

const fixture = (name: string): string => readFileSync(path.join(import.meta.dirname, '..', 'corpora', 'fixtures', 'cross-runtime', name), 'utf8');
const isDirective = (name: string): boolean => name.startsWith('DOLLAR_');

describe('symbolic token streams', () => {
	it.each(['conditional-disabled.sql', 'conditional-enabled.sql', 'conditional-nested.sql'])('preprocesses directives in %s', (name) => {
		const source = fixture(name);
		const tokens = tokenizeSource(source).types.map(tokenName);

		expect(tokens.filter(isDirective)).toEqual([]);
		expect(tokens.filter((token) => token === 'CHAR_STRING')).toHaveLength(1);
	});

	it('resolves EOF and lexer symbolic names', () => {
		const solidus = PlSqlLexer.symbolicNames.indexOf('SOLIDUS');

		expect(tokenName(-1)).toBe('EOF');
		expect(tokenName(solidus)).toBe('SOLIDUS');
	});

	it('keeps source offsets out of the token signature', () => {
		const source = fixture('conditional-enabled.sql');
		const sequential = tokenizeSource(source);
		const repeated = tokenizeSource(source);

		expect(sequential).toEqual(repeated);
		expect(sequential.types.length).toBe(sequential.channels.length);
	});
});
