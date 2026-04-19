import { mkdirSync, rmSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const DEFAULT_DIR = '.wpp-data';

/**
 * Resolve the persistence root and pre-create the subdirectories that Playground
 * will mount on top of the in-memory filesystem. Returns a descriptor the caller
 * turns into --mount entries.
 */
export function preparePersistence({ enabled, dir, reset, persistUploads, mode, cwd }) {
	if (!enabled) {
		return { mounts: [] };
	}

	const root = resolve(cwd, dir || DEFAULT_DIR);

	if (reset && existsSync(root)) {
		rmSync(root, { recursive: true, force: true });
	}

	const dbDir = resolve(root, 'database');
	mkdirSync(dbDir, { recursive: true });

	const mounts = [
		{
			hostPath: dbDir,
			vfsPath: vfsPath(mode, 'database'),
			label: 'SQLite database',
		},
	];

	if (persistUploads) {
		const uploadsDir = resolve(root, 'uploads');
		mkdirSync(uploadsDir, { recursive: true });
		mounts.push({
			hostPath: uploadsDir,
			vfsPath: vfsPath(mode, 'uploads'),
			label: 'Uploads',
		});
	}

	return { root, mounts };
}

/**
 * Playground mounts land relative to the WordPress install at /wordpress.
 * For plugin/theme modes the auto-mount still places user code under
 * wp-content, so database/uploads live in the same canonical location.
 */
function vfsPath(mode, leaf) {
	void mode;
	return `/wordpress/wp-content/${leaf}`;
}

export function describeMounts(mounts) {
	return mounts.map((m) => `${m.label}: ${m.hostPath} → ${m.vfsPath}`);
}
