import type { ComponentType } from "react";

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

export type BehaviorRule = ({ must: string } | { may: string } | { mustNot: string }) & {
  test?: TestName;
};

export type BehaviorRecord<C, S extends string> = {
  item: C;
  states: Record<S, { args: PropsOf<C>; note?: string }>;
  moves?: ReadonlyArray<{ from: NoInfer<S>; to: NoInfer<S>; by: string }>;
  hidden?: readonly string[];
  rules?: readonly BehaviorRule[];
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
    <figure data-slot="frame" className="easel-frame m-0 flex flex-col gap-2" style={{ width }}>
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
            <TableRow key={name} data-easel-state={name} className="hover:bg-transparent">
              <TableHead scope="row" className="h-auto p-3 align-top">
                <VerdictPart state={name} />
              </TableHead>
              {columns.map((column, at) => (
                <TableCell
                  key={labels[at]}
                  data-easel-state-frame={column === "src" ? name : undefined}
                >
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

function RuleLine({ rule }: { rule: BehaviorRule }) {
  const [word, text] =
    "must" in rule
      ? ["must", rule.must]
      : "may" in rule
        ? ["may", rule.may]
        : ["must not", rule.mustNot];

  const variant = word === "must" ? "secondary" : word === "may" ? "outline" : "destructive";

  return (
    <li className="flex items-start gap-2">
      <Badge variant={variant} className="mt-0.5">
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

export function Behavior<R extends AnyRecord>({
  of,
  width,
  height,
}: {
  of: R;
  width?: number;
  height?: number;
}) {
  const moves = (of.moves ?? []).map((move) => `${move.from} → ${move.to}: ${move.by}`);
  const rules = of.rules ?? [];

  return (
    <div className="easel-behavior flex flex-col gap-6">
      <section aria-label="states" className="flex flex-wrap gap-6">
        {Object.keys(of.states).map((state) => (
          <StateFrame key={state} of={of} state={state} width={width} height={height} />
        ))}
      </section>
      <div className="grid gap-4 lg:grid-cols-3">
        <BehaviorList name="moves" items={moves} />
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
                  {rules.map((rule, at) => (
                    <RuleLine key={at} rule={rule} />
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
