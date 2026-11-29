import { z } from "zod";

export type Kind = "screen" | "page" | "sheet" | "main" | "ready";

export type Frame = { id: string; kind: Kind; canvas: string; epic?: string };

export type Instance = {
  frame: string;
  comp: string;
  rev: string;
  props: Record<string, string>;
  text: string;
  parent: Instance | undefined;
  main: boolean;
};

export type Css = { owner: string; css: string };

export type Parsed = {
  instances: Array<Instance>;
  css: Array<Css>;
  natives: Array<string>;
  copy: string;
};

export type Finding = { frame: string; rule: string; what: string };

export type Themed = { light?: string; dark?: string };

export type Tokens = Map<string, Themed>;

export type CanvasFrame = {
  canvas: string;
  id: string;
  name: string;
  page: string;
  status: string;
  w: number;
  h: number;
  version: number;
};

export type Chosen = {
  frames: Array<Frame>;
  ready: number;
  drafts: number;
  epics: Map<string, number>;
};

export type Proof = {
  epic: Map<string, string>;
  shown: Map<string, Array<string>>;
  badgeStates: Set<string>;
  revs: Map<string, Map<string, string>>;
  badgeCss: string;
};

export type Decl = { selector: string; prop: string; value: string };

export type Login = { server: string; token: string; name: string; calls: { n: number } };

export const jsonText = z.string().transform((text, ctx): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    ctx.addIssue({ code: "custom", message: "not JSON" });
    return z.NEVER;
  }
});

export const loginIn = z.custom<Login>();

export const foundIn = z.custom<Array<Finding>>();

export const frameIn = z.custom<Frame>();

export const canvasIn = z.custom<Array<CanvasFrame>>();

export const parsedIn = z.custom<Parsed>();

export const proofIn = z.custom<Proof>();

export const tokensIn = z.custom<Tokens>();

export const blocksIn = z.custom<Map<string, Tokens>>();

export const instanceIn = z.custom<Instance>();

export const LIBRARY = "design-system";

export const PRODUCT = "product";

export const SCREEN = { w: 1280, h: 800 } as const;

export const TOKEN_CONTRAST = 4.5;

export const KIT_PAIRS = 25;

export const MOTION_MS = 300;

export const SIZE_STEP = 4;

export type Failed = { kind: "failed"; said: string };

export const EPIC_PAGES: Readonly<Record<string, string>> = {
  "work-e3-share-and-look": "E3",
  "work-e4-comment-and-get-a-change": "E4",
  "work-e4-click-path-copies": "E4",
};

export const EPICS: ReadonlyArray<{ epic: string }> = [{ epic: "E3" }, { epic: "E4" }];

export const E8_PAGE = "work-e8-one-look-fast";

export const E8_KIT = /^E8\.W0\d /;

export const SYSTEM_PAGES = new Set(["foundations", "primitives", "patterns", "layout"]);

export const READY = new Set(["ready"]);

export const GATE_PAGES = new Set([
  "92ffa216152c",
  "8057f74d0b28",
  "69dcb0267245",
  "1bf47f73177a",
  "7567aff1ede6",
  "4173189a5406",
  "0c4db7d0a698",
  "8e794de3670e",
  "5ae48f92fadf",
  "25aa7d7c4776",
]);

export const COMPONENTS: Readonly<Record<string, string>> = {
  cywze40i6e: "Button",
  cw8rv3bcji: "Count",
  chn7831wg0: "StateBadge",
  cekbk01slm: "Pin",
  cybbmb2ok4: "Status",
  cwm37u9iup: "Card",
  c5qegs2cae: "Toolbar",
  csejl0me3t: "Sidebar",
  ccf1ytif73: "RequestRow",
  ch77o3b8oo: "Message",
  ct7d5vt4a1: "Composer",
  cv40o7w4k4: "Popover",
  ci5o10ns3o: "Event",
  c7wmro5991: "ThreadHead",
  c3ol8whkki: "MenuItem",
  cjvyvxy96f: "Menu",
  c831u1xba4: "Compare",
  chbrui0hwl: "StateNote",
  c1pbm9m4kc: "TextField",
  c3r5gzysea: "Checkbox",
  c7ohgps6yk: "SegmentedItem",
  c6r6di27zy: "Segmented",
  cz98spnfrz: "Tab",
  cnmb1u4ho3: "Tabs",
  cqzfqjd44d: "Chip",
  c5e4pv7vgx: "Avatar",
  clqhupjdan: "Toast",
  cjblw4001k: "Dialog",
  cnt8xhu7ot: "EmptyState",
  clbzalz58t: "Dock",
};

export const NOT_SHOWN: Readonly<Record<string, string>> = {
  M1: "order of the queue: SPEC-queue, queue-lease chart",
  M3: "what an agent gets: SPEC-queue, SPEC-mcp",
  M4: "lease ends: SPEC-queue, queue-lease chart",
  M5: "an agent that needs more time keeps the request: SPEC-queue, queue-lease chart",
  M6: "a release: SPEC-queue; the viewer sees the request waiting again",
  M7: "agent wait time: SPEC-queue",
  M8: "scope of a change: SPEC-queue, SPEC-mcp",
  N7: "a pin moves with its frame: SPEC-viewer",
  F4: "time to show: SPEC-viewer live board",
  D1: "one queue: SPEC-queue, queue-lease chart",
  D2: "an agent that asks gets work: SPEC-queue (M7)",
  D6: "a delivery starts an agent: SPEC-queue, queue-dispatch chart",
  D7: "the team lead sets channels: SPEC-queue, easel channel set",
  D8: "one outcome for each request: queue-dispatch chart",
  D9: "the way and its cause: SPEC-queue, easel deliveries",
  D10: "GitHub issues follow requests: SPEC-queue, queue-dispatch chart",
  D11: "only the person starts the work of an agent: SPEC-starts, starts chart",
  D12: "the limits of the agents: SPEC-starts, starts chart",
  D13: "the cause of a wait or a failed start: SPEC-starts, starts chart",
  S11: "200 frames stay smooth: tests/browser/viewer-canvas.test.tsx (p95 handler time)",
};

export const F1_STATES = [
  "waiting",
  "inwork",
  "question",
  "result",
  "done",
  "person",
  "outdated",
  "closed",
] as const;

export const CARD = "cwm37u9iup";

export const COUNT = "cw8rv3bcji";

export const BADGE = "chn7831wg0";

export const CHECKS: Readonly<
  Record<string, "badge" | "ref" | "composer" | "primaries" | "trace">
> = {
  StateBadge: "badge",
  ThreadHead: "ref",
  RequestRow: "ref",
  Composer: "composer",
  Popover: "primaries",
  StateNote: "trace",
};

export const CONTRAST_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["--e-text", "--e-bg"],
  ["--e-text", "--e-surface"],
  ["--e-text", "--e-tint"],
  ["--e-muted", "--e-bg"],
  ["--e-muted", "--e-surface"],
  ["--e-muted", "--e-tint"],
  ["--e-accent", "--e-surface"],
  ["--e-accent", "--e-accent-bg"],
  ["--e-danger", "--e-surface"],
  ["--e-warn", "--e-surface"],
  ["--e-ok", "--e-surface"],
  ["--e-on-accent", "--e-accent"],
  ["--e-on-primary", "--e-primary"],
];

export const NATIVE = new Set(["button", "input", "textarea", "select"]);

export const SAMPLE_CLASSES = new Set(["pic", "gone"]);

export const COPY_ATTRS = ["placeholder", "aria-label", "title", "alt"] as const;

export const ENTITIES: ReadonlyArray<readonly [RegExp, string]> = [
  [/&quot;/g, '"'],
  [/&#39;/g, "'"],
  [/&lt;/g, "<"],
  [/&gt;/g, ">"],
  [/&amp;/g, "&"],
];

export const COLOUR =
  /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(|\b(white|black|red|blue|gray|grey)\b/;

export const SHAPE_PROPS = new Set(["font-size", "font-weight", "border-radius", "font-family"]);

export const SHAPE_OK = /^(0|inherit|normal|none|50%|var\([^()]+\))$/;

export const DEPTH: Readonly<Record<string, number>> = { "(": 1, ")": -1, "{": 1, "}": -1 };

export const SPACE_PROP = /^(padding|margin|gap|row-gap|column-gap)(-|$)/;

export const SPACE_OK = /^(0|auto|var\(--e-\d\))$/;

export const LEADING_OK = /^(1|normal|inherit|var\(--e-leading-\d\))$/;

export const SIZE_PROP = /^(min-|max-)?(width|height)$/;

export const ELEVATION = new Set([
  "0 0 0 1px var(--e-line),0 1px 2px var(--e-shadow-low)",
  "0 1px 2px var(--e-shadow-mid),0 2px 6px var(--e-shadow-low)",
  "0 1px 2px var(--e-shadow-low),0 8px 24px var(--e-shadow-mid)",
]);

export const RING =
  /^(inset )?(0 0 0 [1-3]px|-?[1-3]px 0 0) (var\(--e-[a-z-]+\)|color-mix\(in srgb,var\(--e-focus\) 18%,transparent\))$/;

export const EASE_OUT = "cubic-bezier(0.23,1,0.32,1)";

export const HOVER_MEDIA =
  /@media\s*\(\s*hover\s*:\s*hover\s*\)\s*and\s*\(\s*pointer\s*:\s*fine\s*\)\s*\{/;

export const COPY_RULES: ReadonlyArray<{ why: string; bad: RegExp }> = [
  { why: "three dots, not …", bad: /\.\.\./ },
  { why: "a straight quote, not “ ”", bad: /"/ },
  { why: "a straight apostrophe, not ’", bad: /\w'\w/ },
  {
    why: "a plain space between a number and its unit",
    bad: /\b\d+ (min|h|days?|hours?|ms|s|px|MB|KB)\b/,
  },
];
