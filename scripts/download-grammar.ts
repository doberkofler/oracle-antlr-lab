import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/**
 * The laboratory pins one upstream commit and stores the exact local
 * adaptations. Never edit a downloaded grammar in place: a grammar change is
 * a new upstream revision and a new experiment.
 */
const PIN = {
	commit: '098b810e1beaacb89ea5fadb50b14939fc04de7a',
	lexer: {
		path: 'sql/plsql/PlSqlLexer.g4',
		sha256: 'ef0f6505577d1602f79567125acb61478e8f41fcbc8b1147b3a96bde694054c6',
	},
	parser: {
		path: 'sql/plsql/PlSqlParser.g4',
		sha256: 'ec54d0317a6a92763b1aad4108d2d8fb2bb6cdd497bf84c6eb07b3c23e62657b',
	},
	lexerBase: {
		path: 'sql/plsql/Antlr4ng/PlSqlLexerBase.ts',
		sha256: '5a34125bb061564445a453c913e4cb1b77c03144b1813e911c583cbd4c47ac6c',
	},
	parserBase: {
		path: 'sql/plsql/Antlr4ng/PlSqlParserBase.ts',
		sha256: '6da8b47751c322893cf4caac75e8a970a5677ecd3f0beecbc22deaf1043d29a2',
	},
	preprocessor: {
		path: 'sql/plsql/Antlr4ng/PlSqlPreprocessor.ts',
		sha256: '8d2ecb213343cf28e20f8817347aa9d0b2dc5de4588652315ec0c7d7148b23d8',
	},
	javaLexerBase: {
		path: 'sql/plsql/Java/PlSqlLexerBase.java',
		sha256: '6aa8c0969318ebeb8b11c78f7b05c799bff40d6b031c509756137f4bc9526f34',
	},
	javaParserBase: {
		path: 'sql/plsql/Java/PlSqlParserBase.java',
		sha256: 'd3debadef46f1686ff1a434d9e9fc83adab832ca8924c3b72b586ac3e2176435',
	},
	javaPreprocessor: {
		path: 'sql/plsql/Java/PlSqlPreprocessor.java',
		sha256: '3a5dd30b37edb97cd111701b3800472333d26006eb416c5f736b782ca753cdcc',
	},
} as const;

const root = path.resolve(import.meta.dirname, '..');
const grammarRoot = path.join(root, 'grammar');
const upstreamRoot = path.join(grammarRoot, 'upstream');
const adaptedRoot = path.join(grammarRoot, 'adapted');
const baseRoot = path.join(grammarRoot, 'typescript');
const javaRoot = path.join(root, 'java', 'src');

type Adaptation = Readonly<{ file: string; find: string; replace: string; reason: string }>;

const adaptations: readonly Adaptation[] = [
	{
		file: 'PlSqlLexer.g4',
		find: '// Insert here @header for C++ lexer.',
		replace: '@header {import {PlSqlLexerBase} from "../plSqlLexerBase.js";}',
		reason: 'TypeScript lexer base import.',
	},
	{
		file: 'PlSqlParser.g4',
		find: '// Insert here @header for C++ parser.',
		replace: '@header {import {PlSqlParserBase} from "../plSqlParserBase.js";}',
		reason: 'TypeScript parser base import.',
	},
];

const fetchPinned = async (sourcePath: string, expectedDigest: string): Promise<Buffer> => {
	const response = await fetch(`https://raw.githubusercontent.com/antlr/grammars-v4/${PIN.commit}/${sourcePath}`);

	if (!response.ok) {
		throw new Error(`Unable to download ${sourcePath}: ${response.status} ${response.statusText}`);
	}

	const bytes = Buffer.from(await response.arrayBuffer());
	const actual = createHash('sha256').update(bytes).digest('hex');

	if (actual !== expectedDigest) {
		throw new Error(`${sourcePath} digest mismatch: expected ${expectedDigest}, got ${actual}`);
	}

	return bytes;
};

const applyAdaptation = (source: string, adaptation: Adaptation): string => {
	const first = source.indexOf(adaptation.find);

	if (first < 0 || first !== source.lastIndexOf(adaptation.find)) {
		throw new Error(`Adaptation for ${adaptation.file} must match exactly once: ${adaptation.reason}`);
	}

	return source.replace(adaptation.find, adaptation.replace);
};

const main = async (): Promise<void> => {
	const [lexerBytes, parserBytes, lexerBaseBytes, parserBaseBytes, preprocessorBytes, javaLexerBaseBytes, javaParserBaseBytes, javaPreprocessorBytes] =
		await Promise.all([
			fetchPinned(PIN.lexer.path, PIN.lexer.sha256),
			fetchPinned(PIN.parser.path, PIN.parser.sha256),
			fetchPinned(PIN.lexerBase.path, PIN.lexerBase.sha256),
			fetchPinned(PIN.parserBase.path, PIN.parserBase.sha256),
			fetchPinned(PIN.preprocessor.path, PIN.preprocessor.sha256),
			fetchPinned(PIN.javaLexerBase.path, PIN.javaLexerBase.sha256),
			fetchPinned(PIN.javaParserBase.path, PIN.javaParserBase.sha256),
			fetchPinned(PIN.javaPreprocessor.path, PIN.javaPreprocessor.sha256),
		]);

	mkdirSync(upstreamRoot, { recursive: true });
	mkdirSync(adaptedRoot, { recursive: true });
	mkdirSync(baseRoot, { recursive: true });
	mkdirSync(javaRoot, { recursive: true });

	writeFileSync(path.join(upstreamRoot, 'PlSqlLexer.g4'), lexerBytes);
	writeFileSync(path.join(upstreamRoot, 'PlSqlParser.g4'), parserBytes);
	writeFileSync(path.join(upstreamRoot, 'PlSqlLexerBase.ts'), lexerBaseBytes);
	writeFileSync(path.join(upstreamRoot, 'PlSqlParserBase.ts'), parserBaseBytes);
	writeFileSync(path.join(upstreamRoot, 'PlSqlPreprocessor.ts'), preprocessorBytes);
	writeFileSync(path.join(baseRoot, 'plSqlLexerBase.ts'), lexerBaseSource(lexerBaseBytes.toString('utf8')));
	writeFileSync(path.join(baseRoot, 'plSqlParserBase.ts'), parserBaseSource(parserBaseBytes.toString('utf8')));
	writeFileSync(path.join(baseRoot, 'plSqlPreprocessor.ts'), preprocessorSource(preprocessorBytes.toString('utf8')));
	writeFileSync(path.join(javaRoot, 'PlSqlLexerBase.java'), javaSource(javaLexerBaseBytes.toString('utf8')));
	writeFileSync(path.join(javaRoot, 'PlSqlParserBase.java'), javaSource(javaParserBaseBytes.toString('utf8')));
	writeFileSync(path.join(javaRoot, 'PlSqlPreprocessor.java'), javaSource(javaPreprocessorBytes.toString('utf8')));

	let lexer = lexerBytes.toString('utf8');
	let parser = parserBytes.toString('utf8');

	for (const adaptation of adaptations) {
		if (adaptation.file === 'PlSqlLexer.g4') {
			lexer = applyAdaptation(lexer, adaptation);
		} else {
			parser = applyAdaptation(parser, adaptation);
		}
	}

	writeFileSync(path.join(adaptedRoot, 'PlSqlLexer.g4'), lexer);
	writeFileSync(path.join(adaptedRoot, 'PlSqlParser.g4'), parser);

	const adaptedLexer = readFileSync(path.join(adaptedRoot, 'PlSqlLexer.g4'));
	const adaptedParser = readFileSync(path.join(adaptedRoot, 'PlSqlParser.g4'));
	const adaptedParserBase = readFileSync(path.join(baseRoot, 'plSqlParserBase.ts'));
	const adaptedPreprocessor = readFileSync(path.join(baseRoot, 'plSqlPreprocessor.ts'));

	const manifest = {
		schemaVersion: 4,
		upstream: PIN,
		adaptations: adaptations.map((adaptation) => ({ file: adaptation.file, reason: adaptation.reason })),
		adapted: {
			lexerSha256: createHash('sha256').update(adaptedLexer).digest('hex'),
			parserSha256: createHash('sha256').update(adaptedParser).digest('hex'),
			parserBaseSha256: createHash('sha256').update(adaptedParserBase).digest('hex'),
			preprocessorSha256: createHash('sha256').update(adaptedPreprocessor).digest('hex'),
		},
	};
	writeFileSync(path.join(grammarRoot, 'pin.json'), `${JSON.stringify(manifest, null, '\t')}\n`);

	process.stdout.write(
		`Pinned ${PIN.commit}\nAdapted lexer ${manifest.adapted.lexerSha256.slice(0, 12)}\nAdapted parser ${manifest.adapted.parserSha256.slice(0, 12)}\n`,
	);
};

const lexerBaseSource = (upstream: string): string => {
	const adapted = upstream
		.replace(
			'import { CommonToken, Lexer, CharStream, Token, CommonTokenStream } from "antlr4ng";',
			"import {CharStream, Lexer, type Token} from 'antlr4ng';",
		)
		.replace('import { PlSqlPreprocessor } from "./PlSqlPreprocessor.js";', "import {PlSqlPreprocessor} from './plSqlPreprocessor.ts';")
		.replace('  IsQQuoteDelimiter(): boolean {', '  public IsQQuoteDelimiter(): boolean {')
		.replaceAll(' == ', ' === ');

	if (adapted === upstream || !adapted.includes('public IsQQuoteDelimiter') || !adapted.includes("from './plSqlPreprocessor.ts'")) {
		throw new Error('Lexer base adaptation did not match');
	}

	return adapted;
};

const parserBaseSource = (upstream: string): string => {
	const withLexerImport = upstream.replace("import { PlSqlLexer } from './PlSqlLexer.js';", "import {PlSqlLexer} from './generated/PlSqlLexer.ts';");

	if (withLexerImport === upstream) {
		throw new Error('Parser base lexer import adaptation did not match');
	}

	return `${withLexerImport
		.replace("import { Parser, TokenStream, CommonTokenStream } from 'antlr4ng';", "import {Parser, type TokenStream, CommonTokenStream} from 'antlr4ng';")
		.replaceAll(' == ', ' === ')
		.trimEnd()}\n`;
};

/**
 * Adapts the upstream preprocessor to strict indexed access without changing
 * its behavior. Out-of-range reads become `''`, which preserves the existing
 * regex, sign, and cursor checks.
 */
const preprocessorSource = (upstream: string): string => {
	const adapted = upstream
		.replaceAll(/this\.text\[([^[\]]+)\]/gu, 'this.text.charAt($1)')
		.replace('const operator = this.tokens[this.current];', 'const operator = this.tokens[this.current] ?? END_OF_CONDITION;')
		.replace(
			'return COMPARISONS.get(operator)!(left, right);',
			'const comparison = COMPARISONS.get(operator);\n      return comparison === undefined ? null : comparison(left, right);',
		)
		.replace('const word = this.tokens[this.current];', 'const word = this.tokens[this.current] ?? END_OF_CONDITION;')
		.replace(
			"const limit = Condition.withoutPrefix(name, VERSION_LIMIT).split('_')[0]!;",
			"const limit = Condition.withoutPrefix(name, VERSION_LIMIT).split('_')[0] ?? '';",
		)
		.replace('const last = lines[lines.length - 1]!;', "const last = lines.at(-1) ?? '';");

	if (adapted === upstream || adapted.includes('this.text[') || adapted.includes('COMPARISONS.get(operator)!') || adapted.includes('lines.length - 1]!')) {
		throw new Error('Preprocessor adaptation did not match');
	}

	return adapted;
};

const javaSource = (upstream: string): string => upstream.replace(/^\/\/\/\{packageLine\}\n\n/u, '');

await main();
