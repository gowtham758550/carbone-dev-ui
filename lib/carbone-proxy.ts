/**
 * Shared Carbone API proxy — used by local server.ts and Cloudflare Pages Functions.
 */

export const CARBONE_API = "https://api.carbone.io";

export function getApiKey(headers: Headers): string | null {
  const key = headers.get("x-carbone-api-key") ?? headers.get("X-Carbone-Api-Key");
  return key?.trim() || null;
}

export function carboneHeaders(key: string, opts?: { json?: boolean }): Record<string, string> {
  return {
    Authorization: `Bearer ${key}`,
    "carbone-version": "5",
    Accept: opts?.json !== false ? "application/json" : "*/*",
  };
}

export function unauthorized(): Response {
  return Response.json({ error: "Missing X-Carbone-Api-Key header" }, { status: 401 });
}

export async function proxyToCarbone(
  apiKey: string,
  url: string,
  init: RequestInit,
): Promise<Response> {
  const isRender = url.includes("/render/");
  const headers = {
    ...carboneHeaders(apiKey, { json: !isRender }),
    ...(init.headers as Record<string, string>),
  };
  const upstream = await fetch(url, { ...init, headers });

  const outHeaders = new Headers();
  const ct = upstream.headers.get("content-type") ?? "application/octet-stream";
  outHeaders.set("Content-Type", ct);
  const disp = upstream.headers.get("content-disposition");
  if (disp) outHeaders.set("Content-Disposition", disp);

  return new Response(upstream.body, { status: upstream.status, headers: outHeaders });
}

export async function handleTemplatesRequest(request: Request): Promise<Response> {
  const key = getApiKey(request.headers);
  if (!key) return unauthorized();

  const qs = new URL(request.url).searchParams.toString();
  const url = `${CARBONE_API}/templates${qs ? `?${qs}` : ""}`;
  return proxyToCarbone(key, url, { method: "GET" });
}

export async function handleRenderTemplateRequest(request: Request): Promise<Response> {
  const key = getApiKey(request.headers);
  if (!key) return unauthorized();

  const body = await request.arrayBuffer();
  return proxyToCarbone(key, `${CARBONE_API}/render/template?download=true`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}

export async function handleRenderByIdRequest(
  request: Request,
  templateId: string,
): Promise<Response> {
  const key = getApiKey(request.headers);
  if (!key) return unauthorized();

  const body = await request.arrayBuffer();
  const id = decodeURIComponent(templateId);
  return proxyToCarbone(key, `${CARBONE_API}/render/${encodeURIComponent(id)}?download=true`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}
