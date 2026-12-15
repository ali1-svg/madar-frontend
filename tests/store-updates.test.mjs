import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import { EventEmitter } from "node:events";
import ts from "typescript";

const require = createRequire(import.meta.url);
const id = "12345678901234567890abcd";
const other = "abcdefabcdefabcdefabcdef";
const read = path => readFileSync(new URL("../app/" + path, import.meta.url), "utf8");

// Run only the specified modules. No Next build, env files, database or network.
function load(path, imports = {}, globals = {}) {
  const source = ts.transpileModule(read(path), {
    fileName: path,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports = {};
  const resolve = name => {
    assert.ok(Object.hasOwn(imports, name), "Unexpected import " + name);
    return imports[name];
  };
  const run = new Function("require", "exports", ...Object.keys(globals), source);
  run(resolve, exports, ...Object.values(globals));
  return exports;
}

const events = load("lib/storeEvents.ts");
const start = { products: "a", company: "b" };
const edit = { ...start, products: "c", scope: id };
const footer = { ...start, company: "d", scope: "footer" };

test("one product edit affects its page, displayed recommendations and catalog, not unrelated pages", () => {
  function actions(path, shown = []) {
    const group = events.pendingUpdates();
    group.add(start, edit);
    return group.take(path, key => shown.includes(key));
  }
  for (const path of ["/", "/store", "/phones", "/smartphones/model", "/product/" + id]) {
    assert.equal(actions(path).refresh, true, path);
  }
  for (const path of ["/about", "/privacy", "/return-policy", "/product/" + other]) {
    assert.equal(actions(path).refresh, false, path);
  }
  assert.equal(actions("/product/" + other, [id]).refresh, true);
  assert.deepEqual(actions("/search"), { products: true, contacts: false, refresh: false });
  assert.equal(events.watchesStore("/admin/products", []), false);
  assert.equal(events.watchesStore("/phones", ["phones"]), true);
});

test("unscoped snapshots recover missed edits, malformed and duplicate frames are ignored", () => {
  const group = events.pendingUpdates();
  assert.equal(events.readUpdate("broken"), undefined);
  assert.equal(events.readUpdate("{}"), undefined);
  assert.equal(group.add(start, start), false);
  group.add(start, { products: "new", company: "new" });
  assert.deepEqual(group.take("/product/" + other, () => false),
    { products: true, contacts: true, refresh: true });
});

function mount(path, saved) {
  const streams = [];
  let cleanup, count = 0, next = 0;
  const timers = new Map();
  const calls = [];
  const document = Object.assign(new EventTarget(), { hidden: false, querySelector: () => null });
  class EventSource {
    constructor(url) {
      assert.equal(url, "https://backend.example/api/products/updates/stream");
      streams.push(this);
    }
    close() { this.closed = true; }
  }
  const window = {
    EventSource, dispatchEvent: event => calls.push(event.type),
    clearTimeout: key => timers.delete(key),
    setTimeout: fn => { timers.set(++next, fn); return next; },
  };
  const sessionStorage = { getItem: () => saved, setItem: (_, value) => { saved = value; } };
  const component = load("components/StoreUpdates.tsx", {
    react: { useRef: current => ({ current }), useEffect: effect => { cleanup = effect(); } },
    "next/navigation": { usePathname: () => path, useRouter: () => ({ refresh: () => count++ }) },
    "../lib/storeEvents": events,
  }, { window, document, EventSource, sessionStorage, process: { env: { NEXT_PUBLIC_API_URL: "https://backend.example/" } } });
  component.default({ slugs: [] });
  return {
    calls, document, stream: streams[0], timers, cleanup, count: () => count, saved: () => saved,
    send: data => streams[0].onmessage({ data: JSON.stringify(data) }),
    flush: () => { for (const tick of [...timers.values()]) tick(); },
  };
}

test("initial load stays idle, footer-only update skips contact fetch and disconnect cleans up", () => {
  const tab = mount("/store");
  tab.send(start);
  tab.send(start);
  assert.equal(tab.timers.size, 0);
  tab.send(footer);
  tab.flush();
  assert.equal(tab.count(), 1);
  assert.deepEqual(tab.calls, []);
  tab.send({ ...footer, company: "e", scope: undefined });
  tab.flush();
  assert.deepEqual(tab.calls, ["company-updated"]);
  assert.equal(tab.count(), 2);
  tab.cleanup();
  assert.equal(tab.stream.closed, true);
});

test("burst in a hidden tab becomes one refresh with both changes, no lost revision on reconnect", () => {
  const tab = mount("/product/" + id);
  tab.send(start);
  tab.document.hidden = true;
  tab.send(edit);
  tab.send({ products: "f", company: "b", scope: other });
  tab.send({ products: "f", company: "g" });
  assert.equal(tab.timers.size, 1);
  tab.flush();
  assert.equal(tab.count(), 0);
  assert.deepEqual(JSON.parse(tab.saved()), start);
  tab.document.hidden = false;
  tab.document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(tab.count(), 1);
  assert.deepEqual(tab.calls, ["catalog-updated", "company-updated"]);
  tab.cleanup();
  const reconnect = mount("/store", tab.saved());
  reconnect.send({ products: "f", company: "g" });
  assert.equal(reconnect.timers.size, 0);
  reconnect.cleanup();
});

test("real publisher and Express subscriber agree on signed scope, legacy snapshots and validation", async () => {
  const process = { env: { ADMIN_INTERNAL_TOKEN: randomBytes(32).toString("hex"), BACKEND_URL: "https://backend.example" } };
  const after = [];
  const messages = [];
  const service = {};
  const runBackend = new Function("module", "require", "process", read("../../madr-backend/routes/storeUpdates.js"));
  const backend = {};
  runBackend(backend, require, process);
  Object.assign(service, backend.exports);
  const client = Object.assign(new EventEmitter(), {
    set: () => {}, write: s => { messages.push(JSON.parse(s.split("data: ")[1])); return true; },
  });
  const publish = headers => {
    let status;
    service.publish({ headers }, {
      sendStatus: value => { status = value; },
      status: value => { status = value; return { end() {} }; },
    });
    return status;
  };
  let signed;
  const publisher = load("lib/storeUpdates.ts", {
    "node:crypto": require("node:crypto"), "next/server": { after: fn => after.push(fn) },
  }, { process, fetch: async (url, { headers }) => {
    assert.equal(url, "https://backend.example/api/products/updates/publish");
    signed = headers;
    return { ok: publish(headers) === 204 };
  } });
  try {
    service.subscribe({}, client);
    publisher.notifyStore("products", id);
    assert.equal(messages.length, 1);
    await after.shift()();
    assert.equal(messages[1].scope, id);
    assert.notEqual(messages[1].products, messages[0].products);
    assert.equal(messages[1].company, messages[0].company);
    assert.equal(publish({ ...signed, scope: other }), 403);
    assert.equal(messages.length, 2);
    publisher.notifyStore("company", "footer");
    await after.shift()();
    assert.equal(messages[2].scope, "footer");
    assert.notEqual(messages[2].company, messages[1].company);
    assert.equal(messages[2].products, messages[1].products);
    publisher.notifyStore("company");
    await after.shift()();
    assert.equal(messages[3].scope, undefined);
  } finally {
    client.emit("close");
  }
});

test("failed saves do not invalidate or publish, successful saves invalidate before publishing", async () => {
  let ok = false;
  const log = [];
  const imports = {
    "@/app/lib/storeUpdates": { notifyStore: (...args) => log.push(args) },
    "next/cache": { revalidateTag: tag => log.push(tag), revalidatePath: (_, type) => assert.notEqual(type, "layout") },
    "next/server": { NextResponse: Response },
    "../_lib": { getBackend: () => "https://backend.example", forwardCookies: (_, init) => init },
    "../../../lib/companyCache": { COMPANY_TAG: "company" },
    "../../../../lib/productsCache": { PRODUCTS_TAG: "products" },
  };
  imports["../../_lib"] = imports["../_lib"];
  const globals = { fetch: async () => Response.json({}, { status: ok ? 200 : 400 }) };
  const company = load("api/admin/company/route.ts", imports, globals);
  const product = load("api/admin/products/[id]/route.ts", imports, globals);
  const request = { json: async () => ({ footerItems: [] }) };
  const params = { params: Promise.resolve({ id }) };
  await company.PUT(request);
  await product.PUT(request, params);
  assert.deepEqual(log, []);
  ok = true;
  await company.PUT(request);
  await company.PUT({ json: async () => ({ nameAr: "Test" }) });
  await product.PUT(request, params);
  assert.deepEqual(log, ["company", ["company", "footer"], "company", ["company", undefined],
    "products", "product-" + id, ["products", id]]);
});

test("empty recommendations are final, an upstream failure is eligible for retry", async () => {
  let ok = true;
  const cache = load("lib/productsCache.ts", {
    react: { cache: fn => fn }, "next/cache": { unstable_cache: fn => fn },
  }, { process: { env: {} }, fetch: async () => Response.json([], { status: ok ? 200 : 503 }) });
  assert.deepEqual(await cache.getSimilarProducts(id), []);
  ok = false;
  assert.equal(await cache.getSimilarProducts(id), undefined);
});

test("all ten footer upload, remove and item mutations publish once only after success", async () => {
  const operations = {
    "footer-file/[key]": ["POST", "DELETE"],
    "footer-image/[key]": ["POST", "DELETE"],
    "footer-items/file/[index]": ["POST", "DELETE"],
    "footer-items/image/[index]": ["POST", "DELETE"],
    "footer-items/add": ["POST"],
    "footer-items/[index]": ["DELETE"],
  };
  for (const [route, methods] of Object.entries(operations)) {
    let ok = false;
    const log = [];
    const handler = load("api/admin/company/" + route + "/route.ts", {
      "@/app/lib/storeUpdates": { notifyStore: (...args) => log.push(args) },
      "@/app/lib/companyCache": { COMPANY_TAG: "company" },
      "@/app/api/admin/_lib": { getBackend: () => "https://backend.example", forwardCookies: (_, init) => init },
      "next/cache": { revalidateTag: tag => log.push(tag), revalidatePath: () => assert.fail("Unexpected full layout invalidation") },
      "next/server": { NextResponse: Response },
    }, { fetch: async () => Response.json({}, { status: ok ? 200 : 400 }) });
    for (const method of methods) {
      const send = () => handler[method]({ formData: async () => new FormData() },
        { params: Promise.resolve({ index: "0", key: "file1" }) });
      ok = false;
      await send();
      assert.deepEqual(log, []);
      ok = true;
      await send();
      assert.deepEqual(log.splice(0), ["company", ["company", "footer"]], route);
    }
  }
});

test("category displays refreshed server props despite preserved component state", () => {
  const states = [];
  let index = 0;
  const category = load("(categories)/[slug]/CategoryPageClient.tsx", {
    "react/jsx-runtime": require("react/jsx-runtime"),
    react: {
      useEffect: () => {},
      useState: value => [states[index++] ??= value, () => {}],
    },
    "next/navigation": {},
    "../../lib/categoryConfig": { slugConfigs: { phones: { filters: {} } } },
    "../../lib/sortProducts": {},
    "./components/CategoryHero": { default: "header" },
    "./components/ProductsGrid": { default: "section" },
  });
  function render(price) {
    index = 0;
    const tree = category.default({ slug: "phones", initialProducts: [{ _id: id, price }] });
    return tree.props.children[1].props.children.props.products[0].price;
  }
  assert.equal(render(120), 120);
  assert.equal(render(100), 100);
});

test("search issues one fresh query per change and removes listener on unmount", async () => {
  const window = new EventTarget();
  let cleanup, requests = 0, results;
  const search = load("search/SearchClient.tsx", {
    "react/jsx-runtime": require("react/jsx-runtime"),
    "next/navigation": { useSearchParams: () => new URLSearchParams("q=phones") },
    "../components/products/ProductCard": { default: "article" },
    react: {
      useState: initial => [initial, value => { if (Array.isArray(value)) results = value; }],
      useEffect: effect => { cleanup = effect(); },
    },
  }, { window, fetch: async () => Response.json([{ price: ++requests }]) });
  search.default();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(results, [{ price: 1 }]);
  window.dispatchEvent(new Event("catalog-updated"));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(results, [{ price: 2 }]);
  cleanup();
  window.dispatchEvent(new Event("catalog-updated"));
  assert.equal(requests, 2);
});

test("company reads share only in-flight work and a forced update supersedes it", async () => {
  const calls = [];
  const { requestCompany } = load("lib/requestCompany.ts", {}, {
    fetch: (url, options) => new Promise(resolve => calls.push({ url, options, resolve })),
  });
  const first = requestCompany();
  const duplicate = requestCompany();
  assert.equal(first, duplicate);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.cache, "no-store");
  calls[0].resolve(Response.json({ nameAr: "before" }));
  assert.deepEqual(await first, { nameAr: "before" });
  const slow = requestCompany();
  const changed = requestCompany(true);
  assert.equal(calls.length, 3);
  assert.equal(calls[1].options.signal.aborted, true);
  calls[1].resolve(Response.json({ nameAr: "old" }));
  await assert.rejects(slow, { name: "AbortError" });
  assert.equal(requestCompany(), changed);
  calls[2].resolve(Response.json({ nameAr: "after" }));
  assert.deepEqual(await changed, { nameAr: "after" });
});

test("home groups a small catalog in one request and keeps the latest 50 per category", async () => {
  const rows = Array.from({ length: 56 }, (_, i) => ({ _id: i, category: i === 2 ? "Cases" : "Phones" }));
  const urls = [];
  const products = load("lib/productsCache.ts", {
    react: { cache: fn => fn }, "next/cache": { unstable_cache: fn => fn },
  }, { process: { env: {} }, fetch: async url => { urls.push(url); return Response.json(rows); } });
  const [phones, cases] = await products.getHomeProductLists(["phones", "Cases"], [{ count: 55 }, { count: 1 }]);
  assert.equal(urls.length, 1);
  assert.deepEqual(phones, rows.filter(row => row.category === "Phones").slice(0, 50));
  assert.deepEqual(cases, [rows[2]]);
  await products.getHomeProductLists(["phones", "Cases"], [{ count: 600 }]);
  assert.match(urls[1], /category=phones&limit=50/);
  assert.match(urls[2], /category=Cases&limit=50/);
});

test("catalog metadata retries outages and reuses the same successful banner set across different sort orders", async () => {
  let requests = 0;
  const cache = load("lib/categoriesCache.ts", {
    react: { cache: fn => fn }, "next/cache": { unstable_cache: fn => {
      const saved = new Map();
      return async key => {
        if (!saved.has(key)) saved.set(key, await fn(key));
        return saved.get(key);
      };
    } },
  }, { process: { env: {} }, fetch: async () => {
    requests++;
    if (requests === 1) return Response.json({}, { status: 503 });
    return Response.json(requests === 2 ? [{ name: "phones" }] : { phones: ["banner"] });
  } });
  assert.deepEqual(await cache.getPublicCategories(), []);
  assert.deepEqual(await cache.getPublicCategories(), [{ name: "phones" }]);
  await cache.getBulkBanners(["phones", "cases"]);
  assert.deepEqual(await cache.getBulkBanners(["cases", "phones"]), { phones: ["banner"] });
  assert.equal(requests, 3);
});

test("visitor analytics uses host location when available and preserves fallback outside Netlify", async () => {
  const calls = [];
  let hosted = true;
  const handler = load("api/track/route.ts", {
    "next/server": { NextResponse: Response },
    "@netlify/functions": { getContext() {
      if (!hosted) throw new Error("no context");
      return { geo: { country: { code: "EG" }, city: "Cairo" } };
    } },
  }, { process: { env: {} }, fetch: async (_, init) => {
    calls.push(init.headers);
    return Response.json({});
  } });
  const send = () => handler.POST({ headers: new Headers({ "cf-ipcountry": "SA" }), json: async () => ({}) });
  await send();
  hosted = false;
  await send();
  assert.equal(calls.length, 2);
  assert.equal(calls[0]["cf-ipcountry"], "EG");
  assert.equal(calls[0]["cf-ipcity"], "Cairo");
  assert.equal(calls[1]["cf-ipcountry"], "SA");
});
