export function disposeResources(...release: Array<() => void>) {
	const errors: unknown[] = [];
	for (const dispose of release) {
		try {
			dispose();
		} catch (error) {
			errors.push(error);
		}
	}

	if (errors.length) {
		console.warn("Could not release background resources.", new AggregateError(errors));
	}
}
