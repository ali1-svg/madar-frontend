// Compatibility with existing admin handlers. They already expire their Next tags.
export function notifyStore(_topic: "company" | "products", _scope?: string) {}
