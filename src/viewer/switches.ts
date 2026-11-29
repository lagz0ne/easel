import { data, operation, resource, tag } from "@tinkered/core";
import { z } from "zod";

import { frames as framesApi } from "@/frames";
import { caseValues } from "@/frames/cases";
import { boardDoc } from "@/frames/contract";
import { boardKit } from "@/kit/cells";
import { fixtureSwitch, initialFixture } from "@/kit/fixtures";
import { firstLocale } from "@/words/frame-words";

import { caseGroup, caseGroupOf, caseOnScreen, caseOverBoard, frameCase } from "./cases";
import { textboxOpen } from "./draft";
import { pageParam } from "./pages";
import { axesPost, offeredAxes, schemeText, themedFrames } from "./stage";

export const switchOffer = z.object({
  name: z.string(),
  values: z.array(z.string()).min(1),
  default: z.string(),
  key: z.string().optional(),
});

export type SwitchOffer = z.infer<typeof switchOffer>;

const switchValues = z.record(z.string(), z.string());

export const switchPicksShape = z.object({
  board: switchValues,
  frames: z.record(z.string(), switchValues),
});

export type SwitchPicks = z.infer<typeof switchPicksShape>;

export const frameParam = "f.";

export const casesParam = "cases.";

export const stackView = "stack";

export const themeSwitch: SwitchOffer = {
  name: "theme",
  values: ["light", "dark"],
  default: "light",
};

export const teamLocales = [firstLocale, "vi"];

export const localeSwitch = "locale";

export const docTakesTheme = operation({
  label: "viewer.docTakesTheme",
  input: z.object({ doc: boardDoc, kit: boardKit.nullable(), names: z.array(z.string()) }),
  run: (_, { input: { doc, kit, names } }) => {
    if (names.includes(themeSwitch.name)) return true;

    const look = kit && (doc.app || doc.css !== null) ? `${kit.look}\n${kit.css}` : "";
    return schemeText.test([doc.html, doc.css ?? "", doc.app?.js ?? "", look].join("\n"));
  },
});

export const picksOf = operation({
  label: "viewer.picksOf",
  input: z.string(),
  run: (_, { input }): SwitchPicks => {
    const board: Record<string, string> = {};
    const frames: Record<string, Record<string, string>> = {};
    for (const [key, value] of new URLSearchParams(input)) {
      if (key === pageParam || value === "" || key.startsWith(casesParam)) continue;
      if (!key.startsWith(frameParam)) {
        board[key] = value;
        continue;
      }

      const rest = key.slice(frameParam.length);
      const dot = rest.indexOf(".");
      if (dot <= 0 || dot === rest.length - 1) continue;
      const id = rest.slice(0, dot);
      frames[id] = { ...frames[id], [rest.slice(dot + 1)]: value };
    }
    return { board, frames };
  },
});

export const searchWith = operation({
  label: "viewer.searchWith",
  input: z.object({ search: z.string(), picks: switchPicksShape }),
  run: (_, { input: { search, picks } }) => {
    const params = new URLSearchParams(search);
    for (const key of [...params.keys()]) {
      if (key.startsWith(frameParam)) params.delete(key);
    }

    for (const [name, value] of Object.entries(picks.board)) params.set(name, value);
    for (const [id, own] of Object.entries(picks.frames)) {
      for (const [name, value] of Object.entries(own)) {
        params.set(`${frameParam}${id}.${name}`, value);
      }
    }

    const text = params.toString();
    return text === "" ? "" : `?${text}`;
  },
});

export const addressPicks = resource({
  label: "viewer.addressPicks",
  config: {},
  depends: { picksOf },
  factory: ({ picksOf }) => picksOf.run({ input: location.search }),
});

export const caseFramePicks = operation({
  label: "viewer.caseFramePicks",
  input: z.object({ picks: switchPicksShape, id: z.string(), values: caseValues }),
  run: (_, { input: { picks, id, values } }): SwitchPicks => {
    const own: Record<string, string> =
      values.fixture === null
        ? { ...values.switches }
        : { ...values.switches, [fixtureSwitch]: values.fixture };
    const others = Object.fromEntries(Object.entries(picks.frames).filter(([key]) => key !== id));
    return { ...picks, frames: Object.keys(own).length ? { ...others, [id]: own } : others };
  },
});

export const stacksOf = operation({
  label: "viewer.stacksOf",
  input: z.string(),
  run: (_, { input }) =>
    [...new URLSearchParams(input)].flatMap(([key, value]) => {
      const id = key.startsWith(casesParam) ? key.slice(casesParam.length) : "";
      return id !== "" && value === stackView ? [id] : [];
    }),
});

export const addressStacks = resource({
  label: "viewer.addressStacks",
  config: {},
  depends: { stacksOf },
  factory: ({ stacksOf }) => stacksOf.run({ input: location.search }),
});

export const firstCasePicks = operation({
  label: "viewer.firstCasePicks",
  input: z.object({
    picks: switchPicksShape,
    stacks: z.array(z.string()),
    groups: z.array(caseGroup),
  }),
  depends: { caseFramePicks, caseOnScreen },
  run: (
    { caseFramePicks, caseOnScreen },
    { input: { picks, stacks, groups } },
  ): SwitchPicks | null => {
    const firstCases = groups.flatMap((group) => {
      const { id } = group.source;
      const first = group.cases.at(0);
      const hasOwnValues = picks.frames[id] !== undefined;

      const boardCase = caseOnScreen.run({
        input: { board: picks.board, shown: picks.board, cases: group.cases },
      });
      const opens = first && stacks.includes(id) && !hasOwnValues && boardCase === null;

      return opens ? [{ id, values: { fixture: first.fixture, switches: first.switches } }] : [];
    });
    if (firstCases.length === 0) return null;

    return firstCases.reduce(
      (now, { id, values }) => caseFramePicks.run({ input: { picks: now, id, values } }),
      picks,
    );
  },
});

export const openPicks = resource({
  label: "viewer.openPicks",
  config: {},
  depends: {
    asked: addressPicks({}),
    stacks: addressStacks({}),
    sections: framesApi.board.sections,
    shown: framesApi.board.frames,
    caseGroupOf,
    firstCasePicks,
  },
  factory: ({ asked, stacks, sections, shown, caseGroupOf, firstCasePicks }) => {
    const [picks, stacked] = [asked.get(), stacks.get()];
    if (stacked.length === 0) return null;

    const list = shown.get();
    const groups = sections.get().flatMap((section) => {
      const inPage = list.filter(
        (one) => one.canvas === section.canvas && one.page === section.page,
      );
      const group = caseGroupOf.run({ input: { section, frames: inPage } });
      return group ? [group] : [];
    });
    return firstCasePicks.run({ input: { picks, stacks: stacked, groups } });
  },
});

export const switchPicks = data<SwitchPicks | null>({ label: "viewer.switchPicks", initial: null });

export const firstCasesStored = data<boolean>({ label: "viewer.firstCasesStored", initial: false });

export const picksNow = resource({
  label: "viewer.picksNow",
  config: {},
  depends: { picked: switchPicks, asked: addressPicks({}) },
  factory: ({ picked, asked }) => picked ?? asked.get(),
});

export const picksShown = resource({
  label: "viewer.picksShown",
  config: {},
  depends: { now: picksNow({}), opened: openPicks({}), stored: firstCasesStored },
  factory: ({ now, opened, stored }): SwitchPicks => {
    const [picks, first] = [now.get(), opened.get()];
    return stored || first === null ? picks : { ...picks, frames: first.frames };
  },
});

export const picksInAddress = resource({
  label: "viewer.picksInAddress",
  config: {},
  depends: { now: picksShown({}), searchWith },
  factory: ({ now, searchWith }) => {
    const search = searchWith.run({ input: { search: location.search, picks: now.get() } });
    if (search === location.search) return search;

    const url = new URL(location.href);
    url.search = search;
    history.replaceState(history.state, "", url);
    return search;
  },
});

export const pickBoard = operation({
  label: "viewer.pickBoard",
  input: z.object({ name: z.string(), value: z.string() }),
  depends: { picked: switchPicks.controller, now: picksNow({}), textboxOpen },
  run: ({ picked, now: shown, textboxOpen }, { input: { name, value } }) => {
    if (textboxOpen.run()) return;
    const now = shown.get();
    picked.set({ ...now, board: { ...now.board, [name]: value } });
  },
});

export const pickFrame = operation({
  label: "viewer.pickFrame",
  input: z.object({ id: z.string(), name: z.string(), value: z.string().nullable() }),
  depends: {
    picked: switchPicks.controller,
    stored: firstCasesStored.controller,
    now: picksShown({}),
    textboxOpen,
  },
  run: ({ picked, stored, now: shown, textboxOpen }, { input: { id, name, value } }) => {
    if (textboxOpen.run()) return;
    stored.set(true);

    const now = shown.get();
    const own = Object.fromEntries(
      Object.entries(now.frames[id] ?? {}).filter(([n]) => n !== name),
    );
    const next = value === null ? own : { ...own, [name]: value };
    const frames = Object.fromEntries(Object.entries(now.frames).filter(([key]) => key !== id));

    picked.set({ ...now, frames: Object.keys(next).length ? { ...frames, [id]: next } : frames });
  },
});

export const caseFirstAxes = operation({
  label: "viewer.caseFirstAxes",
  input: z.object({
    own: z.record(z.string(), z.string()).optional(),
    values: caseValues.nullable(),
  }),
  run: (_, { input: { own = {}, values } }) => {
    if (values === null) return null;

    const picked = Object.entries(own).filter(([name]) => name in values.switches);
    const set = { ...values.switches, ...Object.fromEntries(picked) };
    const { [localeSwitch]: locale, ...config } = set;
    const fixture = own[fixtureSwitch] ?? values.fixture;
    if (fixture === null && Object.keys(set).length === 0) return null;

    return {
      ...(locale === undefined ? {} : { locale }),
      ...(fixture === null ? {} : { fixture }),
      config,
    };
  },
});

export const pickCase = operation({
  label: "viewer.pickCase",
  input: z.object({ id: z.string(), values: caseValues }),
  depends: {
    picked: switchPicks.controller,
    stored: firstCasesStored.controller,
    now: picksShown({}),
    caseFramePicks,
    textboxOpen,
  },
  run: ({ picked, stored, now, caseFramePicks, textboxOpen }, { input: { id, values } }) => {
    if (textboxOpen.run()) return;
    stored.set(true);
    picked.set(caseFramePicks.run({ input: { picks: now.get(), id, values } }));
  },
});

export const searchWithStacks = operation({
  label: "viewer.searchWithStacks",
  input: z.object({ search: z.string(), stacks: z.array(z.string()) }),
  run: (_, { input: { search, stacks } }) => {
    const others = [...new URLSearchParams(search)].filter(([key]) => !key.startsWith(casesParam));
    const params = new URLSearchParams(others);
    for (const id of stacks) params.set(`${casesParam}${id}`, stackView);

    const text = params.toString();
    return text === "" ? "" : `?${text}`;
  },
});

export const stackPicks = data<string[] | null>({ label: "viewer.stackPicks", initial: null });

export const stacksNow = resource({
  label: "viewer.stacksNow",
  config: {},
  depends: { picked: stackPicks, asked: addressStacks({}) },
  factory: ({ picked, asked }) => picked ?? asked.get(),
});

export const stacksInAddress = resource({
  label: "viewer.stacksInAddress",
  config: {},
  depends: { now: stacksNow({}), searchWithStacks },
  factory: ({ now, searchWithStacks }) => {
    const search = searchWithStacks.run({ input: { search: location.search, stacks: now.get() } });
    if (search === location.search) return search;

    const url = new URL(location.href);
    url.search = search;
    history.replaceState(history.state, "", url);
    return search;
  },
});

export const pickView = operation({
  label: "viewer.pickView",
  input: z.object({ id: z.string(), view: z.enum(["spread", stackView]) }),
  depends: { picked: stackPicks.controller, now: stacksNow({}), textboxOpen },
  run: ({ picked, now, textboxOpen }, { input: { id, view } }) => {
    if (textboxOpen.run()) return;
    const others = now.get().filter((one) => one !== id);
    picked.set(view === stackView ? [...others, id] : others);
  },
});

export const switchValue = operation({
  label: "viewer.switchValue",
  input: z.object({
    offer: switchOffer,
    board: z.string().optional(),
    own: z.string().optional(),
  }),
  run: (_, { input: { offer, board, own } }) => {
    if (own !== undefined && offer.values.includes(own)) return own;
    if (board !== undefined && offer.values.includes(board)) return board;

    return offer.default;
  },
});

export const frameValue = operation({
  label: "viewer.frameValue",
  input: z.object({ id: z.string(), offer: switchOffer, picks: switchPicksShape }),
  depends: { switchValue },
  run: ({ switchValue }, { input: { id, offer, picks } }) => {
    const [board, own] = [picks.board[offer.name], picks.frames[id]?.[offer.name]];
    return switchValue.run({ input: { offer, board, own } });
  },
});

export const appOffers = operation({
  label: "viewer.appOffers",
  input: axesPost.omit({ easel: true }),
  run: (_, { input: { locales, config, fixtures } }): SwitchOffer[] => {
    const locale = locales.length
      ? [{ name: localeSwitch, values: locales, default: firstLocale }]
      : [];
    const named = fixtures?.length ? [initialFixture, ...fixtures] : [];
    const fixture = named.length
      ? [{ name: fixtureSwitch, values: named, default: initialFixture }]
      : [];
    const tags = Object.entries(config).flatMap(([key, axis]) => {
      const [first] = axis.values;
      if (first === undefined) return [];

      return [{ name: axis.name ?? key, key, values: axis.values, default: axis.default ?? first }];
    });
    return [...locale, ...fixture, ...tags];
  },
});

export const frameOffers = operation({
  label: "viewer.frameOffers",
  input: z.object({
    app: axesPost.omit({ easel: true }).nullable(),
    themed: z.boolean(),
    translated: z.boolean(),
  }),
  depends: { appOffers },
  run: ({ appOffers }, { input: { app, themed, translated } }): SwitchOffer[] => {
    const own = app ? appOffers.run({ input: app }) : [];
    const words =
      !app && translated ? [{ name: localeSwitch, values: teamLocales, default: firstLocale }] : [];
    const theme = themed && !own.some((o) => o.name === themeSwitch.name) ? [themeSwitch] : [];
    return [...words, ...theme, ...own];
  },
});

export const frameState = z.object({
  offer: switchOffer,
  value: z.string(),
  board: z.string(),
  own: z.boolean(),
});

export type FrameState = z.infer<typeof frameState>;

export const statesOf = operation({
  label: "viewer.statesOf",
  input: z.object({ id: z.string(), offers: z.array(switchOffer), picks: switchPicksShape }),
  depends: { switchValue },
  run: ({ switchValue }, { input: { id, offers, picks } }): FrameState[] =>
    offers.map((offer) => {
      const mine = picks.frames[id]?.[offer.name];
      const own = mine !== undefined && offer.values.includes(mine);
      const board = switchValue.run({ input: { offer, board: picks.board[offer.name] } });
      return { offer, board, own, value: own ? mine : board };
    }),
});

export const joinOffers = operation({
  label: "viewer.joinOffers",
  input: z.array(switchOffer),
  run: (_, { input }): SwitchOffer[] => {
    const joined = new Map<string, SwitchOffer>();
    for (const offer of input) {
      const before = joined.get(offer.name);
      const values = [...new Set([...(before?.values ?? []), ...offer.values])];
      joined.set(offer.name, {
        name: offer.name,
        values,
        default: before?.default ?? offer.default,
      });
    }
    return [...joined.values()];
  },
});

export const boardOffers = resource({
  label: "viewer.boardOffers",
  config: {},
  depends: { offered: offeredAxes, themed: themedFrames, appOffers, joinOffers },
  factory: ({ offered, themed, appOffers, joinOffers }) => {
    const apps = Object.values(offered).flatMap((post) => appOffers.run({ input: post }));
    const theme = Object.keys(themed).length ? [themeSwitch] : [];
    return joinOffers.run({ input: [...theme, ...apps] });
  },
});

const switchFrame = tag<string>({ label: "viewer.switchFrame" });

export const teamTranslated = operation({
  label: "viewer.teamTranslated",
  input: boardKit.nullable(),
  run: (_, { input }) => Object.values(input?.texts ?? {}).some((text) => text.vi !== undefined),
});

export const tagNames = operation({
  label: "viewer.tagNames",
  input: axesPost.shape.config.nullable(),
  run: (_, { input }) => Object.values(input ?? {}).flatMap((axis) => axis.name ?? []),
});

export const docOffers = operation({
  label: "viewer.docOffers",
  input: z.object({
    doc: boardDoc,
    kit: boardKit.nullable(),
    post: axesPost.extend({ version: z.number() }).nullable(),
  }),
  depends: { docTakesTheme, frameOffers, teamTranslated, tagNames },
  run: (units, { input: { doc, kit, post } }) => {
    const app = doc.app && post?.version === doc.version ? post : null;
    if (doc.app && !app) return [];

    const names = units.tagNames.run({ input: app ? app.config : null });
    const themed = units.docTakesTheme.run({ input: { doc, kit, names } });
    const translated = units.teamTranslated.run({ input: kit });
    return units.frameOffers.run({ input: { app, themed, translated } });
  },
});

const statesCanvas = tag<string>({ label: "viewer.statesCanvas" });

const dockCanvas = tag<string>({ label: "viewer.dockCanvas" });

export const localeFirst = operation({
  label: "viewer.localeFirst",
  input: z.array(switchOffer),
  run: (_, { input }): SwitchOffer[] => [
    ...input.filter((offer) => offer.name === localeSwitch),
    ...input.filter((offer) => offer.name !== localeSwitch),
  ],
});

export const dockOffers = resource({
  label: "viewer.dockOffers",
  config: { canvas: dockCanvas.required },
  depends: (c) => ({
    board: boardOffers({}),
    kit: framesApi.board.kit.of({ canvas: c.canvas }),
    teamTranslated,
    joinOffers,
    localeFirst,
  }),
  factory: (deps) => {
    const translated = deps.teamTranslated.run({ input: deps.kit.get() ?? null });
    const team = translated
      ? [{ name: localeSwitch, values: teamLocales, default: firstLocale }]
      : [];
    const joined = deps.joinOffers.run({ input: [...team, ...deps.board.get()] });
    return deps.localeFirst.run({ input: joined });
  },
});

export const framePicks = resource({
  label: "viewer.framePicks",
  config: { canvas: statesCanvas.required, id: switchFrame.required },
  depends: (c) => ({
    now: picksShown({}),
    shown: frameCase({ canvas: c.canvas, id: c.id }),
    caseOverBoard,
  }),
  factory: ({ now, shown, caseOverBoard }): SwitchPicks => {
    const [picks, values] = [now.get(), shown.get()];
    if (values === null) return picks;

    return { ...picks, board: caseOverBoard.run({ input: { board: picks.board, values } }) };
  },
});

export const frameStates = resource({
  label: "viewer.frameStates",
  config: { canvas: statesCanvas.required, id: switchFrame.required },
  depends: (c) => ({
    doc: framesApi.board.docs.of({ canvas: c.canvas, id: c.id }),
    kit: framesApi.board.kit.of({ canvas: c.canvas }),
    offered: offeredAxes,
    picks: framePicks({ canvas: c.canvas, id: c.id }),
    docOffers,
    statesOf,
  }),
  factory: (deps, { config: { id } }) => {
    const at = deps.doc.get();
    if (!at) return [];

    const input = { doc: at, kit: deps.kit.get() ?? null, post: deps.offered[id] ?? null };
    const offers = deps.docOffers.run({ input });
    return deps.statesOf.run({ input: { id, offers, picks: deps.picks.get() } });
  },
});
