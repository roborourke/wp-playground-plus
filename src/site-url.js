/**
 * Build the site URL from friendly flags. Matches the validation done by
 * @wp-playground/cli so errors surface here with a clearer message.
 */
export function resolveSiteConfig({ siteUrl, domain, port, https }) {
	if (siteUrl) {
		let parsed;
		try {
			parsed = new URL(siteUrl);
		} catch {
			throw new Error(`--site-url "${siteUrl}" is not a valid URL.`);
		}
		return {
			siteUrl: parsed.toString().replace(/\/$/, ''),
			port: parsed.port ? Number(parsed.port) : defaultPortForProtocol(parsed.protocol),
			host: parsed.hostname,
		};
	}

	const resolvedPort = port ?? (domain ? 80 : 9400);
	const protocol = https ? 'https' : 'http';
	const host = domain || '127.0.0.1';
	const omitPort =
		(protocol === 'http' && resolvedPort === 80) ||
		(protocol === 'https' && resolvedPort === 443);
	const url = omitPort
		? `${protocol}://${host}`
		: `${protocol}://${host}:${resolvedPort}`;

	return { siteUrl: url, port: resolvedPort, host };
}

function defaultPortForProtocol(protocol) {
	return protocol === 'https:' ? 443 : 80;
}

/**
 * Advice for the user when they pick a non-loopback hostname. Playground's
 * HTTP server binds to 127.0.0.1 inside the CLI, so a matching hosts entry is
 * required for the browser to resolve the hostname back to the local machine.
 */
export function hostsAdvice(host) {
	if (!host || host === 'localhost' || host === '127.0.0.1') {
		return null;
	}
	return `If "${host}" does not already resolve to 127.0.0.1, add this to /etc/hosts:\n  127.0.0.1  ${host}`;
}
