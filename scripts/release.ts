import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const packagePath = path.join(root, 'package.json');
const usage = `Usage: pnpm release <version>

Creates a GitHub release for <version> from a clean main branch:
  1. updates package.json when its version differs;
  2. runs pnpm verify;
  3. commits the version bump when needed;
  4. pushes main and an annotated v<version> tag;
  5. creates the GitHub release with generated notes.

Requires the GitHub CLI to be authenticated.`;

type CommandResult = ReturnType<typeof spawnSync>;

const run = (args: readonly string[]): CommandResult => {
	const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });

	if (result.status !== 0) {
		throw new Error(`git ${args.join(' ')} failed:\n${result.stderr}`);
	}

	return result;
};

const gitOutput = (args: readonly string[]): string => {
	const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });

	if (result.status !== 0) {
		throw new Error(`git ${args.join(' ')} failed:\n${result.stderr}`);
	}

	return result.stdout;
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const readPackageVersion = (): string => {
	const parsed: unknown = JSON.parse(readFileSync(packagePath, 'utf8'));

	if (!isRecord(parsed) || typeof parsed['version'] !== 'string') {
		throw new Error('package.json must contain a string version');
	}

	return parsed['version'];
};

const version = process.argv[2];

if (version === '--help' || version === '-h') {
	process.stdout.write(`${usage}\n`);
	process.exit(0);
}

if (version === undefined || process.argv.length > 3) {
	throw new Error(usage);
}

if (!/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/u.test(version)) {
	throw new Error(`Version must be a semantic version without a leading "v": ${version}`);
}

const tag = `v${version}`;

if (gitOutput(['status', '--porcelain']).trim() !== '') {
	throw new Error('Working tree must be clean before releasing');
}

const branch = gitOutput(['symbolic-ref', '--short', 'HEAD']).trim();

if (branch !== 'main') {
	throw new Error(`Release must run from main, not ${branch}`);
}

const localTag = spawnSync('git', ['rev-parse', '-q', '--verify', `refs/tags/${tag}`], { cwd: root, encoding: 'utf8' });

if (localTag.status === 0) {
	throw new Error(`Tag ${tag} already exists`);
}

const remoteTag = spawnSync('git', ['ls-remote', '--tags', 'origin', `refs/tags/${tag}`], { cwd: root, encoding: 'utf8' });

if (remoteTag.status !== 0) {
	throw new Error(`Unable to inspect remote tags:\n${remoteTag.stderr}`);
}

if (remoteTag.stdout.trim() !== '') {
	throw new Error(`Remote tag ${tag} already exists`);
}

const currentVersion = readPackageVersion();
const packageChanged = currentVersion !== version;

if (packageChanged) {
	const parsed: unknown = JSON.parse(readFileSync(packagePath, 'utf8'));

	if (!isRecord(parsed)) {
		throw new Error('package.json must contain an object');
	}

	writeFileSync(packagePath, `${JSON.stringify({ ...parsed, version }, null, '\t')}\n`);
	process.stdout.write(`Updated package.json version ${currentVersion} -> ${version}\n`);
}

const verify = spawnSync('pnpm', ['verify'], { cwd: root, stdio: 'inherit' });

if (verify.status !== 0) {
	throw new Error('pnpm verify failed');
}

if (packageChanged) {
	run(['add', 'package.json']);
	run(['commit', '-m', `chore(release): ${tag}`]);
}

run(['tag', '-a', tag, '-m', tag]);
run(['push', 'origin', 'HEAD']);
run(['push', 'origin', tag]);

const release = spawnSync('gh', ['release', 'create', tag, '--title', tag, '--generate-notes'], { cwd: root, stdio: 'inherit' });

if (release.status !== 0) {
	throw new Error(`GitHub release creation failed for ${tag}`);
}

process.stdout.write(`Released ${tag}\n`);
