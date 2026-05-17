#!/usr/bin/env node
/**
 * Local dev server: static UI + Carbone API proxy.
 *   pnpm dev
 *
 * Production (Cloudflare Pages): static assets + functions/ — see README.
 */

import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  handleRenderByIdRequest,
  handleRenderTemplateRequest,
  handleTemplatesRequest,
} from "./lib/carbone-proxy.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(__dirname, "public");
const PORT = parseInt(process.env.PORT ?? "3456", 10);

function readBody(req: http.IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function nodeRequest(req: http.IncomingMessage, body?: Buffer): Request {
  const host = `http://localhost:${PORT}`;
  const url = `${host}${req.url ?? "/"}`;
  const init: RequestInit = {
    method: req.method,
    headers: req.headers as HeadersInit,
  };
  if (body !== undefined && body.length > 0) {
    init.body = body;
  }
  return new Request(url, init);
}

async function sendResponse(res: http.ServerResponse, response: Response): Promise<void> {
  const headers: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    headers[key] = value;
  });
  const buf = Buffer.from(await response.arrayBuffer());
  res.writeHead(response.status, headers);
  res.end(buf);
}

async function handleApi(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  pathname: string,
): Promise<boolean> {
  if (req.method === "GET" && pathname === "/api/templates") {
    await sendResponse(res, await handleTemplatesRequest(nodeRequest(req)));
    return true;
  }

  if (req.method === "POST" && pathname === "/api/render/template") {
    const body = await readBody(req);
    await sendResponse(res, await handleRenderTemplateRequest(nodeRequest(req, body)));
    return true;
  }

  const renderMatch = pathname.match(/^\/api\/render\/([^/]+)$/);
  if (req.method === "POST" && renderMatch) {
    const body = await readBody(req);
    await sendResponse(
      res,
      await handleRenderByIdRequest(nodeRequest(req, body), renderMatch[1]),
    );
    return true;
  }

  return false;
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
};

async function serveStatic(res: http.ServerResponse, filePath: string): Promise<void> {
  const ext = path.extname(filePath);
  const data = await readFile(filePath);
  res.writeHead(200, { "Content-Type": MIME[ext] ?? "application/octet-stream" });
  res.end(data);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
    const pathname = url.pathname;

    if (pathname.startsWith("/api/")) {
      const handled = await handleApi(req, res, pathname);
      if (handled) return;
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Not found" }));
      return;
    }

    const file = pathname === "/" ? "index.html" : pathname.replace(/^\//, "");
    const safe = path.normalize(file).replace(/^(\.\.(\/|\\|$))+/, "");
    const filePath = path.join(PUBLIC, safe);
    if (!filePath.startsWith(PUBLIC)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    await serveStatic(res, filePath);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: msg }));
  }
});

server.listen(PORT, () => {
  console.log(`\n  Carbone dev UI → http://localhost:${PORT}\n`);
});
