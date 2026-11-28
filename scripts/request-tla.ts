import { moves } from "@/queue/moves";
import { requestTla } from "@/queue/moves-tla";

const usage = `bun scripts/request-tla.ts [--write]
  (no flag)  change nothing; exit 1 and print a diff when Request.tla is not the text of the move table.
  --write    write the text of the move table (src/queue/moves.ts) to Request.tla.`;

const path = new URL("../docs/statecharts/models/request/Request.tla", import.meta.url).pathname;
const text = requestTla.parse(moves);
const flags = Bun.argv.slice(2);

if (flags.includes("-h") || flags.includes("--help")) {
  console.log(usage);
  process.exit(0);
}

if (flags.some((flag) => flag !== "--write")) {
  console.error(`request-tla: unknown flag ${flags.join(" ")}`);
  console.error(usage);
  process.exit(64);
}

if (flags.includes("--write")) {
  await Bun.write(path, text);
  console.log(`request-tla: wrote ${path}`);
  process.exit(0);
}

if ((await Bun.file(path).text()) === text) {
  console.log("request-tla: ok");
  process.exit(0);
}

const diff = Bun.spawn(["diff", "-u", "--label", "Request.tla", "--label", "moves.ts", path, "-"], {
  stdin: new Blob([text]),
  stdout: "inherit",
});

await diff.exited;

console.error(
  "request-tla: Request.tla differs from the move table. Run: bun scripts/request-tla.ts --write",
);

process.exit(1);
