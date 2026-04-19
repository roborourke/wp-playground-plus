# wp-playground-plus

A thin wrapper around [`@wp-playground/cli`](https://wordpress.github.io/wordpress-playground/developers/local-development/wp-playground-cli/)
that adds three things that are awkward with the bare CLI today:

1. **Custom local hostnames** — serve on `http://mysite.test` (or any `*.test`
   domain), which is necessary for WordPress multisite because multisite refuses
   to install against a host that includes a port.
2. **Post-launch WP‑CLI commands** — run one or more `wp ...` commands after
   Playground boots, or drop into an interactive shell connected to the running
   site. Blueprints run once at boot; this is for everything you want to do
   _after_.
3. **Persistent SQLite + uploads** — when you point Playground at a plugin or
   theme directory, your database is thrown away on every restart. `--persist`
   mounts `wp-content/database` (and optionally `wp-content/uploads`) into a
   local directory so your data survives across runs.

It does all of this by calling `runCLI()` from `@wp-playground/cli`
programmatically, so every upstream flag still works — we just add friendlier
defaults and a handful of extra options.

## Install

```bash
npm install
# or run directly with npx:
npx wp-playground-plus --help
```

Requires Node.js 20.18+ (same as `@wp-playground/cli`).

## Quick start

```bash
# Plugin development with a persistent DB at http://myplugin.test
cd my-plugin
wp-playground-plus --domain myplugin.test --port 80 --persist --login

# Theme development, run a couple of WP-CLI commands after boot
cd my-theme
wp-playground-plus --persist \
  --exec "theme activate $(basename "$PWD")" \
  --exec "option update blogname 'Dev site'"

# Boot from a blueprint, then drop into an interactive wp-cli shell
wp-playground-plus \
  --blueprint ./blueprint.json \
  --domain network.test --port 80 \
  --shell
```

## Custom hostnames (and why multisite needs them)

WordPress multisite stores site addresses in the database without a port, so
`DOMAIN_CURRENT_SITE` can't be `127.0.0.1:9400`. Playground's CLI does accept
`--site-url`, but you still have to pair it with the right port and an
`/etc/hosts` entry. `wp-playground-plus` stitches this together:

```bash
wp-playground-plus --domain network.test --port 80
```

produces `--site-url http://network.test` (port 80 is omitted from the URL),
and asks Playground to bind on port 80. You'll need:

- A matching entry in `/etc/hosts`: `127.0.0.1  network.test`
- Permission to bind port 80 (typically `sudo`, or use `authbind` / a
  non-privileged port). The wrapper prints a reminder at startup.

If you prefer a non-privileged port, drop the `--port 80` and browse to
`http://network.test:9400` — fine for single-site development, but multisite
install will fail with a port in the domain.

Need full control? `--site-url http://whatever.example:8080` takes precedence
over `--domain` / `--port` / `--https`.

## Post-launch WP‑CLI commands

Blueprints are great for _initial_ setup, but you often want to run something
after the site is live (e.g. seeding fixtures, configuring an option, or
debugging via `wp db query`). Two ways:

```bash
# One-shot: run each command, then keep the server running.
wp-playground-plus --exec "plugin list" --exec "user create alice alice@example.test --role=editor"

# From a file (one command per line, # for comments):
wp-playground-plus --exec-file ./scripts/bootstrap.wpcli

# Interactive shell:
wp-playground-plus --shell
# wpp> plugin list
# wpp> option update blogname "Dev site"
# wpp> exit
```

Commands are forwarded to the `wp-cli` step from
[`@wp-playground/blueprints`](https://wordpress.github.io/wordpress-playground/blueprints/steps/),
so anything valid there (including the leading `wp`) works. You can omit the
leading `wp` — the wrapper adds it.

## SQLite + uploads persistence

Playground's filesystem is reset on every run. For plugin/theme development
that's usually fine for the code, but annoying for the database. `--persist`
mounts the SQLite database directory (and optionally uploads) into a local
folder:

```bash
# Default persistence dir: ./.wpp-data
wp-playground-plus --persist

# Custom directory:
wp-playground-plus --persist --persist-dir ./wp-data

# Start fresh:
wp-playground-plus --persist --reset

# Database only (skip uploads):
wp-playground-plus --persist --no-persist-uploads
```

Under the hood this translates to:

```
--mount <persist-dir>/database:/wordpress/wp-content/database
--mount <persist-dir>/uploads:/wordpress/wp-content/uploads
```

Which means your `.ht.sqlite` file and media live on the host filesystem and
survive restarts, while the rest of WordPress continues to be provisioned
fresh by Playground on every boot.

## Options

Run `wp-playground-plus --help` for the full list. The most common ones:

| Flag | Purpose |
| ---- | ------- |
| `--mode auto\|plugin\|theme\|wp-content\|none` | How to auto-detect/mount the current directory. `auto` is the default and matches what `@wp-playground/cli --auto-mount` does. |
| `--path <dir>` | Override which directory is mounted (defaults to `.`). |
| `--domain <host>` / `--host` | Custom hostname, e.g. `mysite.test`. |
| `--port <n>` | Listen port. Defaults to 9400, or 80 when `--domain` is set. |
| `--https` | Advertise the site URL with `https://`. TLS must be terminated upstream. |
| `--site-url <url>` | Explicit site URL; overrides `--domain`/`--port`/`--https`. |
| `--wp <version>` / `--php <version>` | Pin WordPress/PHP versions. |
| `--blueprint <path>` | Blueprint JSON to run on boot. |
| `--login` | Auto-login as admin after boot. |
| `--phpmyadmin <path>` | Mount phpMyAdmin at the given path. |
| `--mount /host:/vfs` | Additional raw mount, repeatable. |
| `--persist` / `--persist-dir <dir>` | Persist SQLite + uploads across runs. |
| `--no-persist-uploads` | Persist the DB only. |
| `--reset` | Delete the persistence directory before booting. |
| `--exec "<wp-cli cmd>"` | Run a WP‑CLI command after boot, repeatable. |
| `--exec-file <path>` | Run WP‑CLI commands from a file. |
| `--shell` | Open an interactive WP‑CLI shell after boot. |
| `--verbose` | Forward `--verbosity debug` to Playground. |

## How it relates to the upstream CLI

The wrapper imports `@wp-playground/cli` directly and calls `runCLI()` with the
`server` command. Every feature of the upstream CLI (Blueprint v1/v2,
`--phpmyadmin`, `--mount`, `--wp`, `--php`, `--login`, etc.) is available; we
just add a few opinionated wrappers on top.

The `RunCLIServer` returned by `runCLI` gives us the `playground` worker proxy
which we use to run `wp-cli` steps post-boot via
[`@wp-playground/blueprints`](https://www.npmjs.com/package/@wp-playground/blueprints).

## References

- [Playground CLI docs](https://wordpress.github.io/wordpress-playground/developers/local-development/wp-playground-cli/)
- [`@wp-playground/cli` on npm](https://www.npmjs.com/package/@wp-playground/cli)
- [Blueprint steps reference](https://wordpress.github.io/wordpress-playground/blueprints/steps/)
- [WordPress Playground home](https://wordpress.github.io/wordpress-playground/)
