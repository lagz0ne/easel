import type { ComponentType } from "react";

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
    <figure className="easel-frame" style={{ margin: 0, width }}>
      <figcaption style={{ font: "12px system-ui, sans-serif", color: "#9a9a9a" }}>
        {title}
        {note === undefined ? null : <span className="easel-note">{` · ${note}`}</span>}
      </figcaption>
      <iframe
        title={title}
        data-easel-src={src}
        width={width}
        height={height}
        style={{ display: "block", border: 0, outline: "1px solid #2a2a2a", background: "#fff" }}
      />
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
    <p className="easel-finding">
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
    return <p className="easel-finding">{`easel/frame-state the record has no state ${state}`}</p>;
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

function RuleLine({ rule }: { rule: BehaviorRule }) {
  const [word, text] =
    "must" in rule
      ? ["must", rule.must]
      : "may" in rule
        ? ["may", rule.may]
        : ["must not", rule.mustNot];

  return <li>{`${word}: ${text}${rule.test === undefined ? "" : ` (test: ${rule.test})`}`}</li>;
}

function BehaviorList({ name, items }: { name: string; items: readonly string[] }) {
  return (
    <section aria-label={name}>
      <h3>{name}</h3>
      {items.length === 0 ? (
        <p>none</p>
      ) : (
        <ul>
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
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
    <div className="easel-behavior">
      <section aria-label="states" style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
        {Object.keys(of.states).map((state) => (
          <StateFrame key={state} of={of} state={state} width={width} height={height} />
        ))}
      </section>
      <BehaviorList name="moves" items={moves} />
      <BehaviorList name="hidden" items={of.hidden ?? []} />
      <section aria-label="rules">
        <h3>rules</h3>
        {rules.length === 0 ? (
          <p>none</p>
        ) : (
          <ul>
            {rules.map((rule, at) => (
              <RuleLine key={at} rule={rule} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
