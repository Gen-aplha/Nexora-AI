import fs from "node:fs/promises";

const API = "https://nexora-composio-connect.mayankhindubro.workers.dev/api/toolkits";
const OUT = process.cwd();

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}
function safeSlug(value = "") {
  return String(value).toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}
function page(app) {
  const name = escapeHtml(app.name || app.slug);
  const slug = escapeHtml(app.slug);
  const description = escapeHtml(app.description || "Review this app's connection details.");
  const categories = (app.categories || []).map(escapeHtml).join(" · ") || "App";
  const logo = /^https:\/\//i.test(app.logo || "") ? '<img src="' + escapeHtml(app.logo) + '" alt="' + name + ' logo">' : escapeHtml((app.name || app.slug || "A").slice(0,1).toUpperCase());
  const auth = Array.isArray(app.auth_schemes) ? app.auth_schemes.join(", ") : (app.auth_schemes || app.auth_methods || "Not listed by Composio");
  const tools = app.tools_count ?? app.actions_count ?? "Not listed";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#fff"><title>${name} integration — NEXORA AI</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f7f7f9;color:#202124;font-family:Inter,system-ui,Arial,sans-serif}header{height:64px;background:#fff;border-bottom:1px solid #e8e8ed;display:flex;align-items:center;gap:16px;padding:0 max(16px,calc((100vw - 900px)/2))}.back{font-size:13px;color:#555;text-decoration:none;border:1px solid #e8e8ed;border-radius:22px;padding:8px 12px}.brand{font-weight:850;font-size:18px;color:#202124;text-decoration:none}.brand span{color:#7651d5}main{max-width:900px;margin:34px auto;padding:0 18px 60px}.hero,.card{background:#fff;border:1px solid #e8e8ed;border-radius:17px;padding:22px}.hero{display:flex;gap:17px;align-items:center}.logo{width:64px;height:64px;border:1px solid #eee;border-radius:15px;display:grid;place-items:center;overflow:hidden;font-size:24px;font-weight:800;color:#7651d5}.logo img{width:100%;height:100%;object-fit:contain;padding:7px}h1{font-size:27px;margin:0 0 6px}.desc{font-size:13px;color:#71737c;line-height:1.6;margin:0}.tag{display:inline-block;background:#f2effb;color:#6044bd;padding:6px 9px;border-radius:20px;font-size:11px;margin-top:10px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:14px}.card h2{font-size:16px;margin:0 0 12px}.card p{font-size:13px;line-height:1.65;color:#666}.info{border:1px solid #eee;border-radius:10px;padding:11px;margin:8px 0;font-size:12px;line-height:1.55;overflow-wrap:anywhere}.info b{display:block;margin-bottom:4px}.notice{padding:13px;border-radius:12px;background:#fff8e8;border:1px solid #f0e2bd;color:#705b2d;font-size:12px;line-height:1.6}a.btn{display:inline-block;padding:10px 14px;border-radius:10px;background:#7651d5;color:white;text-decoration:none;font-size:12px;font-weight:700;margin:12px 7px 0 0}.btn.secondary{background:#f1eff7;color:#4d426b}footer{font-size:11px;line-height:1.6;color:#898b92;margin:17px 2px}@media(max-width:650px){.grid{grid-template-columns:1fr}main{margin:22px auto}.hero{padding:17px}.logo{width:54px;height:54px;flex-basis:54px}h1{font-size:23px}}
</style></head><body>
<header><a class="back" href="plugins.html">← All apps</a><a class="brand" href="chat.html">NEXORA <span>AI</span></a></header>
<main><section class="hero"><div class="logo">${logo}</div><div><h1>${name}</h1><p class="desc">${description}</p><span class="tag">${categories}</span></div></section>
<div class="grid"><section class="card"><h2>Connect ${name}</h2><div class="notice">This app has its own page, but its account authorization flow is not yet enabled and verified in NEXORA AI. The Connect option will become available after its provider OAuth setup is implemented and tested.</div><p>Do not enter your password, one-time code, or private API key here. Only approve access on the provider's official authorization screen.</p><a class="btn secondary" href="plugins.html">Back to Apps</a><a class="btn secondary" href="chat.html">Back to chat</a></section>
<section class="card"><h2>Integration details</h2><div class="info"><b>Composio app ID</b>${slug}</div><div class="info"><b>Authentication methods</b>${escapeHtml(auth)}</div><div class="info"><b>Available actions</b>${escapeHtml(tools)}</div><div class="info"><b>App website</b>${escapeHtml(app.app_url || app.url || "Not listed in catalogue")}</div></section>
<section class="card"><h2>What happens next?</h2><p>When this app's connection flow is activated, you will be redirected to its official sign-in and permission screen. After approval, you can return to NEXORA AI and use the enabled actions.</p></section>
<section class="card"><h2>Security</h2><p>Review permissions before authorizing. Never share account credentials or verification codes. Disconnect access from your account settings when you no longer need the integration.</p></section></div>
<footer>App details are generated from Composio's live catalogue. Listing an app does not mean its account connection or actions are currently active.</footer></main></body></html>`;
}

const response = await fetch(API);
if (!response.ok) throw new Error(`Composio catalogue request failed: HTTP ${response.status}`);
const data = await response.json();
if (!Array.isArray(data.items)) throw new Error("Composio catalogue response did not contain an items array.");
let created = 0;
for (const app of data.items) {
  const slug = safeSlug(app.slug);
  if (!slug) continue;
  const filename = `${slug}-integration.html`;
  await fs.writeFile(`${OUT}/${filename}`, page(app), "utf8");
  created++;
}
console.log(`Generated ${created} individual integration pages.`);
