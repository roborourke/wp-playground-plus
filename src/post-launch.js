import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

/**
 * Execute a wp-cli command against a running Playground instance by invoking
 * the "wp-cli" blueprint step on the exposed worker. The step is imported
 * lazily so the dependency only loads when post-launch commands are requested.
 */
async function runWpCli(playground, command) {
	const { wpCLI } = await import('@wp-playground/blueprints');
	const normalised = command.trim().replace(/^wp\s+/, '');
	try {
		const result = await wpCLI(playground, {
			command: `wp ${normalised}`,
		});
		if (result?.text) {
			stdout.write(result.text);
			if (!result.text.endsWith('\n')) stdout.write('\n');
		}
		if (result?.errors) {
			process.stderr.write(result.errors);
		}
		return result?.exitCode ?? 0;
	} catch (err) {
		// wpCLI throws on non-zero exit codes with a string of collected errors.
		process.stderr.write(`${err?.message || err}\n`);
		return 1;
	}
}

export async function runScriptedCommands({ playground, commands, file }) {
	const queue = [...commands];
	if (file) {
		const contents = readFileSync(file, 'utf8');
		for (const line of contents.split(/\r?\n/)) {
			const trimmed = line.trim();
			if (!trimmed || trimmed.startsWith('#')) continue;
			queue.push(trimmed);
		}
	}
	for (const cmd of queue) {
		stdout.write(`\n$ wp ${cmd.replace(/^wp\s+/, '')}\n`);
		const code = await runWpCli(playground, cmd);
		if (code !== 0) {
			stdout.write(`[wpp] command exited with code ${code}\n`);
		}
	}
}

export async function startInteractiveShell({ playground, siteUrl }) {
	const rl = createInterface({ input: stdin, output: stdout });
	stdout.write(
		`\n[wpp] Interactive wp-cli shell connected to ${siteUrl}. Type "help", "exit" to quit.\n`
	);
	try {
		while (true) {
			const line = (await rl.question('wpp> ')).trim();
			if (!line) continue;
			if (line === 'exit' || line === 'quit') break;
			if (line === 'help') {
				stdout.write(
					'Commands are passed to wp-cli. Examples: plugin list, user create alice alice@example.test --role=editor, db query "SHOW TABLES"\n'
				);
				continue;
			}
			try {
				await runWpCli(playground, line);
			} catch (err) {
				stdout.write(`[wpp] ${err?.message || err}\n`);
			}
		}
	} finally {
		rl.close();
	}
}
