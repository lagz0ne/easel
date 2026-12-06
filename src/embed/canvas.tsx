import type { Scope } from "@tinkered/core";

import type { Annotation } from "./annotations";
import { frameWatch } from "./frames";
import type { Case, Viewport } from "./layers";

export type ShownCase = Case & { name: string };

const defaultViewports: readonly Viewport[] = ["1440x900", "390x844"];

const frameHeight = 420;

const canvasStyle = `
.easel-canvas { margin: 0; padding: 24px; min-height: 100vh; box-sizing: border-box; background: #121212; color: #e8e8e8; font: 14px/1.4 system-ui, sans-serif; }
.easel-canvas h1 { margin: 0 0 24px; font-size: 16px; font-weight: 600; }
.easel-case { margin: 0 0 40px; }
.easel-case h2 { margin: 0 0 12px; font-size: 14px; font-weight: 600; }
.easel-case h2 small { margin-left: 8px; color: #9a9a9a; font-weight: 400; }
.easel-frames { display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start; }
.easel-frame { margin: 0; overflow: hidden; }
.easel-frame figcaption { height: 20px; color: #9a9a9a; font-size: 12px; }
.easel-notes { margin: 0 0 32px; padding: 0 0 0 20px; color: #c8c8c8; }
.easel-notes li { margin: 0 0 4px; }
.easel-notes code { color: #f59e0b; }
.easel-frame iframe { display: block; border: 0; outline: 1px solid #2a2a2a; background: #fff; transform-origin: 0 0; }
`;

export function EaselFrame({ shown, viewport }: { shown: ShownCase; viewport: Viewport }) {
  const [width = 1440, height = 900] = viewport.split("x").map(Number);
  const scale = frameHeight / height;
  const join = shown.route.includes("?") ? "&" : "?";
  const src = `${shown.route}${join}easel-case=${encodeURIComponent(shown.name)}`;

  return (
    <figure
      className="easel-frame"
      data-viewport={viewport}
      style={{ width: Math.ceil(width * scale) + 2, height: frameHeight + 22 }}
    >
      <figcaption>{viewport}</figcaption>
      <iframe
        title={`${shown.name} at ${viewport}`}
        data-easel-src={src}
        width={width}
        height={height}
        style={{ transform: `scale(${scale})` }}
      />
    </figure>
  );
}

export function EaselCanvas({
  cases,
  annotations = [],
  scope,
}: {
  cases: readonly ShownCase[];
  annotations?: readonly Annotation[];
  scope: Pick<Scope.Handle, "run">;
}) {
  return (
    <main
      className="easel-canvas"
      ref={(canvas) => {
        if (canvas !== null) void scope.run(frameWatch, { input: canvas });
      }}
    >
      <style>{canvasStyle}</style>
      <h1>easel: {cases.length} cases</h1>
      {annotations.length > 0 ? (
        <ol className="easel-notes" aria-label="annotations">
          {annotations.map((note, place) => (
            <li key={`${String(place)} ${note.id}`}>
              <code>{note.id}</code> {note.view}: {note.text}
            </li>
          ))}
        </ol>
      ) : null}
      {cases.length === 0 ? (
        <p>No case in design/cases. Add one, as design/cases/home.ts.</p>
      ) : null}
      {cases.map((shown) => (
        <section key={shown.name} className="easel-case" aria-label={shown.name}>
          <h2>
            {shown.name}
            <small>{shown.route}</small>
          </h2>
          <div className="easel-frames">
            {(shown.widths ?? defaultViewports).map((viewport) => (
              <EaselFrame key={viewport} shown={shown} viewport={viewport} />
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
