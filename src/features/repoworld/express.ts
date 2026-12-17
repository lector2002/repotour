// Hand-written for the Express mockup: the station list, the middleware catalogue, the presets and the plain sentences.
// Every code place is found in the real files by text search, the stations that live in the repo take
// their notes from the analysis, and a test checks their order against its flows. Nothing here is a line number.
import type { LayerKind, PresetId, RequestSpec, StationSpec } from "./types";

const ROUTE_APP = "examples/route-middleware/index.js";
const MVC_APP = "examples/mvc/index.js";

export const FIXED: Record<string, StationSpec> = {
  house: { id: "house", label: "Browser", origin: "client", kind: "house", code: null, blurb: "The visitor. It sends the request and waits for the answer." },
  app: {
    id: "app", label: "app(req, res)", origin: "repo", kind: "gate",
    code: { file: "lib/express.js", find: "var app = function(req, res, next) {" },
    blurb: "The app is a plain function. Node's HTTP server calls it once for each request.",
  },
  handle: {
    id: "handle", label: "app.handle", origin: "repo", kind: "handle",
    code: { file: "lib/application.js", find: "app.handle = function handle(req, res, callback) {" },
    blurb: "Gets req and res ready, sets the last stop, then gives both to the router.",
  },
  router: {
    id: "router", label: "router.handle", origin: "package", kind: "router",
    code: { file: "lib/application.js", find: "this.router.handle(req, res, done);" },
    blurb: "The router package walks the middleware list from the top. Express calls it here.",
  },
  final: {
    id: "final", label: "finalhandler", origin: "package", kind: "booth",
    code: { file: "lib/application.js", find: "var done = callback || finalhandler(req, res, {" },
    blurb: "The last stop. If nobody answered, it answers 404; if an error is left, it answers 500.",
  },
  send: {
    id: "send", label: "res.send", origin: "repo", kind: "send",
    code: { file: "lib/response.js", find: "res.send = function send(body) {" },
    blurb: "Turns the body into bytes, sets the headers and ends the response.",
  },
  etag: {
    id: "etag", label: "ETag", origin: "repo", kind: "stamp",
    code: { file: "lib/utils.js", find: "function createETagGenerator (options) {" },
    blurb: "res.send asks the app's etag function for a short fingerprint of the body.",
  },
  fresh: {
    id: "fresh", label: "req.fresh", origin: "repo", kind: "compare",
    code: { file: "lib/request.js", find: "defineGetter(req, 'fresh', function(){" },
    blurb: "Compares the fingerprint with the one the browser already has.",
  },
};

// Which analysis symbol each repo station stands for (used to pull the real note from the flows).
export const SYMBOLS: Record<string, string> = {
  handle: "app.handle",
  send: "res.send",
  etag: "createETagGenerator",
  fresh: "req.fresh",
  app: "createApplication",
};

export const LAYERS: Record<LayerKind, StationSpec & { line: string }> = {
  fauxAuth: {
    id: "fauxAuth", label: "faux login", origin: "app", kind: "read",
    code: { file: ROUTE_APP, find: "req.authenticatedUser = users[0];" },
    blurb: "Your app's own middleware. It pretends the visitor is logged in as tj.",
    line: "app.use((req, res, next) => …)",
  },
  logger: {
    id: "logger", label: "logger", origin: "package", kind: "read",
    code: { file: "examples/cookies/index.js", find: "app.use(logger(':method :url'))" },
    blurb: "The morgan package. It notes each request and writes one line when the answer leaves.",
    line: "app.use(logger(':method :url'))",
  },
  static: {
    id: "static", label: "express.static", origin: "package", kind: "store",
    code: { file: "lib/express.js", find: "exports.static = require('serve-static');" },
    blurb: "Serves files from the public folder. A matching file ends the request here.",
    line: "app.use(express.static('public'))",
  },
  getUser: {
    id: "getUser", label: "GET /user/:id", origin: "app", kind: "press",
    code: { file: ROUTE_APP, find: "app.get('/user/:id', loadUser, function(req, res){" },
    blurb: "A route: loadUser finds the user, then the handler sends the page.",
    line: "app.get('/user/:id', loadUser, handler)",
  },
  editUser: {
    id: "editUser", label: "GET /user/:id/edit", origin: "app", kind: "check",
    code: { file: ROUTE_APP, find: "app.get('/user/:id/edit', loadUser, andRestrictToSelf, function(req, res){" },
    blurb: "A route with a guard: only the logged-in user may edit their own page.",
    line: "app.get('/user/:id/edit', loadUser, andRestrictToSelf, handler)",
  },
  errorHandler: {
    id: "errorHandler", label: "error handler", origin: "app", kind: "aid",
    code: { file: MVC_APP, find: "app.use(function(err, req, res, next){" },
    blurb: "Four arguments, so it only runs when there is an error. It answers 500 with the 5xx page.",
    line: "app.use((err, req, res, next) => …)",
  },
  notFound: {
    id: "notFound", label: "404 page", origin: "app", kind: "aid",
    code: { file: MVC_APP, find: "res.status(404).render('404', { url: req.originalUrl });" },
    blurb: "Placed last: when nothing else answered, it sends your own 404 page.",
    line: "app.use((req, res, next) => res.status(404)…)",
  },
};

export const CODE = {
  loadUser: { file: ROUTE_APP, find: "function loadUser(req, res, next) {" },
  loadUserFail: { file: ROUTE_APP, find: "next(new Error('Failed to load user ' + req.params.id));" },
  restrict: { file: ROUTE_APP, find: "function andRestrictToSelf(req, res, next) {" },
  restrictFail: { file: ROUTE_APP, find: "next(new Error('Unauthorized'));" },
  viewSend: { file: ROUTE_APP, find: "res.send('Viewing user ' + req.user.name);" },
  editSend: { file: ROUTE_APP, find: "res.send('Editing user ' + req.user.name);" },
  poweredBy: { file: "lib/application.js", find: "res.setHeader('X-Powered-By', 'Express');" },
  freshCall: { file: "lib/response.js", find: "if (req.fresh) this.status(304);" },
  etagCall: { file: "lib/response.js", find: "if ((etag = etagFn(chunk, encoding))) {" },
  logerror: { file: "lib/application.js", find: "function logerror(err) {" },
  users: { file: ROUTE_APP, find: "var users = [" },
} as const;

// The users of examples/route-middleware/index.js.
export const USERS = ["tj", "ciaran", "aaron"];

export const DEFAULT_CHAIN: LayerKind[] = ["fauxAuth", "getUser", "editUser"];

export const PALETTE: LayerKind[] = ["logger", "static", "fauxAuth", "getUser", "editUser", "errorHandler", "notFound"];

export const MAX_LAYERS = 6;

export type Preset = { id: PresetId; label: string; request: RequestSpec; blurb: string };

export const PRESETS: Preset[] = [
  { id: "normal", label: "A normal GET", request: { method: "GET", path: "/user/0", headers: {} }, blurb: "From the example's own comment: curl /user/0." },
  { id: "notFound", label: "A 404", request: { method: "GET", path: "/pets", headers: {} }, blurb: "No route matches /pets." },
  { id: "error", label: "An error in a middleware", request: { method: "GET", path: "/user/7", headers: {} }, blurb: "There is no user 7, so loadUser calls next(err)." },
  { id: "repeat", label: "A repeat visit (304)", request: { method: "GET", path: "/user/0", headers: { "If-None-Match": "" } }, blurb: "The browser already has this page and sends its fingerprint." },
  { id: "notYou", label: "Edit someone else", request: { method: "GET", path: "/user/1/edit", headers: {} }, blurb: "From the example: unauthorized since this is not you." },
  { id: "file", label: "A static file", request: { method: "GET", path: "/style.css", headers: {} }, blurb: "A file in the public folder." },
];

export const STATIC_FILES: Record<string, { type: string; body: string }> = {
  "/style.css": { type: "text/css; charset=utf-8", body: "body { font: 14px Helvetica }" },
};
