import { type ComponentType, useId } from "react";

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./site-ui";

export interface Register {
  readonly easel?: true;
}

type Registered<K extends string> = Register extends Record<K, infer V extends string> ? V : string;

export type CaseName = Registered<"cases">;

export type OptionName = Registered<"options">;

type PropsOf<C> = C extends ComponentType<infer P> ? P : never;

type TestName = `${string}#${string}`;

export type BehaviorRule<S extends string = string> = (
  | { must: string }
  | { may: string }
  | { mustNot: string }
) & {
  test?: TestName;
  on?: S;
};

export type BehaviorRecord<C, S extends string> = {
  item: C;
  states: Record<S, { args: PropsOf<C>; note?: string }>;
  moves?: ReadonlyArray<{ from: NoInfer<S>; to: NoInfer<S>; by: string }>;
  hidden?: readonly string[];
  rules?: readonly BehaviorRule<NoInfer<S>>[];
};

type AnyRecord = {
  item: unknown;
  states: Record<string, { args: unknown; note?: string }>;
  moves?: ReadonlyArray<{ from: string; to: string; by: string }>;
  hidden?: readonly string[];
  rules?: readonly BehaviorRule[];
};

type StateName<R> = R extends { states: infer T } ? keyof T & string : never;

type FrameSize = { width?: number; height?: number; option?: OptionName; title?: string };

export type RouteFrameProps = FrameSize & {
  route: string;
  case: CaseName;
  item?: never;
  of?: never;
};

export type ItemFrameProps<P> = FrameSize & {
  item: ComponentType<P>;
  args: NoInfer<P>;
  route?: never;
  of?: never;
};

export type StateFrameProps<R> = FrameSize & {
  of: R;
  state: StateName<R>;
  route?: never;
  item?: never;
};

const itemSource = "easelItem";

const finding = "easel-finding font-mono text-sm text-amber-400";

function FrameBox({
  src,
  title,
  note,
  width,
  height,
}: {
  src: string;
  title: string;
  note?: string;
  width: number;
  height: number;
}) {
  return (
    <figure
      data-slot="frame"
      className="easel-frame m-0 flex flex-col gap-2"
      style={{ width, margin: 0 }}
    >
      <figcaption className="flex min-w-0 flex-col gap-0.5 text-xs">
        <span className="truncate font-medium text-foreground">{title}</span>
        {note === undefined ? null : (
          <span className="easel-note text-muted-foreground">
            <span className="sr-only"> · </span>
            {note}
          </span>
        )}
      </figcaption>
      <div
        data-slot="frame-shell"
        className="relative overflow-hidden rounded-lg border bg-muted shadow-sm"
        style={{ width, height }}
      >
        <iframe
          title={title}
          data-easel-src={src}
          width={width}
          height={height}
          className="pointer-events-none relative block bg-white opacity-0 data-easel-painted:opacity-100 data-easel-wanted:data-easel-painted:pointer-events-auto"
        />
      </div>
    </figure>
  );
}

function RouteFrame({
  route,
  case: name,
  option,
  width = 1440,
  height = 900,
  title,
}: RouteFrameProps) {
  const query = new URLSearchParams({
    "easel-case": name,
    ...(option === undefined ? {} : { option }),
  });
  const src = `${route}${route.includes("?") ? "&" : "?"}${query.toString()}`;

  return (
    <FrameBox
      src={src}
      title={title ?? `${name}${option === undefined ? "" : ` · ${option}`} at ${width}`}
      width={width}
      height={height}
    />
  );
}

type ArgsProps = FrameSize & { args: unknown; state?: string; note?: string };

function NoSource({ item }: { item: unknown }) {
  const label = typeof item === "function" && item.name !== "" ? item.name : "an item";

  return (
    <p className={finding}>
      {`easel/frame-item ${label} has no source: import it from a file of src/ui`}
    </p>
  );
}

function SourceFrame({
  source,
  args,
  state,
  note,
  option,
  width = 320,
  height = 200,
  title,
}: ArgsProps & { source: string }) {
  const query = new URLSearchParams({
    item: source,
    args: JSON.stringify(args),
    ...(option === undefined ? {} : { option }),
  });
  const name = source.slice(source.lastIndexOf("#") + 1);
  const shown = state === undefined ? name : `${name} · ${state}`;

  return (
    <FrameBox
      src={`/_easel/item?${query.toString()}`}
      title={title ?? `${shown} at ${width}`}
      note={note}
      width={width}
      height={height}
    />
  );
}

function ArgsFrame({ item, ...rest }: ArgsProps & { item: unknown }) {
  const source: unknown = typeof item === "function" ? Reflect.get(item, itemSource) : undefined;

  return typeof source === "string" ? (
    <SourceFrame source={source} {...rest} />
  ) : (
    <NoSource item={item} />
  );
}

function StateFrame({ of, state, ...size }: FrameSize & { of: AnyRecord; state: string }) {
  const shown = of.states[state];
  if (shown === undefined) {
    return <p className={finding}>{`easel/frame-state the record has no state ${state}`}</p>;
  }

  return <ArgsFrame item={of.item} args={shown.args} state={state} note={shown.note} {...size} />;
}

export function Frame<P, R extends AnyRecord>(
  props: RouteFrameProps | ItemFrameProps<P> | StateFrameProps<R>,
) {
  if (props.route !== undefined) {
    return <RouteFrame {...props} />;
  }

  return props.item === undefined ? <StateFrame {...props} /> : <ArgsFrame {...props} />;
}

export type CompareRow = { name: string; route: string; case: CaseName };

export type CompareColumn = "src" | OptionName | { given: string };

type CompareCellProps = {
  row: string;
  rows: readonly CompareRow[] | AnyRecord;
  column: CompareColumn;
  width: number;
  height: number;
};

function CompareCell({ row, rows, column, width, height }: CompareCellProps) {
  if (typeof column !== "string") {
    const query = new URLSearchParams({ name: column.given, state: row });
    const title = `${row} · given ${column.given}`;
    return (
      <FrameBox
        src={`/_easel/given?${query.toString()}`}
        title={title}
        width={width}
        height={height}
      />
    );
  }

  const option = column === "src" ? undefined : column;
  const size = { option, width, height, title: `${row} · ${column}` };
  if ("states" in rows) {
    return <StateFrame of={rows} state={row} {...size} />;
  }

  const route = rows.find((one) => one.name === row);
  return route === undefined ? null : (
    <RouteFrame route={route.route} case={route.case} {...size} />
  );
}

const verdictPinLook = [
  "absolute top-1 right-1 z-10 flex size-6 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground shadow ring-2 ring-background after:content-['?']",
  "group-has-[[data-easel-shown=ok]]:bg-emerald-500 group-has-[[data-easel-shown=ok]]:text-white group-has-[[data-easel-shown=ok]]:after:content-['✓']",
  "group-has-[[data-easel-shown=wrong]]:bg-destructive group-has-[[data-easel-shown=wrong]]:text-white group-has-[[data-easel-shown=wrong]]:after:content-['✗']",
  "group-has-[[data-easel-shown^=read]]:bg-amber-500 group-has-[[data-easel-shown^=read]]:text-white group-has-[[data-easel-shown^=read]]:after:content-['↻']",
].join(" ");

function VerdictPart({ state }: { state: string }) {
  return (
    <div className="easel-verdict-part flex flex-col items-start gap-2">
      <span className="text-sm font-medium">{state}</span>
      <Badge
        variant="outline"
        className="text-muted-foreground data-[easel-shown=ok]:border-transparent data-[easel-shown=ok]:bg-emerald-500/15 data-[easel-shown=ok]:text-emerald-400 data-[easel-shown=wrong]:border-transparent data-[easel-shown=wrong]:bg-destructive/15 data-[easel-shown=wrong]:text-destructive"
      >
        <output data-easel-verdict={state}>not read</output>
      </Badge>
      <div className="flex gap-2">
        {(["ok", "wrong"] as const).map((value) => (
          <Button
            key={value}
            variant="outline"
            size="sm"
            onClick={(event) =>
              event.currentTarget.dispatchEvent(
                new CustomEvent("easel:verdict", { detail: { state, value }, bubbles: true }),
              )
            }
          >
            {value}
          </Button>
        ))}
      </div>
    </div>
  );
}

export function Compare({
  rows,
  columns,
  width = 480,
  height = 300,
}: {
  rows: readonly CompareRow[] | AnyRecord;
  columns: readonly CompareColumn[];
  width?: number;
  height?: number;
}) {
  const names = "states" in rows ? Object.keys(rows.states) : rows.map((row) => row.name);
  const labels = columns.map((column) =>
    typeof column === "string" ? column : `given ${column.given}`,
  );

  return (
    <Card className="w-fit max-w-full py-0">
      <Table className="easel-compare w-auto">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead scope="col">state</TableHead>
            {labels.map((label) => (
              <TableHead key={label} scope="col">
                {label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {names.map((name) => (
            <TableRow key={name} data-easel-state={name} className="group hover:bg-transparent">
              <TableHead scope="row" className="h-auto p-3 align-top">
                <VerdictPart state={name} />
              </TableHead>
              {columns.map((column, at) => (
                <TableCell
                  key={labels[at]}
                  data-easel-state-frame={column === "src" ? name : undefined}
                  className="relative"
                >
                  {column === "src" ? (
                    <span data-easel-pin="verdict" aria-hidden="true" className={verdictPinLook} />
                  ) : null}
                  <CompareCell
                    row={name}
                    rows={rows}
                    column={column}
                    width={width}
                    height={height}
                  />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

type RuleWord = "must" | "may" | "must not";

type NumberedRule = { rule: BehaviorRule; number: number; word: RuleWord };

const ruleBadge = { must: "secondary", may: "outline", "must not": "destructive" } as const;

const pinTone = {
  must: "bg-primary text-primary-foreground",
  may: "bg-secondary text-secondary-foreground",
  "must not": "bg-destructive text-white",
};

function RulePin({ number, word }: { number: number; word: RuleWord }) {
  return (
    <span
      data-easel-pin="rule"
      className={`relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold shadow ring-2 ring-background ${pinTone[word]}`}
    >
      {number}
    </span>
  );
}

function RuleLine({ rule, number, word }: NumberedRule) {
  const text = "must" in rule ? rule.must : "may" in rule ? rule.may : rule.mustNot;

  return (
    <li className="flex items-start gap-2">
      <RulePin number={number} word={word} />
      <span className="sr-only"> </span>
      <Badge variant={ruleBadge[word]} className="mt-0.5">
        {word}
      </Badge>
      <span>
        <span className="sr-only">: </span>
        {text}
        {rule.test === undefined ? null : (
          <span className="block font-mono text-xs text-muted-foreground/80">
            <span className="sr-only"> (test: </span>
            {rule.test}
            <span className="sr-only">)</span>
          </span>
        )}
      </span>
    </li>
  );
}

function BehaviorList({ name, items }: { name: string; items: readonly string[] }) {
  return (
    <section aria-label={name}>
      <Card className="h-full">
        <CardHeader>
          <CardTitle className="text-sm capitalize">{name}</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          {items.length === 0 ? (
            <p>none</p>
          ) : (
            <ul className="flex list-disc flex-col gap-1.5 pl-4">
              {items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

const drawPad = 24;

const captionHeight = 48;

const columnGap = 192;

const rowGap = 72;

const laneGap = 20;

const loopRoom = 160;

type Way = "forward" | "back" | "self";

type Box = { x: number; y: number; width: number; height: number };

type DrawnMove = { from: Box; to: Box; by: string; way: Way; move: string; lane: number };

function MoveArrow({ from, to, by, way, move, lane, marker }: DrawnMove & { marker: string }) {
  const right = from.x + from.width;
  const fromMid = from.y + from.height / 2;
  const toMid = to.y + to.height / 2;
  const bend = columnGap / 2;
  const fromFoot = from.x + from.width / 2;
  const toFoot = to.x + to.width / 2;
  const fromBottom = from.y + from.height;
  const toBottom = to.y + to.height;
  const loopTop = fromBottom - 30;
  const loopBottom = fromBottom - 10;

  const shapes = {
    forward: {
      d: `M ${right} ${fromMid} C ${right + bend} ${fromMid}, ${to.x - bend} ${toMid}, ${to.x} ${toMid}`,
      x: (right + to.x) / 2,
      y: (fromMid + toMid) / 2 - 8,
    },
    back: {
      d: `M ${fromFoot} ${fromBottom} C ${fromFoot} ${lane}, ${toFoot} ${lane}, ${toFoot} ${toBottom}`,
      x: (fromFoot + toFoot) / 2,
      y: (fromBottom + toBottom) / 8 + (lane * 3) / 4 + 14,
    },
    self: {
      d: `M ${right} ${loopTop} C ${right + 48} ${loopTop}, ${right + 48} ${loopBottom}, ${right} ${loopBottom}`,
      x: right + 44,
      y: (loopTop + loopBottom) / 2 + 4,
    },
  };
  const shape = { ...shapes[way], anchor: way === "self" ? "start" : "middle" } as const;

  return (
    <g data-easel-move={move} data-easel-way={way}>
      <path
        d={shape.d}
        fill="none"
        strokeWidth={1.5}
        markerEnd={`url(#${marker})`}
        className="stroke-muted-foreground"
      />
      <text
        x={shape.x}
        y={shape.y}
        textAnchor={shape.anchor}
        strokeWidth={4}
        className="fill-muted-foreground stroke-background text-xs [paint-order:stroke]"
      >
        {by}
      </text>
    </g>
  );
}

function BehaviorDrawing({
  of,
  rules,
  width,
  height,
}: {
  of: AnyRecord;
  rules: readonly NumberedRule[];
  width: number;
  height: number;
}) {
  const marker = `easel-arrow-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const states = Object.keys(of.states);
  const moves = of.moves ?? [];
  const depth = new Map(states.slice(0, 1).map((state): [string, number] => [state, 0]));

  states.forEach(() => {
    const known = new Map(depth);
    moves.forEach((move) => {
      const from = known.get(move.from);
      if (from !== undefined && !depth.has(move.to)) depth.set(move.to, from + 1);
    });
  });

  const last = Math.max(-1, ...depth.values());
  states
    .filter((state) => !depth.has(state))
    .forEach((state, at) => depth.set(state, last + 1 + at));

  const boxes = new Map(
    states.map((state): [string, Box] => {
      const column = depth.get(state) ?? 0;
      const row = states.filter((other) => depth.get(other) === column).indexOf(state);
      const x = drawPad + column * (width + columnGap);
      const y = drawPad + captionHeight + row * (height + captionHeight + rowGap);
      return [state, { x, y, width, height }];
    }),
  );

  const placed = [...boxes.values()];
  const bottom = Math.max(0, ...placed.map((box) => box.y + box.height));
  const ways = moves.map((move): Way => {
    const step = (depth.get(move.to) ?? 0) - (depth.get(move.from) ?? 0);

    return move.from === move.to ? "self" : step > 0 ? "forward" : "back";
  });
  const backs = ways.filter((way) => way === "back").length;

  const drawn = moves.flatMap((move, at): DrawnMove[] => {
    const from = boxes.get(move.from);
    const to = boxes.get(move.to);
    const way = ways[at] ?? "forward";
    const lane = bottom + 32 + ways.slice(0, at).filter((one) => one === "back").length * laneGap;
    const name = `${move.from} ${move.to}`;

    return from === undefined || to === undefined
      ? []
      : [{ from, to, way, lane, by: move.by, move: name }];
  });

  const room = ways.includes("self") ? loopRoom : drawPad;
  const size = {
    width: Math.max(0, ...placed.map((box) => box.x + box.width)) + room,
    height: bottom + (backs === 0 ? drawPad : 48 + backs * laneGap),
  };

  return (
    <section aria-label="states" className="flex flex-col gap-3">
      <div data-easel-pins="all" className="flex min-h-6 items-center gap-1.5">
        {rules
          .filter(({ rule }) => rule.on === undefined)
          .map(({ number, word }) => (
            <RulePin key={number} number={number} word={word} />
          ))}
        {rules.some(({ rule }) => rule.on === undefined) ? (
          <span className="text-xs text-muted-foreground">on each state</span>
        ) : null}
      </div>
      <div style={{ ...size, position: "relative" }}>
        <svg
          aria-hidden="true"
          width={size.width}
          height={size.height}
          className="pointer-events-none overflow-visible"
          style={{ position: "absolute", left: 0, top: 0 }}
        >
          <defs>
            <marker
              id={marker}
              viewBox="0 0 10 10"
              refX={9}
              refY={5}
              markerWidth={8}
              markerHeight={8}
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" className="fill-muted-foreground" />
            </marker>
          </defs>
          {drawn.map((move) => (
            <MoveArrow key={`${move.move} ${move.by}`} marker={marker} {...move} />
          ))}
        </svg>
        {states.map((state) => {
          const box = boxes.get(state);
          return box === undefined ? null : (
            <div
              key={state}
              data-easel-node={state}
              style={{
                position: "absolute",
                display: "flex",
                flexDirection: "column",
                justifyContent: "flex-end",
                left: box.x,
                top: box.y - captionHeight,
                height: box.height + captionHeight,
              }}
            >
              <StateFrame of={of} state={state} width={width} height={height} />
              <div
                className="flex gap-1"
                style={{ position: "absolute", right: -12, top: captionHeight - 12 }}
              >
                {rules
                  .filter(({ rule }) => rule.on === state)
                  .map(({ number, word }) => (
                    <RulePin key={number} number={number} word={word} />
                  ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function Behavior<R extends AnyRecord>({
  of,
  width = 320,
  height = 200,
}: {
  of: R;
  width?: number;
  height?: number;
}) {
  const moves = (of.moves ?? []).map((move) => `${move.from} → ${move.to}: ${move.by}`);
  const rules = (of.rules ?? []).map((rule, at): NumberedRule => ({
    rule,
    number: at + 1,
    word: "must" in rule ? "must" : "may" in rule ? "may" : "must not",
  }));

  return (
    <div className="easel-behavior flex flex-col gap-6">
      <BehaviorDrawing of={of} rules={rules} width={width} height={height} />
      <div className="sr-only">
        <BehaviorList name="moves" items={moves} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <BehaviorList name="hidden" items={of.hidden ?? []} />
        <section aria-label="rules">
          <Card className="h-full">
            <CardHeader>
              <CardTitle className="text-sm capitalize">rules</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              {rules.length === 0 ? (
                <p>none</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {rules.map((rule) => (
                    <RuleLine key={rule.number} {...rule} />
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}
