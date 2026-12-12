import fs from "node:fs/promises";

const BASE = "https://nexora-composio-connect.mayankhindubro.workers.dev";
const OUT = process.cwd();
const SUPABASE_URL = "https://jtwzxboewbzyuhlrfwnf.supabase.co";
const SUPABASE_KEY = "sb_publishable_EXZz3Lkvb9bB1I9huTQTeQ_rd6IMX2C";

const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const slug = v => String(v ?? "").toLowerCase().replace(/[^a-z0-9-]/g,"-").replace(/-+/g,"-").replace(/^-|-$/g,"");
const safeJson = v => esc(JSON.stringify(v ?? [], null, 2));
const logoHtml = (url,name) => /^https:\/\//i.test(url||"") ? '<img src="'+esc(url)+'" alt="" loading="lazy">' : esc((name||"?").slice(0,1).toUpperCase());

function styles(){return `
*{box-sizing:border-box}body{margin:0;background:#f7f7f9;color:#202124;font-family:Inter,system-ui,-apple-system,Arial,sans-serif}a{color:inherit;text-decoration:none}
header{height:64px;background:#fff;border-bottom:1px solid #e8e8ed;display:flex;align-items:center;gap:15px;padding:0 max(16px,calc((100vw - 980px)/2));position:sticky;top:0;z-index:5}.back{font-size:13px;color:#555;border:1px solid #e8e8ed;border-radius:22px;padding:8px 12px}.brand{font-weight:850;font-size:18px}.brand span{color:#7651d5}
main{max-width:980px;margin:30px auto;padding:0 18px 60px}.hero,.card,.toolrow{background:#fff;border:1px solid #e8e8ed;border-radius:16px}.hero{display:flex;align-items:center;gap:16px;padding:21px}.logo{width:58px;height:58px;flex:0 0 58px;border:1px solid #eee;border-radius:14px;display:grid;place-items:center;overflow:hidden;color:#7651d5;font-size:22px;font-weight:800}.logo img{width:100%;height:100%;object-fit:contain;padding:6px}
h1{font-size:26px;margin:0 0 6px;overflow-wrap:anywhere}.muted{color:#777982;font-size:13px;line-height:1.6;margin:0}.tag{display:inline-block;background:#f1edfa;color:#6044bd;border-radius:20px;padding:6px 10px;font-size:11px;margin-top:9px}
.grid{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(260px,.85fr);gap:14px;margin-top:14px}.card{padding:20px;margin-top:14px}.grid .card{margin-top:0}.card h2{font-size:16px;margin:0 0 12px}.card p{font-size:13px;color:#666;line-height:1.6}
.connect-status{font-size:12px;color:#666;margin:8px 0 12px}.status-pill{display:inline-block;padding:6px 9px;border-radius:20px;background:#f0f0f1;color:#666;font-size:11px}.status-pill.ok{background:#e9f7ee;color:#217445}.status-pill.warn{background:#fff5df;color:#86601c}
button,.btn{border:0;border-radius:10px;background:#7651d5;color:white;padding:11px 15px;font:700 12px inherit;cursor:pointer;display:inline-block}.btn.secondary{background:#f0eef5;color:#51466b}.btn:disabled{opacity:.55;cursor:wait}.toolrow{padding:14px 16px;display:flex;align-items:center;gap:12px;margin:9px 0}.toolrow .info{min-width:0;flex:1}.toolrow strong{font-size:13px;display:block;overflow-wrap:anywhere}.toolrow small{font-size:11px;color:#777;display:block;margin-top:4px;line-height:1.4}.toolrow a{font-size:11px;font-weight:700;border:1px solid #e5e5e8;border-radius:18px;padding:7px 11px;white-space:nowrap}
.search{width:100%;height:43px;border:1px solid #ddd;border-radius:10px;padding:0 13px;font:inherit;font-size:13px;margin:14px 0;outline:none}.empty,.notice{padding:13px;border-radius:11px;background:#fff8e8;border:1px solid #f0e2bd;color:#735d2c;font-size:12px;line-height:1.6}
pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f7f7f9;border:1px solid #eee;border-radius:10px;padding:12px;font-size:11px;line-height:1.5;color:#50515a;max-height:300px;overflow:auto}.meta{font-size:12px;color:#666;line-height:1.7}.meta b{color:#333}footer{font-size:11px;color:#888;line-height:1.6;margin:18px 2px}
@media(max-width:680px){.grid{grid-template-columns:1fr}main{margin:20px auto}.hero{padding:16px}h1{font-size:22px}.logo{width:52px;height:52px;flex-basis:52px}.toolrow{align-items:flex-start}.toolrow a{margin-top:2px}}
`;}

function header(){return '<header><a class="back" href="plugins.html">← All apps</a><a class="brand" href="chat.html">NEXORA <span>AI</span></a></header>';}
function toolkitPage(app, tools){
 const name=esc(app.name||app.slug), appSlug=esc(app.slug), description=esc(app.description||"Explore available actions for this integration.");
 const rows=tools.map(t=>'<article class="toolrow"><div class="info"><strong>'+esc(t.name||t.slug)+'</strong><small>'+esc(t.description||"Composio action")+'</small></div><a href="'+slug(app.slug)+"-"+slug(t.slug)+'-tool.html">Open tool</a></article>').join("");
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${name} tools — NEXORA AI</title><style>${styles()}</style></head><body>${header()}<main><section class="hero"><div class="logo">${logoHtml(app.logo,app.name||app.slug)}</div><div><h1>${name}</h1><p class="muted">${description}</p><span class="tag">${tools.length.toLocaleString()} individual tools</span></div></section><section class="card"><h2>Available tools</h2><input class="search" id="filter" placeholder="Search tools in ${name}" aria-label="Search tools"><div id="tools">${rows||'<p class="muted">No tools were returned for this app.</p>'}</div></section><footer>Each tool has its own NEXORA AI page. Connecting is authorized at the app/account level, so the same approved account can be shared by tools from this app.</footer></main><script>const q=document.getElementById('filter'),root=document.getElementById('tools');q.addEventListener('input',()=>{const v=q.value.toLowerCase();for(const el of root.children)el.hidden=!el.textContent.toLowerCase().includes(v)});</script></body></html>`;
}

function toolPage(tool, app){
 const name=esc(tool.name||tool.slug), description=esc(tool.description||"Composio action for "+(app.name||app.slug)+".");
 const toolkit=esc(tool.toolkit_slug), toolSlug=esc(tool.slug), filename=slug(tool.toolkit_slug)+"-"+slug(tool.slug)+"-tool.html";
 const input=tool.input_parameters||tool.parameters||[], output=tool.output_parameters||[];
 const authNote=app.no_auth?"This integration indicates that authentication may not be required for its tools.":"Connection is handled securely by Composio using the provider's authorization page.";
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#fff"><title>${name} — ${esc(app.name||app.slug)} | NEXORA AI</title><style>${styles()}</style><script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script></head><body>${header()}<main><section class="hero"><div class="logo">${logoHtml(app.logo,app.name||app.slug)}</div><div><h1>${name}</h1><p class="muted">${description}</p><span class="tag">${esc(app.name||app.slug)} · Individual tool page</span></div></section><div class="grid"><section class="card"><h2>Connect ${esc(app.name||app.slug)}</h2><p class="muted">${authNote} You will be sent to the provider's secure authorization screen. NEXORA AI never asks you to type your provider password here.</p><div class="connect-status" id="status"><span class="status-pill">Checking connection…</span></div><button id="connect">Connect ${esc(app.name||app.slug)}</button><p id="message" class="muted" aria-live="polite"></p></section><section class="card"><h2>Tool details</h2><div class="meta"><b>Tool name:</b> ${name}<br><b>Tool ID:</b> ${toolSlug}<br><b>App ID:</b> ${toolkit}<br><b>Version:</b> ${esc(tool.version||"Default")}</div><a class="btn secondary" href="${slug(toolkit)}-integration.html">View all ${esc(app.name||app.slug)} tools</a></section></div><section class="card"><h2>Input parameters</h2><pre>${safeJson(input)}</pre></section><section class="card"><h2>Output parameters</h2><pre>${safeJson(output)}</pre></section><section class="card"><h2>Use in NEXORA AI</h2><p class="muted">This page provides the tool's identity, parameter details and account connection entry point. The actual action execution inside chat must be enabled separately before this tool can perform tasks.</p></section><footer>Tool pages are generated from Composio's catalogue. OAuth approval connects the app account; it does not automatically mean this action is executable in chat.</footer></main>
<script>
const API="https://nexora-composio-connect.mayankhindubro.workers.dev";
const SUPABASE_URL="${SUPABASE_URL}",SUPABASE_KEY="${SUPABASE_KEY}";
const TOOLKIT="${toolkit}",TOOL="${toolSlug}";
const client=window.supabase?.createClient(SUPABASE_URL,SUPABASE_KEY);
const statusEl=document.getElementById("status"),message=document.getElementById("message"),button=document.getElementById("connect");
async function session(){if(!client)return null;const r=await client.auth.getSession();return r.data?.session||null;}
async function refresh(){try{const s=await session();if(!s){statusEl.innerHTML='<span class="status-pill warn">Sign in required</span>';return;}const r=await fetch(API+"/api/status?toolkit="+encodeURIComponent(TOOLKIT),{headers:{Authorization:"Bearer "+s.access_token}});const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not check status");const ok=!!d.connection?.connected;statusEl.innerHTML=ok?'<span class="status-pill ok">Connected</span>':'<span class="status-pill warn">Not connected</span>';button.textContent=ok?"Reconnect "+TOOLKIT:"Connect "+TOOLKIT;if(new URLSearchParams(location.search).has("connected"))message.textContent=ok?"Connection completed successfully.":"Authorization returned; refresh status in a moment.";}catch(e){statusEl.innerHTML='<span class="status-pill warn">Status unavailable</span>';message.textContent=e.message;}}
button.addEventListener("click",async()=>{button.disabled=true;message.textContent="Preparing secure connection…";try{const s=await session();if(!s)throw new Error("Please sign in to NEXORA AI from the Chat page first, then return here.");const r=await fetch(API+"/api/connect",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+s.access_token},body:JSON.stringify({toolkit:TOOLKIT,tool:TOOL})});const d=await r.json();if(!r.ok||!d.redirect_url)throw new Error(d.error||"Could not start the connection.");location.href=d.redirect_url;}catch(e){message.textContent=e.message;button.disabled=false;}});
refresh();
</script></body></html>`;
}

const [appsResponse,firstToolsResponse]=await Promise.all([fetch(BASE+"/api/toolkits"),fetch(BASE+"/api/tools")]);
if(!appsResponse.ok)throw new Error("Toolkit catalogue failed: HTTP "+appsResponse.status);
if(!firstToolsResponse.ok)throw new Error("Tool catalogue failed: HTTP "+firstToolsResponse.status+" "+(await firstToolsResponse.text()));
const appsData=await appsResponse.json(), firstToolsData=await firstToolsResponse.json();
if(!Array.isArray(appsData.items)||!Array.isArray(firstToolsData.items))throw new Error("Composio returned an unexpected catalogue format.");
const allTools=[...firstToolsData.items];
let nextCursor=firstToolsData.next_cursor||null;
const seenCursors=new Set();
let cataloguePages=1;
while(nextCursor){
 if(seenCursors.has(nextCursor))throw new Error("Composio repeated a catalogue cursor; stopping to avoid duplicate pages.");
 if(cataloguePages>=200)throw new Error("Composio catalogue exceeded the 200-page safety limit.");
 seenCursors.add(nextCursor);
 cataloguePages++;
 const pageResponse=await fetch(BASE+"/api/tools?cursor="+encodeURIComponent(nextCursor));
 if(!pageResponse.ok)throw new Error("Tool catalogue page failed: HTTP "+pageResponse.status+" "+(await pageResponse.text()));
 const pageData=await pageResponse.json();
 if(!Array.isArray(pageData.items))throw new Error("Composio returned an invalid tool catalogue page.");
 allTools.push(...pageData.items);
 nextCursor=pageData.next_cursor||null;
}
const apps=new Map(appsData.items.map(a=>[String(a.slug).toLowerCase(),a]));
const grouped=new Map();
let generatedTools=0,generatedApps=0;
for(const t of allTools){
 const toolkit=String(t.toolkit_slug||t.toolkit?.slug||"").toLowerCase();
 const toolSlug=slug(t.slug||t.tool_slug||t.name);
 if(!toolkit||!toolSlug)continue;
 const app=apps.get(toolkit)||{slug:toolkit,name:t.toolkit_name||toolkit,description:"",logo:"",categories:[],no_auth:false};
 const unique=slug(toolkit)+"-"+toolSlug;
 const normalized={...t,slug:toolSlug,toolkit_slug:toolkit};
 await fs.writeFile(OUT+"/"+unique+"-tool.html",toolPage(normalized,app),"utf8");
 if(!grouped.has(toolkit))grouped.set(toolkit,[]);
 grouped.get(toolkit).push(normalized);
 generatedTools++;
}
for(const [toolkit,appTools] of grouped){
 const app=apps.get(toolkit)||{slug:toolkit,name:toolkit,description:"",logo:""};
 await fs.writeFile(OUT+"/"+slug(toolkit)+"-integration.html",toolkitPage(app,appTools),"utf8");
 generatedApps++;
}
console.log(JSON.stringify({catalogueToolCount:allTools.length,generatedToolPages:generatedTools,toolkitPages:generatedApps,toolkitsInCatalogue:appsData.items.length}));
