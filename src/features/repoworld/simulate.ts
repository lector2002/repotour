import { CODE, FIXED, LAYERS, PRESETS, STATIC_FILES, USERS } from "./express";
import type { CodeFind, LayerKind, Phase, PresetId, ReqState, ResState, Tick, Traveller } from "./types";

// Express's default "etag" setting is weak. The real tag is a SHA-1; this one only has the same shape.
export function weakEtag(body: string): string {
  let hash = 2166136261;
  for (let i = 0; i < body.length; i += 1) {
    hash ^= body.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return `W/"${body.length.toString(16)}-${hash.toString(36)}"`;
}

export function layerId(kind: LayerKind, index: number): string {
  return `layer-${index}-${kind}`;
}

type Ctx = {
  ticks: Tick[];
  req: ReqState;
  res: ResState;
  phase: Phase;
  traveller: Traveller;
};

type Emit = { at: string; say: string; code?: CodeFind | null; changed?: string[]; action?: boolean; skipped?: boolean };

function emit(ctx: Ctx, e: Emit): void {
  ctx.ticks.push({
    at: e.at,
    phase: ctx.phase,
    traveller: ctx.traveller,
    action: e.action ?? true,
    skipped: e.skipped ?? false,
    req: structuredClone(ctx.req),
    res: structuredClone(ctx.res),
    changed: e.changed ?? [],
    say: e.say,
    code: e.code === undefined ? null : e.code,
  });
}

type Outcome = { kind: "next" } | { kind: "error"; message: string } | { kind: "send"; status: number; body: string } | { kind: "ended" };

function match(path: string, kind: LayerKind): Record<string, string> | null {
  const re = kind === "getUser" ? /^\/user\/([^/]+)$/ : kind === "editUser" ? /^\/user\/([^/]+)\/edit$/ : null;
  const m = re ? re.exec(path) : null;
  return m ? { id: m[1]! } : null;
}

function runLayer(ctx: Ctx, kind: LayerKind, at: string): Outcome {
  const spec = LAYERS[kind];
  const errorMode = ctx.phase === "error";
  const isErrorHandler = kind === "errorHandler";
  if (errorMode && !isErrorHandler) {
    emit(ctx, { at, say: `${spec.label} is skipped: there is an error, and only error handlers run now.`, action: false, skipped: true });
    return { kind: "next" };
  }
  if (!errorMode && isErrorHandler) {
    emit(ctx, { at, say: `${spec.label} is skipped: it has four arguments, so it only runs when there is an error.`, action: false, skipped: true });
    return { kind: "next" };
  }

  switch (kind) {
    case "fauxAuth":
      ctx.req.authenticatedUser = USERS[0]!;
      emit(ctx, { at, say: `${spec.label} sets req.authenticatedUser to ${USERS[0]} and calls next().`, code: spec.code, changed: ["req.authenticatedUser"] });
      return { kind: "next" };
    case "logger":
      emit(ctx, { at, say: `logger notes "${ctx.req.method} ${ctx.req.url}" and calls next(). It writes the line when the answer leaves.`, code: spec.code });
      return { kind: "next" };
    case "static": {
      const file = STATIC_FILES[ctx.req.url];
      if (!file) {
        emit(ctx, { at, say: `express.static looks for public${ctx.req.url}, finds no file and calls next().`, code: spec.code });
        return { kind: "next" };
      }
      ctx.res.statusCode = 200;
      ctx.res.headers["Content-Type"] = file.type;
      ctx.res.body = file.body;
      ctx.res.finished = true;
      ctx.phase = "response";
      ctx.traveller = "parcel";
      emit(ctx, { at, say: `express.static finds public${ctx.req.url} and streams it itself with status 200. The router never reaches the routes.`, code: spec.code, changed: ["res.statusCode", "res.headers", "res.body"] });
      return { kind: "ended" };
    }
    case "getUser":
    case "editUser": {
      const params = match(ctx.req.url, kind);
      if (!params) {
        emit(ctx, { at, say: `${spec.label} is skipped: the path ${ctx.req.url} does not match.`, action: false, skipped: true });
        return { kind: "next" };
      }
      ctx.req.params = params;
      emit(ctx, { at, say: `${spec.label} matches. The router fills req.params.id with "${params.id}".`, code: spec.code, changed: ["req.params"] });
      const user = USERS[Number(params.id)];
      if (!user) {
        emit(ctx, { at, say: `loadUser finds no user ${params.id} and calls next(new Error('Failed to load user ${params.id}')).`, code: CODE.loadUserFail });
        return { kind: "error", message: `Failed to load user ${params.id}` };
      }
      ctx.req.user = user;
      emit(ctx, { at, say: `loadUser finds ${user}, sets req.user and calls next().`, code: CODE.loadUser, changed: ["req.user"] });
      if (kind === "editUser") {
        if (!ctx.req.authenticatedUser) {
          emit(ctx, { at, say: `andRestrictToSelf reads req.authenticatedUser.id, but nobody set req.authenticatedUser. The TypeError is caught by the router and passed on like next(err).`, code: CODE.restrict });
          return { kind: "error", message: "TypeError: Cannot read properties of undefined (reading 'id')" };
        }
        if (ctx.req.authenticatedUser !== user) {
          emit(ctx, { at, say: `andRestrictToSelf sees that ${ctx.req.authenticatedUser} is not ${user} and calls next(new Error('Unauthorized')).`, code: CODE.restrictFail });
          return { kind: "error", message: "Unauthorized" };
        }
        emit(ctx, { at, say: `andRestrictToSelf sees ${user} editing their own page and calls next().`, code: CODE.restrict });
        return { kind: "send", status: 200, body: `Editing user ${user}` };
      }
      return { kind: "send", status: 200, body: `Viewing user ${user}` };
    }
    case "errorHandler":
      ctx.res.statusCode = 500;
      emit(ctx, { at, say: `The error handler gets the error as its first argument, sets status 500 and renders the 5xx page.`, code: spec.code, changed: ["res.statusCode"] });
      return { kind: "send", status: 500, body: "<h1>Something went wrong</h1>" };
    case "notFound":
      ctx.res.statusCode = 404;
      emit(ctx, { at, say: `Nothing answered before the 404 page, so it sets status 404 and renders it.`, code: spec.code, changed: ["res.statusCode"] });
      return { kind: "send", status: 404, body: `<h1>404</h1><p>${ctx.req.url} was not found</p>` };
  }
}

function sendPath(ctx: Ctx, from: string, status: number, body: string): void {
  ctx.phase = "response";
  ctx.traveller = "parcel";
  ctx.res.statusCode = status;
  if (status === 200) {
    const code = from.includes("editUser") ? CODE.editSend : CODE.viewSend;
    emit(ctx, { at: from, say: `The handler calls res.send('${body}'). The letter becomes the answer.`, code, changed: ["res.statusCode"] });
  }
  ctx.res.body = body;
  ctx.res.headers["Content-Type"] = "text/html; charset=utf-8";
  ctx.res.headers["Content-Length"] = String(body.length);
  emit(ctx, { at: "send", say: `res.send turns the body into ${body.length} bytes and sets Content-Type and Content-Length.`, code: FIXED.send!.code, changed: ["res.body", "res.headers"] });
  const tag = weakEtag(body);
  ctx.res.headers.ETag = tag;
  emit(ctx, { at: "etag", say: `res.send asks the app's etag function for a fingerprint of the body: ${tag}.`, code: FIXED.etag!.code, changed: ["res.headers"] });
  const known = ctx.req.headers["If-None-Match"];
  const ok = status >= 200 && status < 300;
  ctx.req.fresh = ok && known === tag;
  if (ctx.req.fresh) {
    ctx.res.statusCode = 304;
    ctx.res.body = null;
    delete ctx.res.headers["Content-Length"];
    emit(ctx, { at: "fresh", say: `req.fresh compares If-None-Match with the new ETag. They are the same, so the answer becomes 304 Not Modified with no body.`, code: CODE.freshCall, changed: ["req.fresh", "res.statusCode", "res.body"] });
  } else {
    const why = !ok ? `the status is ${status}, so freshness is not checked` : known ? "the browser's fingerprint is different" : "the browser sent no fingerprint";
    emit(ctx, { at: "fresh", say: `req.fresh is false: ${why}. The full body goes out.`, code: FIXED.fresh!.code, changed: ["req.fresh"] });
  }
  ctx.res.finished = true;
}

function finalPath(ctx: Ctx, error: string | null): void {
  ctx.traveller = "parcel";
  if (error) {
    ctx.res.statusCode = 500;
    ctx.res.body = `Error: ${error} (with the stack trace, in development)`;
    ctx.phase = "response";
    emit(ctx, { at: "final", say: `No error handler took the error. finalhandler answers 500 and calls logerror, which prints the error on the server console.`, code: CODE.logerror, changed: ["res.statusCode", "res.body"] });
  } else {
    ctx.res.statusCode = 404;
    ctx.res.body = `Cannot GET ${ctx.req.url}`;
    ctx.phase = "response";
    emit(ctx, { at: "final", say: `Nothing answered. finalhandler answers 404 "Cannot GET ${ctx.req.url}".`, code: FIXED.final!.code, changed: ["res.statusCode", "res.body"] });
  }
  ctx.res.headers["Content-Type"] = "text/html; charset=utf-8";
  ctx.res.finished = true;
}

export function presetRequest(id: PresetId) {
  const preset = PRESETS.find((p) => p.id === id) ?? PRESETS[0]!;
  const headers = { ...preset.request.headers };
  if (id === "repeat") headers["If-None-Match"] = weakEtag(`Viewing user ${USERS[0]}`);
  return { ...preset.request, headers };
}

export function simulate(chain: LayerKind[], presetId: PresetId): Tick[] {
  const request = presetRequest(presetId);
  const ctx: Ctx = {
    ticks: [],
    req: { method: request.method, url: request.path, headers: request.headers, params: null, authenticatedUser: null, user: null, fresh: null },
    res: { statusCode: null, headers: {}, body: null, finished: false },
    phase: "request",
    traveller: "letter",
  };
  const known = request.headers["If-None-Match"];
  emit(ctx, { at: "house", say: `The browser sends ${request.method} ${request.path}${known ? ` with If-None-Match ${known}` : ""}.` });
  emit(ctx, { at: "app", say: "Node's HTTP server calls app(req, res). The app is a function that calls app.handle.", code: FIXED.app!.code });
  ctx.res.headers["X-Powered-By"] = "Express";
  emit(ctx, { at: "handle", say: "app.handle sets finalhandler as the last stop, adds the X-Powered-By header and gives req and res the Express helpers.", code: CODE.poweredBy, changed: ["res.headers"] });
  emit(ctx, { at: "router", say: `app.handle calls router.handle. The router walks ${chain.length} middleware from the top.`, code: FIXED.router!.code });

  let error: string | null = null;
  let answered = false;
  for (let index = 0; index < chain.length && !answered; index += 1) {
    const kind = chain[index]!;
    const at = layerId(kind, index);
    const outcome = runLayer(ctx, kind, at);
    if (outcome.kind === "error") {
      error = outcome.message;
      ctx.phase = "error";
      ctx.traveller = "error";
    } else if (outcome.kind === "send") {
      sendPath(ctx, at, outcome.status, outcome.body);
      answered = true;
    } else if (outcome.kind === "ended") {
      answered = true;
    }
  }
  if (!answered) finalPath(ctx, error);

  ctx.phase = "done";
  const status = ctx.res.statusCode;
  const body = ctx.res.body ? `: "${ctx.res.body.length > 48 ? `${ctx.res.body.slice(0, 45)}…` : ctx.res.body}"` : " with no body";
  emit(ctx, { at: "house", say: `The browser gets ${status}${body}.`, action: true });
  return ctx.ticks;
}

export type Summary = { status: number | null; ran: string[]; skipped: string[]; answeredBy: string };

export function summarize(ticks: Tick[]): Summary {
  const ran = new Set<string>();
  const skipped = new Set<string>();
  for (const tick of ticks) {
    if (!tick.at.startsWith("layer-")) continue;
    (tick.skipped ? skipped : ran).add(tick.at);
  }
  const last = [...ticks].reverse().find((tick) => tick.at !== "house" && tick.at !== "send" && tick.at !== "etag" && tick.at !== "fresh");
  return { status: ticks.at(-1)?.res.statusCode ?? null, ran: [...ran], skipped: [...skipped], answeredBy: last?.at ?? "" };
}
