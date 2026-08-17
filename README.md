# ondemand-query-wrapper

Tiny HTTP proxy for the xAI Voice Agent **API Request** tool.

That form can only send String / Number / Boolean. OnDemand `ask` needs:

```json
"agentIds": ["plugin-1722285968", "plugin-1716334779", "plugin-1718116202"]
```

This service accepts the flat body, injects that array, and POSTs to
`https://api.on-demand.io/chat/v1/sessions/{sessionId}/query`.

Deploy it as an **OnDemand Serverless Application** (not Cloudflare).

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | liveness |
| `POST` | `/sessions/{sessionId}/query` | voice-agent URL with `{session_id}` |
| `POST` | `/query` | same, with `sessionId` in the JSON body |

Incoming JSON (flat, what the voice tool sends):

```json
{
  "query": "send a test email to omer@schoolhack.ai",
  "endpointId": "predefined-gemini-3.7-flash",
  "responseMode": "sync"
}
```

Header: `apikey: <OnDemand key>` (or set `ONDEMAND_API_KEY` on the endpoint).

What this service actually sends upstream:

```json
{
  "query": "send a test email to omer@schoolhack.ai",
  "endpointId": "predefined-gemini-3.7-flash",
  "responseMode": "sync",
  "agentIds": ["plugin-1722285968", "plugin-1716334779", "plugin-1718116202"]
}
```

Create-session stays on OnDemand directly (`POST https://api.on-demand.io/chat/v1/sessions`). Only the query tool points here.

## Deploy on OnDemand serverless

### 1. Put this repo in GitHub

Upload these files to `https://github.com/mohdomer/ondemand-mcp-config` (browser is fine). Connect that repo under **Serverless Applications → Repository**.

### 2. Create configuration

`dev.on-demand.io/serverless-applications/configurations/create-configuration`

| Field | Value |
|---|---|
| Application name | `ondemand-query-wrapper` |
| Repository | `ondemand-mcp-config` |
| Branch name | `main` |
| Docker script path | `Dockerfile` |
| Application Build Mode | Manual only |

The container listens on `PORT` (defaults to `3000`).

### 3. Create endpoint

`dev.on-demand.io/serverless-applications/endpoints/create-endpoint`

| Field | Value |
|---|---|
| Configuration | `ondemand-query-wrapper` |
| Environment | Production |
| Endpoint name | `ondemand-query-wrapper` |
| Endpoint visibility | Public |
| Target port | `3000` |
| Instance type | Lite |
| Min / max instances | `1` / `1` |

Optional env vars:

| Key | Value |
|---|---|
| `ONDEMAND_API_KEY` | your OnDemand key (only if you do not send `apikey` on each request) |
| `AGENT_IDS` | comma-separated plugin ids (defaults to the three test agents) |

### 4. Point the voice agent query tool here

After deploy you get a public host. Use that instead of `api.on-demand.io`.

| Field | Value |
|---|---|
| Tool name | `ask_ondemand` |
| Method | **POST** |
| URL | `https://<your-endpoint-host>/sessions/{session_id}/query` |

Body params (all String): `query` (required), `endpointId`, `responseMode`.

Fixed header: `apikey` = your OnDemand key. **Do not add `agentIds` in the form.**

## Local run

```bash
ONDEMAND_API_KEY=... node server.js
# POST http://localhost:3000/sessions/<id>/query
```
