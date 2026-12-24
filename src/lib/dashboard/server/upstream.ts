export class UpstreamError extends Error {
	readonly code: string;
	readonly retryAt: number;
	readonly status: number;

	constructor(code: string, retryAt = 0, status = 0) {
		super(code);
		this.code = code;
		this.retryAt = retryAt;
		this.status = status;
	}
}

export async function requestJson<T>(url: string, options: RequestInit & { transport?: typeof fetch; timeoutMs?: number; onHeaders?(headers: Headers): void } = {}): Promise<T> {
	const { signal, onHeaders, transport = fetch, timeoutMs = 3500, ...init } = options;
	const timeout = AbortSignal.timeout(timeoutMs);
	let response: Response;
	try {
		response = await transport(url, {
			...init,
			redirect: "manual",
			signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
		});
	} catch {
		throw new UpstreamError("network_error");
	}
	onHeaders?.(response.headers);
	if (!response.ok) {
		const after = response.headers.get("Retry-After");
		const reset = response.headers.get("X-RateLimit-Remaining") === "0"
			? Number(response.headers.get("X-RateLimit-Reset")) * 1000 : 0;
		const until = after && /^\d+$/.test(after) ? Date.now() + Number(after) * 1000 : Date.parse(after ?? "");
		await response.body?.cancel().catch(() => {});
		throw new UpstreamError("http_error", Math.max(until || 0, reset || 0), response.status);
	}
	try {
		return await response.json() as T;
	} catch {
		throw new UpstreamError("invalid_response");
	}
}
