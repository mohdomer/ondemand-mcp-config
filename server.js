"use strict";

const http = require("http");

const PORT = Number(process.env.PORT || 3000);
const UPSTREAM = (process.env.ONDEMAND_CHAT_BASE || "https://api.on-demand.io/chat/v1").replace(/\/$/, "");
const DEFAULT_ENDPOINT_ID = process.env.DEFAULT_ENDPOINT_ID || "predefined-gemini-3.7-flash";
const DEFAULT_RESPONSE_MODE = process.env.DEFAULT_RESPONSE_MODE || "sync";
const AGENT_IDS = (process.env.AGENT_IDS ||
  "plugin-1722285968,plugin-1716334779,plugin-1718116202")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

function send(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "content-type, apikey",
    "access-control-allow-methods": "GET,POST,OPTIONS",
  });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error("body must be JSON"));
      }
    });
    req.on("error", reject);
  });
}

function apikeyFrom(req) {
  return (
    req.headers.apikey ||
    req.headers["x-api-key"] ||
    process.env.ONDEMAND_API_KEY ||
    ""
  );
}

async function forwardQuery({ sessionId, query, endpointId, responseMode, apiKey }) {
  const url = `${UPSTREAM}/sessions/${encodeURIComponent(sessionId)}/query`;
  const body = {
    endpointId: endpointId || DEFAULT_ENDPOINT_ID,
    query,
    responseMode: responseMode || DEFAULT_RESPONSE_MODE,
    agentIds: AGENT_IDS,
  };
  const upstream = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      apikey: apiKey,
    },
    body: JSON.stringify(body),
  });
  const text = await upstream.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { message: text };
  }
  return { status: upstream.status, json };
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "content-type, apikey",
      "access-control-allow-methods": "GET,POST,OPTIONS",
    });
    res.end();
    return;
  }

  const url = new URL(req.url, "http://localhost");

  if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/health")) {
    send(res, 200, {
      ok: true,
      service: "ondemand-query-wrapper",
      agentIds: AGENT_IDS,
    });
    return;
  }

  const sessionFromPath = url.pathname.match(/^\/sessions\/([^/]+)\/query$/);

  if (req.method === "POST" && (sessionFromPath || url.pathname === "/query")) {
    try {
      const body = await readBody(req);
      const sessionId = (sessionFromPath && sessionFromPath[1]) || body.sessionId || body.session_id;
      const query = body.query;
      if (!sessionId) {
        send(res, 400, { message: "sessionId is required (path or body)" });
        return;
      }
      if (!query) {
        send(res, 400, { message: "query is required" });
        return;
      }
      const apiKey = apikeyFrom(req);
      if (!apiKey) {
        send(res, 401, { message: "apikey header or ONDEMAND_API_KEY env is required" });
        return;
      }
      const result = await forwardQuery({
        sessionId,
        query,
        endpointId: body.endpointId,
        responseMode: body.responseMode,
        apiKey,
      });
      send(res, result.status, result.json);
    } catch (err) {
      send(res, 400, { message: err.message || "bad request" });
    }
    return;
  }

  send(res, 404, { message: "not found" });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`ondemand-query-wrapper listening on ${PORT}`);
});
