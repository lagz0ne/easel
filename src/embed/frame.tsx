import type { ComponentType } from "react";

export interface Register {
  readonly easel?: true;
}

type Registered<K extends string> = Register extends Record<K, infer V extends string> ? V : string;

export type CaseName = Registered<"cases">;

export type OptionName = Registered<"options">;

type FrameSize = { width?: number; height?: number; option?: OptionName; title?: string };

export type RouteFrameProps = FrameSize & { route: string; case: CaseName; item?: never };

export type ItemFrameProps<P> = FrameSize & {
  item: ComponentType<P>;
  args: NoInfer<P>;
  route?: never;
};

const itemSource = "easelItem";

function FrameBox({
  src,
  title,
  width,
  height,
}: {
  src: string;
  title: string;
  width: number;
  height: number;
}) {
  return (
    <figure className="easel-frame" style={{ margin: 0, width }}>
      <figcaption style={{ font: "12px system-ui, sans-serif", color: "#9a9a9a" }}>
        {title}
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

function ItemFrame<P>({ item, args, option, width = 320, height = 200, title }: ItemFrameProps<P>) {
  const source: unknown = Reflect.get(item, itemSource);
  if (typeof source !== "string") {
    return (
      <p className="easel-finding">
        {`easel/frame-item ${item.name || "an item"} has no source: import it from a file of src/ui`}
      </p>
    );
  }

  const query = new URLSearchParams({
    item: source,
    args: JSON.stringify(args),
    ...(option === undefined ? {} : { option }),
  });
  const name = source.slice(source.lastIndexOf("#") + 1);

  return (
    <FrameBox
      src={`/_easel/item?${query.toString()}`}
      title={title ?? `${name} at ${width}`}
      width={width}
      height={height}
    />
  );
}

export function Frame<P>(props: RouteFrameProps | ItemFrameProps<P>) {
  return props.route === undefined ? <ItemFrame {...props} /> : <RouteFrame {...props} />;
}
