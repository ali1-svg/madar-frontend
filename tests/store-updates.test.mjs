import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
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

test("mount and admin notifications open no streams or network requests", () => {
  const globals = {window:{EventSource:()=>assert.fail("stream")},fetch:()=>assert.fail("request")};
  const Updates = load("components/StoreUpdates.tsx",{},globals).default;
  const {notifyStore} = load("lib/storeUpdates.ts",{},globals);
  for(let i=0;i<100;i++) assert.equal(Updates({slugs:[]}),null);
  notifyStore("products",id);
  notifyStore("company","footer");
});

test("failed saves leave caches intact and successful company and product saves expire their tags", async () => {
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
    "products", "categories", "product-" + id]);
});

test("empty recommendations are final, an upstream failure is eligible for retry", async () => {
  let ok = true;
  const cache = load("lib/productsCache.ts", {
    react: { cache: fn => fn }, "next/cache": { unstable_noStore() {}, unstable_cache: fn => fn }, "./sortProducts":load("lib/sortProducts.ts"),
  }, { process: { env: {} }, fetch: async () => Response.json([], { status: ok ? 200 : 503 }) });
  assert.deepEqual(await cache.getSimilarProducts(id), []);
  ok = false;
  assert.equal(await cache.getSimilarProducts(id), undefined);
});

test("all ten footer upload, remove and item mutations invalidate only after success", async () => {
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
    "../../lib/useProductPage": {useProductPage: rows=>({rows})},
    "./components/CategoryHero": { default: "header" },
    "./components/ProductsGrid": { default: "section" },
  });
  function render(price) {
    index = 0;
    const tree = category.default({ slug: "phones", ids:[id], initialProducts: [{ _id: id, price }] });
    return tree.props.children[1].props.children.props.products[0].price;
  }
  assert.equal(render(120), 120);
  assert.equal(render(100), 100);
});

test("search issues bounded requests and cancels on unmount", async () => {
  let cleanup, request;
  const search = load("search/SearchClient.tsx", {
    "react/jsx-runtime": require("react/jsx-runtime"),
    "next/navigation": { useSearchParams: () => new URLSearchParams("q=phones") },
    "../components/products/ProductCard": { default: "article" },
    react: {
      useState: initial => [initial,()=>{}],
      useEffect: effect => { cleanup = effect(); },
    },
  }, {fetch:async(url,init)=>{request={url,init};return Response.json([]);}});
  const tree=search.default();
  tree.type(tree.props);
  assert.match(request.url,/q=phones&page=1&limit=24/);
  cleanup();
  assert.equal(request.init.signal.aborted,true);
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

function storeApi(fetch) {
  return load("lib/productsCache.ts",{
    react:{cache:f=>f},"next/cache":{unstable_noStore(){},unstable_cache:f=>f},"./sortProducts":load("lib/sortProducts.ts"),
  },{process:{env:{}},fetch});
}

test("home groups 503 rows using two index requests and one batch of 40 cards",async()=>{
  const rows=Array.from({length:503},(_,i)=>({_id:i.toString(16).padStart(24,"0"),category:"cat"+i%10,originalPrice:504-i,name:"phone"}));
  const calls=[];
  const api=storeApi(async(url,init)=>{
    const params=new URL(url).searchParams;
    calls.push(params);
    assert.equal(params.get("fresh"),"1");
    assert.equal(init.next.revalidate,604800);
    assert.deepEqual(init.next.tags,["products"]);
    if(params.get("view")==="index"){
      const offset=(Number(params.get("page"))-1)*500;
      return Response.json(rows.slice(offset,offset+500));
    }
    return Response.json(params.get("ids").split(",").map(id=>rows.find(p=>p._id===id)));
  });
  const groups=await api.getHomeGroups(Array.from({length:10},(_,i)=>"cat"+i));
  assert.equal(calls.length,3);
  assert.equal(calls[2].get("ids").split(",").length,40);
  assert.deepEqual(groups[0].map(p=>p.originalPrice),[14,24,34,44]);
});
test("catalog index rejects repeated pages, outages and mismatched batches",async()=>{
  await assert.rejects(storeApi(async()=>Response.json(Array(500).fill({_id:id}))).getCatalogIndex(),/Inconsistent/);
  await assert.rejects(storeApi(async()=>new Response(null,{status:503})).getCatalogIndex(),/unavailable/);
  await assert.rejects(storeApi(async()=>Response.json([{_id:other}])).getCards([{_id:id}]),/Inconsistent/);
});

test("store order prioritizes newer models and then price",()=>{
  const {sortByNewest}=load("lib/storeOrder.ts");
  const products=[{name:"Phone 16",originalPrice:1},{name:"Phone 17",originalPrice:70},{name:"Phone 17",originalPrice:50}];
  assert.deepEqual(sortByNewest(products).map(p=>p.originalPrice),[50,70,1]);
});
test("admin catalog writes expire product and category caches after success only",async()=>{
  const tags=[];
  let status=400;
  const api=load("api/admin/products/[id]/route.ts",{
    "next/cache":{revalidateTag:t=>tags.push(t),revalidatePath:()=>{}},
    "next/server":{NextResponse:Response},
    "../../_lib":{getBackend:()=>"https://example.invalid",forwardCookies:(_,init)=>init},
    "../../../../lib/productsCache":{PRODUCTS_TAG:"products"},
  },{fetch:async()=>Response.json({},{status})});
  const save=()=>api.PUT({json:async()=>({originalPrice:49})},{params:Promise.resolve({id})});
  await save();assert.deepEqual(tags,[]);
  status=200;await save();assert.deepEqual(tags,["products","categories","product-"+id]);
});
test("banner additions and removal expire the store banners only after success",async()=>{
  for(const [name,method] of [["add","POST"],["[index]","DELETE"]]){
    let status=400;
    const tags=[];
    const route=load("api/admin/banners/"+name+"/route.ts",{
      "next/cache":{revalidateTag:t=>tags.push(t)},"next/server":{NextResponse:Response},
      "../../_lib":{getBackend:()=>"https://example.invalid",forwardCookies:(_,init)=>init},
    },{fetch:async()=>Response.json({},{status})});
    const save=()=>route[method]({},{params:Promise.resolve({index:"0"})});
    await save();assert.deepEqual(tags,[]);
    status=200;await save();assert.deepEqual(tags,["banners"]);
  }
});
test("page one uses server cards and cancels superseded page loads",()=>{
  const calls=[];
  let cleanup;
  const hook=load("lib/useProductPage.ts",{
    react:{useState:v=>[v,()=>{}],useEffect:fn=>{cleanup=fn();}},
  },{fetch:async(url,opts)=>{calls.push(opts.signal);return Response.json([]);}});
  const rows=Array.from({length:13},(_,i)=>({_id:String(i)}));
  const first=rows.slice(0,12),ids=rows.map(p=>p._id);
  assert.equal(hook.useProductPage(first,ids,1).rows.length,12);
  assert.equal(calls.length,0);
  hook.useProductPage(first,ids,2);cleanup();
  assert.equal(calls[0].aborted,true);
});

test("catalog metadata retries outages and reuses the same successful banner set across different sort orders", async () => {
  let requests = 0;
  const cache = load("lib/categoriesCache.ts", {
    react: { cache: fn => fn }, "next/cache": { unstable_noStore() {}, unstable_cache: fn => {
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

test("product requests keep a failed company read out of the page cache and retry",async()=>{
  let reads=0, bypass=0;
  const client=load("lib/companyCache.ts",{
    react:{cache:f=>f},"next/cache":{
      unstable_cache:(fn,keys,opts)=>{assert.equal(opts.revalidate,2592000);assert.deepEqual(opts.tags,["company"]);return fn;},
      unstable_noStore:()=>bypass++,
    },
  },{process:{env:{}},fetch:async()=>++reads===1?new Response(null,{status:503}):Response.json({nameAr:"updated"})});
  assert.deepEqual(await client.getCompanyData(),{});
  assert.equal(bypass,1);
  assert.deepEqual(await client.getCompanyData(),{nameAr:"updated"});
});
test("product requests bypass per-instance snapshots while keeping tagged pages cached",async()=>{
  const calls=[];
  const route=load("api/products/route.ts",{"next/server":{NextResponse:Response}},{
    process:{env:{}},fetch:async (url,init)=>{calls.push([new URL(url),init]);return Response.json([]);}
  });
  const get=query=>route.GET({nextUrl:new URL("https://example.invalid/?"+query)});
  await get("view=cards&ids="+id);
  assert.equal(calls[0][1].next.revalidate,604800);
  assert.equal(calls[0][0].searchParams.get("fresh"),"1");
  await get("q=phone&page=1&limit=24");
  assert.equal(calls[1][1].cache,"no-store");
  assert.equal((await get("view=cards&ids=bad")).status,400);
  assert.equal(calls.length,2);
});
