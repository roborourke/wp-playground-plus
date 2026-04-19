import { resolve } from 'node:path';
import { existsSync, statSync } from 'node:fs';

import { parseArgs } from './args.js';
import { resolveSiteConfig, hostsAdvice } from './site-url.js';
import { preparePersistence, describeMounts } from './persistence.js';
import { runScriptedCommands, startInteractiveShell } from './post-launch.js';

/**
 * Translate --mode/--path into the flags @wp-playground/cli expects. Playground
 * auto-detects plugin/theme/wp-content layouts from the supplied directory, so
 * we just point it at the right path.
 */
function resolveMount({ mode, path, cwd }) {
	if (mode === 'none') return { autoMount: undefined, path: undefined };
	const target = resolve(cwd, path || '.');
	if (!existsSync(target) || !statSync(target).isDirectory()) {
		throw new Error(`--path "${target}" is not a directory.`);
	}
	return { autoMount: target, path: target };
}

export async function main(argv) {
	const args = parseArgs(argv);
	const cwd = process.cwd();

	const site = resolveSiteConfig({
		siteUrl: args['site-url'],
		domain: args.domain,
		port: args.port,
		https: args.https,
	});

	const mount = resolveMount({ mode: args.mode, path: args.path, cwd });

	const persistence = preparePersistence({
		enabled: args.persist || Boolean(args['persist-dir']),
		dir: args['persist-dir'] || null,
		reset: args.reset,
		persistUploads: !args['no-persist-uploads'],
		mode: args.mode,
		cwd,
	});

	const mounts = [
		...persistence.mounts.map((m) => ({ hostPath: m.hostPath, vfsPath: m.vfsPath })),
		...args.mount.map(parseMountString),
	];

	const { runCLI } = await import('@wp-playground/cli');

	const serverArgs = {
		command: 'server',
		port: site.port,
		'site-url': site.siteUrl,
		login: args.login,
		wp: args.wp,
		php: args.php,
		blueprint: args.blueprint ? await loadBlueprint(args.blueprint, cwd) : undefined,
		'blueprint-may-read-adjacent-files': args.blueprint ? true : undefined,
		autoMount: mount.autoMount,
		path: mount.path,
		mount: mounts.length ? mounts : undefined,
		phpmyadmin: args.phpmyadmin,
		verbosity: args.verbose ? 'debug' : 'normal',
		// Persistence mounts expect the SQLite integration to run, so only skip
		// when the user is not persisting or explicitly mounting a DB directory.
		skipSqliteSetup: false,
	};

	// Strip undefined so yargs-in-Playground doesn't complain.
	for (const key of Object.keys(serverArgs)) {
		if (serverArgs[key] === undefined) delete serverArgs[key];
	}

	printStartupBanner({ site, mode: args.mode, persistence, mounts });

	const server = await runCLI(serverArgs);

	registerShutdown(server);

	if (args.open === 'browser') {
		await tryOpenBrowser(site.siteUrl);
	}

	try {
		if (args.exec.length || args['exec-file']) {
			await runScriptedCommands({
				playground: server.playground,
				commands: args.exec,
				file: args['exec-file'],
			});
		}
		if (args.shell) {
			await startInteractiveShell({
				playground: server.playground,
				siteUrl: site.siteUrl,
			});
			await server[Symbol.asyncDispose]?.();
			return;
		}
	} catch (err) {
		console.error(`[wpp] post-launch error: ${err?.message || err}`);
	}

	console.log(`\n[wpp] Server ready at ${site.siteUrl}. Press Ctrl+C to stop.`);
}

function parseMountString(entry) {
	const [hostPath, vfsPath] = String(entry).split(':');
	if (!hostPath || !vfsPath) {
		throw new Error(
			`Invalid --mount value "${entry}". Expected /host/path:/vfs/path.`
		);
	}
	return { hostPath, vfsPath };
}

async function loadBlueprint(blueprintPath, cwd) {
	const abs = resolve(cwd, blueprintPath);
	const { readFile } = await import('node:fs/promises');
	const raw = await readFile(abs, 'utf8');
	try {
		return JSON.parse(raw);
	} catch (err) {
		throw new Error(`Failed to parse blueprint at ${abs}: ${err.message}`);
	}
}

function printStartupBanner({ site, mode, persistence, mounts }) {
	console.log('[wpp] Starting WordPress Playground Plus');
	console.log(`      Mode:     ${mode}`);
	console.log(`      Site URL: ${site.siteUrl}`);
	const advice = hostsAdvice(site.host);
	if (advice) console.log(`      ${advice.replace(/\n/g, '\n      ')}`);
	if (persistence.root) {
		console.log(`      Persist:  ${persistence.root}`);
		for (const line of describeMounts(persistence.mounts)) {
			console.log(`                · ${line}`);
		}
	}
	const extraMounts = mounts.length - persistence.mounts.length;
	if (extraMounts > 0) {
		console.log(`      Extra mounts: ${extraMounts}`);
	}
}

function registerShutdown(server) {
	let closing = false;
	const stop = async () => {
		if (closing) return;
		closing = true;
		try {
			await server[Symbol.asyncDispose]?.();
		} finally {
			process.exit(0);
		}
	};
	process.on('SIGINT', stop);
	process.on('SIGTERM', stop);
}

async function tryOpenBrowser(url) {
	const { spawn } = await import('node:child_process');
	const opener =
		process.platform === 'darwin'
			? 'open'
			: process.platform === 'win32'
				? 'start'
				: 'xdg-open';
	try {
		spawn(opener, [url], { stdio: 'ignore', detached: true }).unref();
	} catch {
		// Silently ignore — the URL is already printed.
	}
}
