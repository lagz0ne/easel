import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { operation } from "@tinkered/core";
import { compile } from "tailwindcss";
import { z } from "zod";

export const siteTheme = `@import "tailwindcss";

@theme inline {
  --radius-sm: calc(var(--radius) - 4px);
  --radius-md: calc(var(--radius) - 2px);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) + 4px);
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --color-sidebar: var(--sidebar);
  --color-sidebar-foreground: var(--sidebar-foreground);
  --color-sidebar-accent: var(--sidebar-accent);
  --color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
  --color-sidebar-border: var(--sidebar-border);
  --color-sidebar-ring: var(--sidebar-ring);
}

:root {
  color-scheme: dark;
  --radius: 0.625rem;
  --background: oklch(0.145 0 0);
  --foreground: oklch(0.985 0 0);
  --card: oklch(0.205 0 0);
  --card-foreground: oklch(0.985 0 0);
  --primary: oklch(0.922 0 0);
  --primary-foreground: oklch(0.205 0 0);
  --secondary: oklch(0.269 0 0);
  --secondary-foreground: oklch(0.985 0 0);
  --muted: oklch(0.269 0 0);
  --muted-foreground: oklch(0.708 0 0);
  --accent: oklch(0.269 0 0);
  --accent-foreground: oklch(0.985 0 0);
  --destructive: oklch(0.704 0.191 22.216);
  --border: oklch(1 0 0 / 10%);
  --input: oklch(1 0 0 / 15%);
  --ring: oklch(0.556 0 0);
  --sidebar: oklch(0.205 0 0);
  --sidebar-foreground: oklch(0.985 0 0);
  --sidebar-accent: oklch(0.269 0 0);
  --sidebar-accent-foreground: oklch(0.985 0 0);
  --sidebar-border: oklch(1 0 0 / 10%);
  --sidebar-ring: oklch(0.556 0 0);
}

@layer base {
  * {
    @apply border-border outline-ring/50;
  }
  html,
  body {
    @apply bg-background text-foreground antialiased;
  }
}
`;

export const siteParts = ["site.tsx", "site-ui.tsx", "frame.tsx"] as const;

export const siteCssMake = operation({
  label: "embed.siteCssMake",
  input: z.object({ sources: z.array(z.string()) }),
  run: async (_, { input: { sources } }) => {
    const tailwind = dirname(fileURLToPath(import.meta.resolve("tailwindcss/package.json")));
    const compiler = await compile(siteTheme, {
      base: tailwind,
      loadStylesheet: async (id, base) => {
        const path = id === "tailwindcss" ? join(tailwind, "index.css") : resolve(base, id);
        return { path, base: dirname(path), content: await readFile(path, "utf8") };
      },
    });
    const candidates = [...new Set(sources.join("\n").split(/[\s"`{}]+/))].sort();
    return compiler.build(candidates);
  },
});

export const siteCssModule = operation({
  label: "embed.siteCssModule",
  input: z.string(),
  run: (_, { input: css }) => `export const siteCss = ${JSON.stringify(css)};\n`,
});

export const siteCssSources = operation({
  label: "embed.siteCssSources",
  input: z.string(),
  run: (_, { input: dir }) =>
    Promise.all(siteParts.map((name) => readFile(join(dir, name), "utf8"))),
});
