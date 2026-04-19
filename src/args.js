import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';

export function parseArgs(argv) {
	return yargs(argv)
		.scriptName('wp-playground-plus')
		.usage('$0 [options]')
		.option('mode', {
			describe:
				'How to auto-mount the current directory. "auto" inspects the cwd for a plugin, theme or wp-content layout.',
			choices: ['auto', 'plugin', 'theme', 'wp-content', 'none'],
			default: 'auto',
			type: 'string',
		})
		.option('path', {
			describe:
				'Directory to mount (defaults to the current working directory when --mode is not "none").',
			type: 'string',
		})
		.option('domain', {
			alias: 'host',
			describe:
				'Local hostname to serve from, e.g. mysite.test. Multisite requires a hostname without a port; pair this with --port 80 (may require elevated privileges) or add a matching /etc/hosts entry.',
			type: 'string',
		})
		.option('port', {
			describe: 'Port to listen on. Defaults to 9400, or 80 when --domain is set.',
			type: 'number',
		})
		.option('https', {
			describe:
				'Build the advertised site URL with the https:// scheme. The built-in server still speaks plain HTTP, so terminate TLS upstream (e.g. Caddy).',
			type: 'boolean',
			default: false,
		})
		.option('site-url', {
			describe:
				'Fully-qualified site URL. Overrides --domain/--port/--https when provided.',
			type: 'string',
		})
		.option('wp', {
			describe: 'WordPress version.',
			type: 'string',
		})
		.option('php', {
			describe: 'PHP version.',
			type: 'string',
		})
		.option('blueprint', {
			describe: 'Path to a Blueprint JSON file to run on boot.',
			type: 'string',
		})
		.option('login', {
			describe: 'Auto-login as the administrator after boot.',
			type: 'boolean',
			default: false,
		})
		.option('phpmyadmin', {
			describe: 'Mount phpMyAdmin at the given path (default /phpmyadmin when used as a flag).',
			type: 'string',
		})
		.option('mount', {
			describe:
				'Extra directory mount, forwarded to Playground. Format: /host/path:/vfs/path. Repeatable.',
			type: 'array',
			default: [],
		})
		.option('persist', {
			describe:
				'Persist the SQLite database (and uploads) between runs by mounting wp-content/database and wp-content/uploads to a local directory.',
			type: 'boolean',
			default: false,
		})
		.option('persist-dir', {
			describe:
				'Directory used for persistence (defaults to ./.wpp-data). Implies --persist when set.',
			type: 'string',
		})
		.option('no-persist-uploads', {
			describe: 'Skip persisting wp-content/uploads even when --persist is set.',
			type: 'boolean',
			default: false,
		})
		.option('reset', {
			describe: 'Delete the persistence directory before booting.',
			type: 'boolean',
			default: false,
		})
		.option('exec', {
			describe:
				'Run a wp-cli command after boot. Repeatable. Example: --exec "plugin list" --exec "user create alice alice@example.test --role=editor"',
			type: 'array',
			default: [],
		})
		.option('exec-file', {
			describe:
				'Read wp-cli commands from a file (one per line, # for comments) and run them after boot.',
			type: 'string',
		})
		.option('shell', {
			describe:
				'After boot, open an interactive wp-cli shell. Type wp-cli subcommands (or "php <file>", "exit") at the prompt.',
			type: 'boolean',
			default: false,
		})
		.option('open', {
			describe: 'Print the launch URL; with --open=browser, attempt to open it.',
			type: 'string',
		})
		.option('verbose', {
			describe: 'Verbose logging (sets Playground verbosity to debug).',
			type: 'boolean',
			default: false,
		})
		.help()
		.alias('help', 'h')
		.example(
			'$0 --mode plugin --domain myplugin.test --port 80 --persist',
			'Serve the current plugin directory at http://myplugin.test with a persistent SQLite DB'
		)
		.example(
			'$0 --persist --persist-dir ./wp-data --reset',
			'Start from a clean persistence directory and keep SQLite + uploads in ./wp-data'
		)
		.example(
			'$0 --mode theme --persist --exec "theme activate $(basename $PWD)" --exec "option update blogname \"Dev site\""',
			'Serve the current theme and run wp-cli bootstrap commands after boot'
		)
		.example(
			'$0 --blueprint ./blueprint.json --domain network.test --port 80 --shell',
			'Boot from a blueprint, then drop into an interactive wp-cli shell'
		)
		.strict()
		.parseSync();
}

// Convenience re-export so the bin script can use hideBin directly if needed.
export { hideBin };
