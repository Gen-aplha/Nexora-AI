const COMPOSIO_API = "https://backend.composio.dev/api/v3";
const SUPABASE_AUTH_URL = "https://jtwzxboewbzyuhlrfwnf.supabase.co";
const SUPABASE_PUBLIC_KEY = "sb_publishable_EXZz3Lkvb9bB1I9huTQTeQ_rd6IMX2C";
const PLUGIN_MODEL = "@cf/zai-org/glm-4.7-flash";

function pluginJson(data, status, cors) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: Object.assign({}, cors || {}, {"Content-Type":"application/json","Cache-Control":"no-store"})
  });
}

async function getVerifiedUser(request) {
  const auth = request.headers.get("Authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "").trim();
  if (!token) throw new Error("Sign in to your NEXORA account to use Plugins.");
  const response = await fetch(SUPABASE_AUTH_URL + "/auth/v1/user", {
    headers: {"apikey":SUPABASE_PUBLIC_KEY,"Authorization":"Bearer " + token}
  });
  if (!response.ok) throw new Error("Your NEXORA sign-in session is invalid or expired. Sign in again.");
  const user = await response.json();
  if (!user || !user.id) throw new Error("Could not verify your NEXORA account.");
  return user;
}

async function composioRequest(env, path, method, body) {
  if (!env.COMPOSIO_API_KEY) throw new Error("The Composio API key is not configured on the server.");
  const options = {
    method: method || "GET",
    headers: {"x-api-key":env.COMPOSIO_API_KEY,"Accept":"application/json"}
  };
  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  const response = await fetch(COMPOSIO_API + path, options);
  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : {}; } catch (_) { data = {raw:raw.slice(0,1000)}; }
  if (!response.ok) {
    const detail = data && (data.message || data.error || data.detail);
    throw new Error("Composio request failed (" + response.status + "): " + String(detail || raw || "Unknown error").slice(0,500));
  }
  if (data && data.success === false) throw new Error(String(data.error || "Composio reported that the request failed."));
  return data;
}

async function getComposioSession(env, userId) {
  if (!env.DB) throw new Error("Plugin session storage is unavailable.");
  const existing = await env.DB.prepare(
    "SELECT composio_session_id FROM nexora_composio_sessions WHERE supabase_user_id=?"
  ).bind(userId).first();

  if (existing && existing.composio_session_id) {
    try {
      await composioRequest(env, "/tool_router/session/" + encodeURIComponent(existing.composio_session_id), "GET");
      return existing.composio_session_id;
    } catch (_) {
      await env.DB.prepare("DELETE FROM nexora_composio_sessions WHERE supabase_user_id=?").bind(userId).run();
    }
  }

  const created = await composioRequest(env, "/tool_router/session", "POST", {
    user_id:userId,
    manage_connections:{enable:true,enable_wait_for_connections:true,enable_connection_removal:true},
    multi_account:{enable:true,max_accounts_per_toolkit:3,require_explicit_selection:true},
    workbench:{enable:false}
  });
  const sessionId = created && created.session_id;
  if (!sessionId) throw new Error("Composio did not return a session ID.");
  const now = Math.floor(Date.now()/1000);
  await env.DB.prepare(
    "INSERT INTO nexora_composio_sessions (supabase_user_id,composio_session_id,created_at,updated_at) VALUES (?,?,?,?) ON CONFLICT(supabase_user_id) DO UPDATE SET composio_session_id=excluded.composio_session_id,updated_at=excluded.updated_at"
  ).bind(userId,sessionId,now,now).run();
  return sessionId;
}

function parseAIText(result) {
  if (typeof result === "string") return result;
  if (typeof result?.response === "string") return result.response;
  if (typeof result?.generated_text === "string") return result.generated_text;
  if (typeof result?.output_text === "string") return result.output_text;
  if (typeof result?.result === "string") return result.result;
  if (typeof result?.choices?.[0]?.message?.content === "string") return result.choices[0].message.content;
  if (typeof result?.output?.[0]?.content?.[0]?.text === "string") return result.output[0].content[0].text;
  return "";
}

function parseJsonObject(text) {
  const cleaned = String(text || "").replace(/^\s*\x60\x60\x60(?:json)?/i,"").replace(/\x60\x60\x60\s*$/,"").trim();
  try { return JSON.parse(cleaned); } catch (_) {}
  const first = cleaned.indexOf("{");
  const last = cleaned.lastIndexOf("}");
  if (first >= 0 && last > first) {
    try { return JSON.parse(cleaned.slice(first,last+1)); } catch (_) {}
  }
  throw new Error("The AI could not prepare a valid tool request. Please rephrase the task.");
}

function validateSchema(value, schema, path, errors) {
  if (!schema || typeof schema !== "object") return;
  const type = schema.type;
  const label = path || "arguments";
  if (type === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      errors.push(label + " must be an object");
      return;
    }
    for (const key of (schema.required || [])) {
      if (!Object.prototype.hasOwnProperty.call(value,key)) errors.push((path ? path + "." : "") + key + " is required");
    }
    const properties = schema.properties || {};
    for (const key of Object.keys(value)) {
      if (properties[key]) validateSchema(value[key],properties[key],(path ? path + "." : "") + key,errors);
      else if (schema.additionalProperties === false) errors.push((path ? path + "." : "") + key + " is not an allowed field");
    }
  } else if (type === "string" && typeof value !== "string") errors.push(label + " must be text");
  else if (type === "integer" && (!Number.isInteger(value))) errors.push(label + " must be an integer");
  else if (type === "number" && (typeof value !== "number" || !Number.isFinite(value))) errors.push(label + " must be a number");
  else if (type === "boolean" && typeof value !== "boolean") errors.push(label + " must be true or false");
  else if (type === "array" && !Array.isArray(value)) errors.push(label + " must be a list");
  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) errors.push(label + " must be one of the allowed values");
}

function isReadOnlyTool(slug) {
  return /_(LIST|GET|SEARCH|FIND|FETCH|READ|DOWNLOAD|QUERY|LOOKUP|RETRIEVE|VIEW|CHECK|DETAILS|INFO|COUNT|STATUS|ENUM|HISTORY|PREVIEW)(_|$)/i.test(String(slug || ""));
}

async function executeComposioTool(env, sessionId, slug, args) {
  const result = await composioRequest(env, "/tool_router/session/" + encodeURIComponent(sessionId) + "/execute", "POST", {
    tool_slug:slug,
    arguments:args
  });
  if (result && result.error) throw new Error(String(result.error));
  if (result && result.data && result.data.status === "error") throw new Error(String(result.data.message || "The connected app reported a failure."));
  return result;
}

async function listUserAccounts(env, userId) {
  const query = "?user_ids=" + encodeURIComponent(userId) + "&limit=100&order_by=created_at&order_direction=desc";
  const result = await composioRequest(env, "/connected_accounts" + query, "GET");
  const items = Array.isArray(result.items) ? result.items : [];
  return items.filter(item => item && item.user_id === userId).map(item => ({
    id:item.id,
    toolkit:(typeof item.toolkit === "string" ? item.toolkit : item.toolkit?.slug) || item.toolkit_slug || "",
    alias:item.alias || "",
    status:item.status || "UNKNOWN",
    created_at:item.created_at || ""
  }));
}


function collectYouTubeVideoIds(value, out) {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) { for (const item of value) collectYouTubeVideoIds(item,out); return; }
  const id = (value.contentDetails && typeof value.contentDetails.videoId === "string" ? value.contentDetails.videoId :
    (value.snippet && value.snippet.resourceId && typeof value.snippet.resourceId.videoId === "string" ? value.snippet.resourceId.videoId :
    (value.id && typeof value.id.videoId === "string" ? value.id.videoId :
    (typeof value.videoId === "string" ? value.videoId :
    (typeof value.id === "string" && /^[A-Za-z0-9_-]{11}$/.test(value.id) ? value.id : "")))));
  if (/^[A-Za-z0-9_-]{11}$/.test(id) && value.snippet && value.snippet.publishedAt) out.add(id);
  for (const key of Object.keys(value)) collectYouTubeVideoIds(value[key],out);
}
function collectYouTubeVideoDetails(value, out) {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) { for (const item of value) collectYouTubeVideoDetails(item,out); return; }
  if (typeof value.id === "string" && /^[A-Za-z0-9_-]{11}$/.test(value.id) && value.statistics && value.contentDetails) out.push(value);
  for (const key of Object.keys(value)) collectYouTubeVideoDetails(value[key],out);
}
function youtubeDurationSeconds(value) {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(String(value || ""));
  return m ? Number(m[1]||0)*3600 + Number(m[2]||0)*60 + Number(m[3]||0) : Infinity;
}
async function handleYouTubeShortViews(env, sessionId, userId) {
  const searched = await composioRequest(env,"/tool_router/session/" + encodeURIComponent(sessionId) + "/search","POST",{
    queries:[{use_case:"list videos uploaded to the authenticated user's YouTube channel and retrieve video statistics"}]
  });
  const result = Array.isArray(searched.results) ? searched.results[0] : null;
  const slugs = [...(result?.primary_tool_slugs || []),...(result?.related_tool_slugs || [])];
  const listSlug = slugs.find(x => /YOUTUBE_LIST_CHANNEL_VIDEOS/i.test(x));
  const detailsSlug = slugs.find(x => /YOUTUBE_GET_VIDEO_DETAILS_BATCH/i.test(x));
  const accounts = await listUserAccounts(env,userId);
  const hasYouTubeAccount = accounts.some(account => String(account.toolkit).toLowerCase() === "youtube" && String(account.status).toUpperCase() === "ACTIVE");
  if (!hasYouTubeAccount) {
    return {status:"connect_required",toolkit:"youtube",message:"Connect your YouTube account in NEXORA Apps, then ask again for your latest Short's views."};
  }
  if (!listSlug || !detailsSlug) return {status:"not_found",message:"NEXORA could not find the required YouTube video-list and statistics actions."};
  const listResult = await executeComposioTool(env,sessionId,listSlug,{mine:true,part:"snippet",maxResults:50});
  const ids = new Set();
  collectYouTubeVideoIds(listResult,ids);
  const videoIds = Array.from(ids).slice(0,50);
  if (!videoIds.length) return {status:"completed",message:"No uploaded videos were returned for your connected YouTube channel.",summary:"No uploads found."};
  const detailResult = await executeComposioTool(env,sessionId,detailsSlug,{id:videoIds,parts:["snippet","statistics","contentDetails"]});
  const details = [];
  collectYouTubeVideoDetails(detailResult,details);
  const candidates = details.filter(v => youtubeDurationSeconds(v.contentDetails.duration) <= 180 && v.snippet && v.snippet.publishedAt);
  candidates.sort((a,b)=>Date.parse(b.snippet.publishedAt)-Date.parse(a.snippet.publishedAt));
  if (!candidates.length) return {status:"completed",message:"I found your recent uploads, but couldn't reliably identify a YouTube Short among them. YouTube's video-list API doesn't label uploads as Shorts.",summary:"No identifiable Short found."};
  const video = candidates[0];
  const views = Number(video.statistics.viewCount || 0);
  const title = String(video.snippet.title || "Your latest Short");
  const published = String(video.snippet.publishedAt || "");
  const url = "https://www.youtube.com/shorts/" + video.id;
  return {
    status:"completed",
    summary:"Latest short-form candidate (up to 3 minutes): " + views.toLocaleString("en-IN") + " views.",
    message:"Your latest short-form candidate (up to 3 minutes), **" + title + "**, has **" + views.toLocaleString("en-IN") + " views**.",
    result:{title,view_count:views,published_at:published,video_id:video.id,url,classification:"Short-form candidate (duration up to 3 minutes)"}
  };
}

async function handlePluginAction(request, body, env, cors) {
  try {
    const user = await getVerifiedUser(request);
    const sessionId = await getComposioSession(env,user.id);
    const action = String(body.action || "");

    if (action === "plugin_catalog") {
      // Load the complete Composio app/toolkit catalogue, not just the first 30.
      // Composio supports up to 1,000 toolkits per page and returns next_cursor.
      const allToolkits = [];
      const seenCursors = new Set();
      let cursor = "";
      let pageCount = 0;
      do {
        const params = new URLSearchParams({limit:"1000",sort_by:"usage"});
        if (cursor) params.set("cursor",cursor);
        const catalog = await composioRequest(env,"/toolkits?" + params.toString(),"GET");
        if (Array.isArray(catalog.items)) allToolkits.push(...catalog.items);
        const nextCursor = String(catalog.next_cursor || "");
        pageCount += 1;
        if (!nextCursor || seenCursors.has(nextCursor) || pageCount >= 10) break;
        seenCursors.add(nextCursor);
        cursor = nextCursor;
      } while (true);

      const accounts = await listUserAccounts(env,user.id);
      const unique = new Map();
      for (const item of allToolkits) {
        const slug = String(item.slug || "");
        if (!slug || unique.has(slug)) continue;
        unique.set(slug,{
          slug:slug,
          name:String(item.name || slug),
          description:String(item.meta?.description || item.description || ""),
          logo:String(item.meta?.logo || item.logo || ""),
          connected:accounts.some(account => account.toolkit === slug && account.status === "ACTIVE")
        });
      }
      const items = Array.from(unique.values());
      return pluginJson({ok:true,items,total:items.length,pages_fetched:pageCount},200,cors);
    }

    if (action === "plugin_status") {
      const accounts = await listUserAccounts(env,user.id);
      return pluginJson({ok:true,accounts},200,cors);
    }

    if (action === "plugin_connect") {
      const toolkit = String(body.toolkit || "").toLowerCase().trim();
      if (!/^[a-z0-9_]{2,64}$/.test(toolkit)) return pluginJson({error:"Invalid app identifier."},400,cors);
      const linked = await composioRequest(env,"/tool_router/session/" + encodeURIComponent(sessionId) + "/link","POST",{
        toolkit:toolkit,
        callback_url:"https://gen-aplha.github.io/Nexora-AI/plugins.html?connected=1"
      });
      if (!linked.redirect_url) throw new Error("Composio did not return a secure connection link.");
      return pluginJson({ok:true,redirect_url:linked.redirect_url,toolkit:toolkit},200,cors);
    }

    if (action === "plugin_disconnect") {
      const accountId = String(body.connected_account_id || "").trim();
      if (!/^[A-Za-z0-9_-]{8,100}$/.test(accountId)) return pluginJson({error:"Invalid connected account."},400,cors);
      const accounts = await listUserAccounts(env,user.id);
      if (!accounts.some(item => item.id === accountId)) return pluginJson({error:"That app connection does not belong to your NEXORA account."},403,cors);
      await composioRequest(env,"/connected_accounts/" + encodeURIComponent(accountId),"DELETE");
      return pluginJson({ok:true,disconnected:true},200,cors);
    }

    if (action === "plugin_run") {
      const task = String(body.task || "").trim();
      if (!task || task.length > 2000) return pluginJson({error:"Enter a task of up to 2,000 characters."},400,cors);
      if (/(youtube|shorts?).*(views?|latest|last)|(views?).*(youtube|shorts?)|how many.*views/i.test(task)) {
        const shortResult = await handleYouTubeShortViews(env,sessionId,user.id);
        return pluginJson(shortResult,200,cors);
      }
      const searched = await composioRequest(env,"/tool_router/session/" + encodeURIComponent(sessionId) + "/search","POST",{
        queries:[{use_case:task}]
      });
      const searchResult = Array.isArray(searched.results) ? searched.results[0] : null;
      const slugs = searchResult && Array.isArray(searchResult.primary_tool_slugs) ? searchResult.primary_tool_slugs : [];
      if (!searchResult || !slugs.length) return pluginJson({status:"not_found",message:"I couldn't find a suitable connected-app action for that task. Try naming the app and the exact outcome you want."},200,cors);
      const slug = String(slugs[0]);
      const statuses = Array.isArray(searched.toolkit_connection_statuses) ? searched.toolkit_connection_statuses : [];
      const toolkitStatus = statuses.find(item => slug.toUpperCase().startsWith(String(item.toolkit || "").toUpperCase() + "_"));
      const accounts = await listUserAccounts(env,user.id);
      const matchingAccount = accounts.find(account => account.toolkit && slug.toUpperCase().startsWith(String(account.toolkit).toUpperCase() + "_"));
      const toolkit = String(toolkitStatus?.toolkit || matchingAccount?.toolkit || slug.split("_")[0]).toLowerCase();
      const hasActiveAccount = accounts.some(account => String(account.toolkit).toLowerCase() === toolkit && String(account.status).toUpperCase() === "ACTIVE");
      if (!hasActiveAccount) {
        return pluginJson({status:"connect_required",toolkit:toolkit,message:"No active " + (toolkitStatus?.description || toolkit) + " account was found in NEXORA. Open Apps to check its connection."},200,cors);
      }
      const schemaEntry = searched.tool_schemas && searched.tool_schemas[slug];
      const inputSchema = schemaEntry && schemaEntry.input_schema;
      if (!inputSchema) return pluginJson({status:"schema_unavailable",message:"Composio did not provide the action's input schema. Please try again."},200,cors);

      const prompt = [
        "You prepare arguments for exactly one connected-app tool. Return one JSON object only.",
        "Never invent missing details. Do not guess dates, years, time zones, recipients, account names, or message contents.",
        "If any required information is missing or ambiguous, return {\"ready\":false,\"clarification\":\"one concise question\"}.",
        "If all required inputs are explicit, return {\"ready\":true,\"arguments\":{...},\"summary\":\"short plain-language description\"}.",
        "Use only fields present in the supplied input schema. Do not add explanatory text or markdown.",
        "Current UTC date: " + new Date().toISOString().slice(0,10),
        "User task: " + task,
        "Tool slug: " + slug,
        "Input schema: " + JSON.stringify(inputSchema)
      ].join("\n");
      const ai = await env.AI.run(PLUGIN_MODEL,{
        messages:[
          {role:"system",content:"You are a strict JSON argument extractor for connected-app tools. Missing information must produce a clarification question, never a guess."},
          {role:"user",content:prompt}
        ],
        max_tokens:900,
        temperature:0
      });
      const prepared = parseJsonObject(parseAIText(ai));
      if (!prepared || prepared.ready !== true || !prepared.arguments || typeof prepared.arguments !== "object") {
        return pluginJson({status:"clarification_required",message:String(prepared?.clarification || "Please provide the missing details before I continue.")},200,cors);
      }
      const validationErrors = [];
      validateSchema(prepared.arguments,inputSchema,"",validationErrors);
      if (validationErrors.length) {
        return pluginJson({status:"clarification_required",message:"I still need: " + validationErrors.slice(0,5).join("; ") + ". Please add those details and try again."},200,cors);
      }

      if (isReadOnlyTool(slug)) {
        const result = await executeComposioTool(env,sessionId,slug,prepared.arguments);
        return pluginJson({status:"completed",tool_slug:slug,summary:String(prepared.summary || "Task completed"),result:result},200,cors);
      }

      const actionId = crypto.randomUUID();
      const now = Math.floor(Date.now()/1000);
      await env.DB.prepare(
        "INSERT INTO nexora_plugin_pending_actions (action_id,supabase_user_id,session_id,tool_slug,arguments_json,status,created_at,expires_at) VALUES (?,?,?,?,?,'pending',?,?)"
      ).bind(actionId,user.id,sessionId,slug,JSON.stringify(prepared.arguments),now,now+600).run();
      return pluginJson({
        status:"confirmation_required",
        action_id:actionId,
        tool_slug:slug,
        summary:String(prepared.summary || "This action will make a change in your connected app."),
        arguments_preview:prepared.arguments,
        message:"Please review and confirm before I make this change."
      },200,cors);
    }

    if (action === "plugin_confirm") {
      const actionId = String(body.action_id || "").trim();
      const pending = await env.DB.prepare(
        "SELECT action_id,session_id,tool_slug,arguments_json,status,expires_at FROM nexora_plugin_pending_actions WHERE action_id=? AND supabase_user_id=?"
      ).bind(actionId,user.id).first();
      if (!pending) return pluginJson({error:"This confirmation request was not found. Prepare the task again."},404,cors);
      if (pending.status !== "pending") return pluginJson({error:"This action has already been processed or is no longer waiting for confirmation."},409,cors);
      if (pending.expires_at < Math.floor(Date.now()/1000)) {
        await env.DB.prepare("UPDATE nexora_plugin_pending_actions SET status='expired' WHERE action_id=?").bind(actionId).run();
        return pluginJson({error:"This confirmation expired. Prepare the task again."},410,cors);
      }
      const claimed = await env.DB.prepare(
        "UPDATE nexora_plugin_pending_actions SET status='executing' WHERE action_id=? AND supabase_user_id=? AND status='pending'"
      ).bind(actionId,user.id).run();
      if (!claimed || !claimed.meta || claimed.meta.changes !== 1) return pluginJson({error:"This action is already being processed. Please refresh the result."},409,cors);
      try {
        const args = JSON.parse(pending.arguments_json);
        const result = await executeComposioTool(env,pending.session_id,pending.tool_slug,args);
        const safeResult = JSON.stringify(result).slice(0,30000);
        await env.DB.prepare("UPDATE nexora_plugin_pending_actions SET status='completed',result_json=? WHERE action_id=?").bind(safeResult,actionId).run();
        return pluginJson({status:"completed",tool_slug:pending.tool_slug,result:result},200,cors);
      } catch (error) {
        await env.DB.prepare("UPDATE nexora_plugin_pending_actions SET status='failed',result_json=? WHERE action_id=?").bind(JSON.stringify({error:String(error.message || error).slice(0,1000)}),actionId).run();
        throw error;
      }
    }

    return pluginJson({error:"Unsupported Plugins action."},400,cors);
  } catch (error) {
    const message = String(error && error.message || "The Plugins service could not complete the request.");
    const status = /sign in|session is invalid|verify your nexora account/i.test(message) ? 401 : 500;
    return pluginJson({error:message},status,cors);
  }
}

export { handlePluginAction };
