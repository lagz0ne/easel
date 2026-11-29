import { screens } from "@/live/screens";

import type { FakeEasel, FakeFrame } from "./fake-easel";

export const epicsMd = `# Epics

## E3: Share and look

| ID  | Need          |
| --- | ------------- |
| S1  | Share a link  |
| S2  | Show the look |

## E4: Comment and get a change

| ID  | Need            |
| --- | --------------- |
| N1  | Leave a comment |
| M1  | The queue order |

## E8: One look, fast

| ID  | Need          |
| --- | ------------- |
| K1  | One look      |
| K8  | Contrast pass |
`;

const lightTokens =
  "--e-text:#111111;--e-bg:#ffffff;--e-surface:#ffffff;--e-tint:#f5f5f5;--e-muted:#555555;--e-accent:#1d4ed8;--e-accent-bg:#eff6ff;--e-danger:#b91c1c;--e-warn:#92400e;--e-ok:#166534;--e-on-accent:#ffffff;--e-on-primary:#ffffff;--e-primary:#111111";

const darkTokens =
  "--e-text:#f5f5f5;--e-bg:#121212;--e-surface:#1e1e1e;--e-tint:#2a2a2a;--e-muted:#a3a3a3;--e-accent:#93c5fd;--e-accent-bg:#172554;--e-danger:#fca5a5;--e-warn:#fcd34d;--e-ok:#86efac;--e-on-accent:#111111;--e-on-primary:#111111;--e-primary:#f5f5f5";

const states = ["waiting", "inwork", "question", "result", "done", "person", "outdated", "closed"];

const looks = ["text", "muted", "accent", "danger", "warn", "ok", "primary", "surface"];

const badgeCss = states
  .map((state, at) => `.badge[data-state="${state}"]{color:var(--e-${looks[at]})}`)
  .join("");

const badge = (state: string, rev = "1") =>
  `<span data-doop-instance="chn7831wg0" data-doop-rev="${rev}" data-doop-props='{"state":"${state}"}' class="badge" data-state="${state}">${state}</span>`;

const note = (title: string, ids: string) =>
  `<div data-doop-instance="chbrui0hwl" data-doop-rev="1" data-doop-props='{"title":"${title}","ids":"${ids}"}'><b>${title}</b> ${ids}</div>`;

const cleanCss =
  "<style>.wrap{padding:var(--e-1) 0;line-height:var(--e-leading-1);box-shadow:0 1px 2px var(--e-shadow-mid), 0 2px 6px var(--e-shadow-low);width:320px;transition:transform 200ms cubic-bezier(0.23, 1, 0.32, 1)}.ring{box-shadow:inset 0 0 0 1px var(--e-line)}@media (prefers-reduced-motion: reduce){.wrap{transition:none}}@media (hover: hover) and (pointer: fine){.wrap:hover{opacity:0.9}}</style>";

const cleanScreen = [
  cleanCss,
  '<main class="wrap" aria-label="Comments">',
  '<span data-doop-instance="cw8rv3bcji" data-doop-rev="1">3</span>',
  '<header data-doop-instance="c7wmro5991" data-doop-rev="1" data-doop-props=\'{"ref":"#12"}\'>Thread #12</header>',
  '<div data-doop-instance="ccf1ytif73" data-doop-rev="1" data-doop-props=\'{"ref":"#3"}\'>Request #3</div>',
  '<div data-doop-instance="ct7d5vt4a1" data-doop-rev="1" data-doop-props=\'{"state":"error","hint":"Too long","filled":"yes"}\'><textarea>Hello</textarea></div>',
  '<div data-doop-instance="cv40o7w4k4" data-doop-rev="1"><button data-doop-instance="cywze40i6e" data-doop-rev="1" data-doop-props=\'{"tone":"primary"}\'>Send</button></div>',
  '<div data-doop-instance="cwm37u9iup" data-doop-rev="1"><div data-doop-slot="body"><button>A sample</button></div></div>',
  '<div class="pic"><input placeholder="A picture"></div>',
  '<img src="x.png" alt="A plan"><br>',
  "</main>",
].join("");

const kitLook =
  "--foreground:#111111;--muted-foreground:#444444;--primary:#1d4ed8;--success:#166534;--warning:#92400e;--destructive:#b91c1c;--accent-foreground:#111111;--background:#ffffff;--card:#ffffff;--muted:#f5f5f5;--input:#555555;--ring:#555555;--card-foreground:#111111;--primary-foreground:#ffffff;--accent:#f5f5f5;";

const kitCss =
  ".a{color:var(--card-foreground);background:var(--card)}.b{color:var(--primary-foreground);background:var(--primary)}.c{color:var(--accent-foreground);background-color:var(--accent)}";

export const kitFrame = (look: string, css: string) =>
  `<!doctype html>\n<style id="easel-look">${look}</style>\n<style id="easel-kit">${css}</style>\n<main>Kit</main>`;

export const liveFrames = (
  names: Array<string>,
  statusHtml: string | undefined,
): Array<FakeFrame> => [
  ...screens.map((s) => ({ id: s.design.id, name: s.design.name, page: "designs" })),
  ...names.map((name, at) => ({ id: `live-${at}`, name, page: "live" })),
  ...(statusHtml === undefined
    ? []
    : [{ id: "live-status", name: "Live · status", page: "live", html: statusHtml }]),
];

export const cleanEasel = (live: Array<FakeFrame>): FakeEasel => ({
  build: 7,
  requests: [
    { frameId: screens[0].design.id, n: 1 },
    { frameId: "a99dc2049468", n: 2 },
  ],
  parts: [{ name: "Button", copies: [{ canvas: "product", id: "e4-screen", edited: 0 }] }],
  canvases: {
    "design-system": [
      {
        id: "ds-tokens",
        name: "Tokens",
        page: "foundations",
        html: `<style data-doop-tokens>:root{${lightTokens}}[data-theme=dark]{${darkTokens}}</style><main><h1>Foundations</h1></main>`,
      },
      {
        id: "ds-button",
        name: "Button",
        page: "primitives",
        html: '<button data-doop-component="cywze40i6e" data-doop-rev="2"><span data-doop-prop="label">Send</span></button>',
      },
      { id: "ds-draft", name: "A draft", page: "drafts" },
    ],
    product: [
      {
        id: "e3-sheet",
        name: "E3.1 states: share",
        page: "work-e3-share-and-look",
        html: `<style>.list{gap:var(--e-2)}</style><style data-doop-tokens>:root{--e-text:#111111}</style><style data-doop-component-css="chn7831wg0">${badgeCss}</style>${note("Share a link", "S1 S2")}${states.map((s) => badge(s)).join("")}`,
      },
      {
        id: "e4-sheet",
        name: "E4.1 states: comment",
        page: "work-e4-comment-and-get-a-change",
        html: note("Leave a comment", "N1"),
      },
      {
        id: "e4-screen",
        name: "E4.2 Comment",
        page: "work-e4-click-path-copies",
        w: 1280,
        h: 800,
        html: cleanScreen,
      },
      {
        id: "92ffa216152c",
        name: "E4.3 Gate",
        page: "work-e4-click-path-copies",
        html: "<p>A gate</p>",
      },
      { id: "e4-other", name: "E4.4 Other", page: "work-e4-click-path-copies" },
      { id: "ready-1", name: "Ready one", page: "drafts", status: "ready", html: "<p>Ready</p>" },
      { id: "draft-1", name: "Draft one", page: "drafts" },
      {
        id: "e8-kit",
        name: "E8.W01 Kit (K1 K8)",
        page: "work-e8-one-look-fast",
        html: kitFrame(kitLook, kitCss),
      },
      ...live,
    ],
  },
});

const badCss =
  "<style>.x{color:#ff0000;font-size:13px;padding:5px;line-height:1.4;box-shadow:0 2px 3px black;width:13px;transition:all 400ms ease-in;animation:spin 1s linear infinite}.x:hover{opacity:1}.y{transition:transform 200ms cubic-bezier(0.1, 0.2, 0.3, 0.4)}.z{transition:opacity 200ms ease}.btn{margin:0}</style>";

const badScreen = [
  badCss,
  '<style data-doop-component-css="cywze40i6e">.btn{padding:var(--e-1)}</style>',
  '<main style="color:red">',
  '<p>Wait... it\'s 5 min, say "hi"</p>',
  "<input>",
  '<span data-doop-instance="cunknown00" data-doop-rev="1">?</span>',
  '<header data-doop-instance="c7wmro5991" data-doop-rev="1">A thread with no ref</header>',
  '<div data-doop-instance="ct7d5vt4a1" data-doop-rev="1" data-doop-props=\'{"state":"error"}\'>Composer</div>',
  '<div data-doop-instance="cv40o7w4k4" data-doop-rev="1">',
  '<button data-doop-instance="cywze40i6e" data-doop-rev="1" data-doop-props=\'{"tone":"primary"}\'>One</button>',
  '<button data-doop-instance="cywze40i6e" data-doop-rev="3" data-doop-props=\'{"tone":"primary"}\'>Two</button>',
  "</div>",
  "</main>",
].join("");

export const badEasel = (statusHtml: string): FakeEasel => ({
  build: 6,
  requests: [{ frameId: "zz-accepted", n: 22 }],
  parts: [{ name: "Button", copies: [{ canvas: "product", id: "e4-bad", edited: 2 }] }],
  canvases: {
    "design-system": [
      {
        id: "ds-bad",
        name: "Tokens",
        page: "foundations",
        html: "<style data-doop-tokens>:root{--e-text:#777777;--e-bg:#ffffff;--e-gap:4px}</style>",
      },
    ],
    product: [
      {
        id: "e3-bad",
        name: "E3.1 states: bad",
        page: "work-e3-share-and-look",
        html: `<style data-doop-tokens>:root{--e-text:#000000;--e-gap:4px;--e-new:#123456}</style><style data-doop-component-css="chn7831wg0">.badge[data-state=waiting]{color:var(--e-text)}.badge[data-state=inwork]{color:var(--e-text)}</style>${note("Mixed", "S1 N1 M1")}${badge("waiting")}${badge("inwork")}<span data-doop-instance="chn7831wg0" data-doop-rev="1">no state</span>`,
      },
      {
        id: "e4-bad",
        name: "E4.9 Bad",
        page: "work-e4-click-path-copies",
        w: 1280,
        h: 800,
        html: badScreen,
      },
      { id: "e4-empty", name: "E4.8 states: empty", page: "work-e4-click-path-copies", html: "" },
      {
        id: "e8-none",
        name: "E8.W01 Kit (K1 K9)",
        page: "work-e8-one-look-fast",
        html: "<main>No kit</main>",
      },
      {
        id: "e8-low",
        name: "E8.W02 Low (K1)",
        page: "work-e8-one-look-fast",
        html: kitFrame(
          kitLook.replace("--foreground:#111111", "--foreground:light-dark(#cccccc, #111111)"),
          "",
        ),
      },
      { id: "e8-empty", name: "E8.W03 Empty (K8)", page: "work-e8-one-look-fast", html: "" },
      { id: screens[0].design.id, name: "An old name", page: "designs" },
      { id: "live-status", name: "Live · status", page: "live", html: statusHtml },
    ],
  },
});
