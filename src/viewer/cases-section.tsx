import { resource, tag } from "@tinkered/core";
import { useData, useRun } from "@tinkered/react";

import { caseStacks } from "./case-group";
import { doneStates, requestStates } from "./follow";
import { pickCase } from "./switches";

const sectionCanvas = tag<string>({ label: "viewer.sectionCanvas" });

const sectionPage = tag<string>({ label: "viewer.sectionPage" });

const sectionSource = tag<string>({ label: "viewer.sectionSource" });

export const casesSection = resource({
  label: "viewer.casesSection",
  config: {
    canvas: sectionCanvas.required,
    page: sectionPage.required,
    id: sectionSource.required,
  },
  depends: (c) => ({
    groups: caseStacks({ canvas: c.canvas, page: c.page }),
    views: requestStates({ canvas: c.canvas }),
  }),
  factory: ({ groups, views }, { config: { id } }) => {
    const group = groups.get().find((one) => one.stacked && one.source.id === id);
    if (!group) return null;

    const open = views.get().flatMap((v) => (doneStates.includes(v.shown) ? [] : [v.r.frameId]));
    const rows = group.cases.map((one, at) => {
      const count = open.filter((frameId) => frameId === one.id).length;

      const fixture = one.fixture === null ? [] : [`fixture ${one.fixture}`];
      const switches = Object.entries(one.switches).map(([name, value]) => `${name} ${value}`);
      const all = [...fixture, ...switches];
      const values = all.length ? all.join(" · ") : "the board values";

      const requests = count === 1 ? "1 open request" : `${count} open requests`;
      const marked = group.onScreen?.n === at + 1;
      return { ...one, count, values, marked, label: `${one.name}, ${requests}` };
    });

    const total = rows.reduce((sum, row) => sum + row.count, 0);
    return { rows, total: total === 1 ? "1 open request" : `${total} open requests` };
  },
});

const rowLook = {
  display: "flex",
  alignItems: "center",
  gap: "var(--e-2)",
  width: "100%",
  boxSizing: "border-box",
  padding: "var(--e-1) var(--e-2)",
  borderRadius: "var(--e-radius)",
  font: "inherit",
  textAlign: "left",
  cursor: "pointer",
  color: "var(--e-text)",
} as const;

const markedRow = {
  ...rowLook,
  border: "1px solid var(--e-accent)",
  background: "var(--e-accent-bg)",
};

const freeRow = {
  ...rowLook,
  border: "1px solid transparent",
  background: "transparent",
};

const nameLook = {
  display: "flex",
  alignItems: "center",
  gap: "var(--e-1)",
  minWidth: 0,
  fontWeight: "var(--e-w-medium)",
} as const;

const valuesLook = {
  marginLeft: "auto",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  color: "var(--e-muted)",
  fontSize: "var(--e-size-1)",
} as const;

const headLook = {
  margin: 0,
  fontSize: "var(--e-size-1)",
  fontWeight: "var(--e-w-medium)",
  color: "var(--e-muted)",
  textTransform: "uppercase",
  letterSpacing: "0.04em",
} as const;

export function CasesSection({ canvas, page, id }: { canvas: string; page: string; id: string }) {
  const section = useData(casesSection({ canvas, page, id }));
  const pick = useRun(pickCase);
  if (!section) return null;

  return (
    <section
      aria-label="Cases"
      style={{
        display: "grid",
        gap: 2,
        padding: "var(--e-3) var(--e-4)",
        borderBottom: "1px solid var(--e-line)",
      }}
    >
      <header
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: "var(--e-2)",
          marginBottom: "var(--e-1)",
        }}
      >
        <h3 style={headLook}>Cases · {section.rows.length}</h3>
        <span style={headLook}>{section.total}</span>
      </header>
      {section.rows.map((one) => (
        <button
          key={one.id}
          type="button"
          aria-pressed={one.marked}
          aria-label={one.label}
          style={one.marked ? markedRow : freeRow}
          onClick={() =>
            pick.run({ input: { id, values: { fixture: one.fixture, switches: one.switches } } })
          }
        >
          <span style={nameLook}>
            <span>{one.name}</span>
            {one.count > 0 ? <span className="e-count">{one.count}</span> : null}
          </span>
          <span style={valuesLook}>{one.values}</span>
        </button>
      ))}
    </section>
  );
}
