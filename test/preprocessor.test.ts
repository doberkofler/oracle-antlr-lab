import { describe, expect, it } from 'vitest';

import { PlSqlPreprocessor } from '../grammar/typescript/plSqlPreprocessor.ts';

describe('upstream PL/SQL preprocessor', () => {
	it('evaluates conditional compilation flags and blanks the disabled branch', () => {
		const preprocessor = new PlSqlPreprocessor();
		preprocessor.setCcflags('debug:true');

		const result = preprocessor.process('$IF $$debug $THEN first_thing; $ELSE second_thing; $END');

		expect(result).toContain('first_thing');
		expect(result).not.toContain('second_thing');
		expect(preprocessor.getProblems()).toEqual([]);
	});

	it('removes SQL*Plus commands without changing line count', () => {
		const preprocessor = new PlSqlPreprocessor();
		const source = 'SET SERVEROUTPUT ON\nSELECT 1 FROM DUAL;\n';

		const result = preprocessor.process(source);

		expect(result.split('\n')).toHaveLength(source.split('\n').length);
		expect(result).not.toContain('SERVEROUTPUT');
	});
});
