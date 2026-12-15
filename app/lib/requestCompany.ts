"use client";

// Each tab shares only the current request. Never persist a personalized response.
async function loadCompany(signal: AbortSignal) {
  const response = await fetch("/api/company", { cache: "no-store", signal });
  if (!response.ok) throw new Error("Company data unavailable");
  const company = await response.json();
  signal.throwIfAborted();
  return company;
}

let active: { controller: AbortController; result: ReturnType<typeof loadCompany> } | undefined;

export function requestCompany(force = false) {
  if (active && !force) return active.result;
  active?.controller.abort();
  const controller = new AbortController();
  const result = loadCompany(controller.signal).finally(() => {
    if (active?.controller === controller) active = undefined;
  });
  active = { controller, result };
  return result;
}
