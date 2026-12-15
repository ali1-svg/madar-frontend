export type Revisions = { products: string; company: string };
type Update = Revisions & { scope?: string };

export function readUpdate(raw: string | null): Update | undefined {
  if (!raw) return;
  try {
    const value = JSON.parse(raw);
    if (typeof value?.products === "string" && typeof value.company === "string") {
      return value;
    }
  } catch { /* Ignore incomplete events and invalid storage. */ }
}

const pages = new Set(["/", "/store", "/about", "/search", "/privacy", "/return-policy"]);
const catalog = /^\/(product|accessories|apple-watches|audio|games|laptops|playstation|smart-watches|smartphones|tablets)(\/|$)/;

export function watchesStore(path: string, slugs: string[]) {
  return pages.has(path) || catalog.test(path) || slugs.includes(path.slice(1));
}

// Scope only applies to a live event. Reconnect snapshots have no scope, since
// more than one product or company field may have changed while disconnected.
export function pendingUpdates() {
  let products = false;
  let allProducts = false;
  let company = false;
  let contacts = false;
  const ids = new Set<string>();
  return {
    add(previous: Revisions, current: Update) {
      const productChanged = previous.products !== current.products;
      const companyChanged = previous.company !== current.company;
      if (productChanged) {
        products = true;
        if (typeof current.scope === "string" && /^[a-f0-9]{24}$/i.test(current.scope)) {
          ids.add(current.scope.toLowerCase());
        } else {
          allProducts = true;
        }
      }
      if (companyChanged) {
        company = true;
        contacts ||= current.scope !== "footer";
      }
      return productChanged || companyChanged;
    },
    take(path: string, isShown: (id: string) => boolean) {
      const detail = /^\/product\/([^/]+)\/?$/.exec(path);
      const usesServerProducts = path === "/" || path === "/store" || !pages.has(path);
      const affected = !detail || allProducts || ids.has(detail[1].toLowerCase()) ||
        Array.from(ids).some(isShown);
      const refresh = company || (products && usesServerProducts && affected);
      const result = { products, contacts, refresh };
      products = allProducts = company = contacts = false;
      ids.clear();
      return result;
    },
  };
}
