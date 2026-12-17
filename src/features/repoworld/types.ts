export type Origin = "repo" | "package" | "app" | "client";

// A place in the code, found by searching the real file for `find` (never a fixed line number).
export type CodeFind = { file: string; find: string };

export type CodeRef = { file: string; line: number };

export type LayerKind = "fauxAuth" | "logger" | "static" | "getUser" | "editUser" | "errorHandler" | "notFound";

export type PresetId = "normal" | "notFound" | "error" | "repeat" | "file" | "notYou";

export type RequestSpec = { method: "GET"; path: string; headers: Record<string, string> };

export type ReqState = {
  method: string;
  url: string;
  headers: Record<string, string>;
  params: Record<string, string> | null;
  authenticatedUser: string | null;
  user: string | null;
  fresh: boolean | null;
};

export type ResState = {
  statusCode: number | null;
  headers: Record<string, string>;
  body: string | null;
  finished: boolean;
};

export type Phase = "request" | "error" | "response" | "done";

export type Traveller = "letter" | "error" | "parcel" | "none";

export type Tick = {
  at: string;
  phase: Phase;
  traveller: Traveller;
  // The station plays its one action on this tick (false: the request only passes it).
  action: boolean;
  skipped: boolean;
  req: ReqState;
  res: ResState;
  changed: string[];
  say: string;
  code: CodeFind | null;
};

export type StationSpec = {
  id: string;
  label: string;
  origin: Origin;
  kind: StationKind;
  code: CodeFind | null;
  blurb: string;
};

export type StationKind =
  | "house"
  | "gate"
  | "handle"
  | "router"
  | "read"
  | "store"
  | "press"
  | "check"
  | "aid"
  | "booth"
  | "send"
  | "stamp"
  | "compare";
