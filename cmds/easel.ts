import { join } from "node:path";
import { parseArgs } from "node:util";

import { run } from "@tinkered/bun";
import { ws } from "@tinkered/bun/client";
import { createScope } from "@tinkered/core";
import { z } from "zod";

import { defineMain } from "~/base/main";

import { access } from "@/access";
import { cli, command } from "@/cli";
import type { Command } from "@/cli";
import { designHome } from "@/cli/design";
import { pictureFetch, stdinText } from "@/cli/frames";
import { hostsAt } from "@/cli/hosts";
import { browserOpener } from "@/cli/open";
import { since } from "@/cli/ops";
import { stageRunner, stageTinker } from "@/cli/stage";
import { frames } from "@/frames";
import { kit } from "@/kit";
import { mcpLink } from "@/mcp/server";
import { ops } from "@/ops";
import { parts } from "@/parts";
import { queue } from "@/queue";
import { stage } from "@/stage";
import { words } from "@/words";

const help = `easel: the canvas CLI. Every command takes --json (one JSON value per line) and --server <url>.

  easel serve                                      start the server (PORT, PUBLIC_ORIGIN, EASEL_AUTH, EASEL_DB, EASEL_PROJECT)
  easel login <server> --name <name> [--no-wait]   ask an owner to approve a new user; prints the code at once
  easel login <server> --name <name> --setup <code>  become the first owner with the server's setup code
  easel login <server> --name <name> --print-token  keep nothing; when approved, print the token one time
                                                   on stdout, for the secret EASEL_TOKEN of a run
  easel login --resume                             wait again for the login that waits
  easel whoami                                     the name, the role and the server
  easel logout                                     end this user on the server, then forget its token
  easel mcp                                        serve each command as an MCP tool on stdio, with this
                                                   user's token: \`claude mcp add easel -- easel mcp\`
  easel users                                      the users, the codes that wait, the browser sessions (owner)
  easel users add <name> [--owner]                 make a user and print its token one time, for an app such as Claude (owner)
  easel users approve <code> [--owner]             approve a code; --owner makes an owner (owner)
  easel users deny <code>                          deny a code (owner)
  easel users revoke <name>                        end a user, its token and its browser sessions (owner)
  easel users end <session>                        end one browser session; \`easel users\` lists them (owner)
  easel users rename <name> <new>                  give a user a new name; its token and its browser sessions stay (owner)
  easel open [--no-browser]                        sign a browser in as you: a link for one browser, one time,
                                                   for 5 minutes; easel opens it when it can
  easel status                                     the build, the checks, the counters, the errors and the fixer's tick
  easel errors [ls] [--open] [--side server|browser] [--since 2h]
                                                   the error groups; --open is the work list (owner)
  easel errors show <fingerprint> | --trace <id>   one group and its samples; --trace takes a failed call's trace id (owner)
  easel errors resolve <fingerprint> --build <n>   mark it fixed in build n, once n is live and the error did not come back (owner)
  easel errors hand-off <fingerprint> --reason <text>  a person takes it (owner)
  easel errors tick                                stamp the fixer's tick (owner)
  easel canvas new <name>                          make a canvas; prints its key
  easel canvas ls                                  the canvases: key, name, when made, shared
  easel canvas rm <canvas>                         delete a canvas with its frames, pages, kept versions, requests
                                                   and messages; its link ends; exit 1 when no canvas has the key
  easel put <canvas> <file|dir|-> [--name N] [--size WxH] [--page P] [--at x,y]
                                                   make a frame from a file, a folder, or stdin with -; it goes on page P
                                                   (else the first page) at x,y (else right of the frames of the page, at y 0)
  easel put <canvas> <file|dir|-> [--after <id> | --below <id> | --section <name>] [--rev <n>]
                                                   a new frame after or below a frame of a section, or at the end of
                                                   section <name> of page P; easel places it, and prints each finding
                                                   on stderr (touch <id> <id>, stray <id> <section>); --rev: refuse a
                                                   change on another revision of the canvas (changed)
  easel put <canvas> <file|dir|-> --id <id> --base <v>     write a frame again on the version you got
                                                   a .tsx file is an app frame; a folder is one of its .ts and .tsx files, from index.tsx
                                                   --ready marks the app frame ready: it uses only the texts of the team and the look
  easel ls <canvas>                                the frames: id, name, page, box, version, status (exploring or ready)
  easel move <canvas> <id> --at <x>,<y> [--page P] move a frame to x,y, and to page P; it makes no version
  easel move <canvas> <id> [--after <id> | --below <id> | --section <name>] [--page P] [--size WxH] [--rev <n>]
                                                   move a frame by a relation, or give it a new size; the frames
                                                   after it move
  easel section <canvas> <name> [--page P] [--at x,y | --flow] [--after <section> | --first]
                [--wrap <n> | --no-wrap] [--gap <n>] [--rev <n>]
                                                   place a section at x,y or in the flow, put it in the order,
                                                   set its columns on a line (1 to 100) and its gap (16 to 800)
  easel layout <canvas> [--page P]                 the sections of a page, its revision, the frames that touch
                                                   and the strays; exit 1 when it finds one
  easel pages <canvas>                             the pages in their order: key, name, count of frames
  easel page new <canvas> <name>                   add a page at the end; prints its key
  easel page rename <canvas> <page> <name>         give a page a new name; its key stays
  easel page rm <canvas> <page>                    remove a page with no frames; a canvas keeps one page at least
  easel page order <canvas> <page>...              put these pages first, in this order; the others stay after them
  easel get <canvas> <id> [-o <file|dir>]          the document; -o writes it (a folder frame: each file) and prints the version
  easel rm <canvas> <id>                           delete a frame
  easel ready <canvas> <id>                        mark an app frame ready; it must use only the texts of the team and the look
  easel explore <canvas> <id>                      mark a ready frame exploring again: it may have its own texts and colors
  easel share <canvas>                             a link anyone who has it can open; prints it
  easel share <canvas> --password <pw>             the link asks a password (8 or more characters)
  easel share <canvas> --no-password               the link asks none; open tabs stay open
  easel unshare <canvas>                           end the link; open tabs say it has ended
  easel shot <canvas> <id> -o <file> [--scale 0.25|0.5|1|2] [--region x,y,w,h]
                                                   draw the frame as a browser does; writes a WebP
  easel kit capsules                               the capsules of the kit: what each does, its install, config and exports
  easel kit check <file|->                         the check of a put, and nothing written; a .tsx file is an app frame
  easel kit accept                                 the runtime of this easel for the kit; put each app frame again to get it
  easel look get [-o <file>] [--at <kit>]         the look as DTCG JSON, its revision and its kit version
  easel look set <file|-> --base <rev>             change values of the look (a JSON Merge Patch); every tab shows it
  easel look undo --base <rev>                     the look before the last change, as a new kit version
  easel texts ls                                   the texts of the team by text key, and the text keys with no vi text
  easel texts set <text key> "<text>" [--locale vi] [--base <rev>]
                                                   write one text; a new text key needs its en text first
  easel texts set -f <file.json> [--base <rev>]    write texts from a file: {"<text key>": {"en": "...", "vi": "..."}}
  easel texts uses [--canvas <k>]                  each text of the team with the frames that use it, or not used; the
                                                   text keys with no vi text; the texts with no key (--json lists them)
  easel fixtures ls                                the cells with fixtures (example data), the names of each, the revision
  easel fixtures get <cell> [<name>]               the fixtures of a cell as JSON, or one of them
  easel fixtures set <cell> <name> <file.json|-> [--base <rev>]
                                                   write one fixture of a cell (null removes it); each live frame that
                                                   names the cell shows it when the fixture switch picks <name>
  easel cases ls <canvas> <frame>                  the cases of a frame (a fixture and switch values), its case
                                                   frames and the revision of the list
  easel cases set <canvas> <frame> <file.json|-> --base <rev>
                                                   write the full list of cases: [{"name", "fixture", "switches"}];
                                                   easel keeps one case frame for each case, next to the frame
  easel parts                                      the parts of the design system: revision, main, and the frames with
                                                   a copy, linked or edited
  easel parts publish <canvas>                     publish each main of the canvas as a part; each linked copy shows it
  easel parts show <canvas> <id> [-o <file>]       the document of a frame as a tab gets it, with its parts
  easel stage check [<canvas>]                     run tinker check, then the stage app of this repo (bun cmds/stage.ts):
                                                   its findings, or OK; with a canvas, also each stage key of its last
                                                   write that the layout has no more
  easel stage put <canvas> [--allow-drop] [--variants <a,b>]
                                                   run the stage app, then send the changed stage frames and modules only;
                                                   --allow-drop lets the write drop stage keys that the app has no more;
                                                   --variants runs the app one time for each name (env EASEL_STAGE_VARIANT):
                                                   the first keeps the plain keys, each other adds @<name>
  easel copy <path>... [--force]                   copy the paths of the app to design/copy/ and keep the commit in
                                                   design/base.json; it refuses when the copy has changes that no patch holds
  easel patch                                      write design/out.patch: the changes of design/copy/ on the base commit,
                                                   with no data-easel-id; apply it to src with git apply -3
  easel ids                                        write data-easel-id="<8 hex>" on each host JSX element of design/copy/
                                                   that has none; a second run adds none
  easel fixture new <area> --api <module>#<export> write design/fixtures/<area>.ts for the contracts of one api
  easel fixture list                               list each answer and variant of design/fixtures/, and each case
  easel fixture check                              check each variant and case against its contract; one line for each bad
                                                   answer, and exit 1 when there is one
  easel check                                      check the design part: write design/easel-env.d.ts, then tsc of
                                                   design/tsconfig.json; one line for each finding, exit 1 on one
  easel review build                               build the site of design/pages for review on a phone: the shell, and
                                                   the app for src and for each option, as hashed files in
                                                   design/.easel/review; build again after an edit
  easel review serve [--port <n>]                  serve that build on 127.0.0.1 (port 5394), with the given files and
                                                   the verdicts; the dev site stays the place for live edits
  easel annotations check                          check design/annotations.json against the easel ids of design/copy:
                                                   easel/annotation-moved when the view of an id changed, and
                                                   easel/annotation-gone when no element has the id; exit 1 on one
  easel tokens check <file.html>... [--baseline]   judge snapshots of frames against the design tokens of the app; one
                                                   line for each finding that design/.easel/look-baseline.json does not
                                                   hold, and exit 1 when there is one; --baseline writes that file
  easel push <canvas>                              put each changed snapshot of design/.easel/snapshots on the canvas,
                                                   and keep the frame ids in design/.easel/pushed.json
  easel option new <name> [--from <other>]         make design/options/<name>/ with option.json; a frame with
                                                   ?option=<name> shows src with the files of the option in their place
  easel option take <name> <path>... [--remove]    copy each file of the repo into the option at its path from the repo
                                                   root, and keep its start version; --remove records a removed file
  easel option show <name>                         list each change of the option by class: look, composition, client
                                                   state, data, place, words, answers
  easel option merge <name>                        merge each file that is behind src (3-way); exit 1 on a conflict
  easel option patch <name>                        print the patch of the option for src; apply it with git apply -3
  easel option drop <name>                         remove design/options/<name>/
  easel option check <name>                        make the merged tree of the option in design/.easel/merged/<name>/,
                                                   and check it: the files that are behind, the types, the fixtures; it
                                                   lists the owed files: the files outside the option that the types refuse
  easel next [--canvas <k>] [--n <n>] [--wait <s>] [--lease <s>]
                                                   claim the oldest waiting request; prints it and its claim, and
                                                   the element under its point when easel push put its frame
  easel extend <claim> [--lease <s>]               start the lease again (30 to 3600 s, 300 when none)
  easel release <claim> --reason <text>            give the request back: it waits again, the try counts
  easel ask <claim> --text <q> [--html <file>] [--option <o>]...
                                                   a question for a viewer, with up to 6 options
  easel raise <canvas> <stage key> --text <t> --option <o>... [--at <x>,<y>]
                                                   a conflict on a stage frame, for an owner to decide:
                                                   2 to 6 options; the pin is at 24,24 when there is no --at
  easel resolve <claim> --text <t> [--html <file>] [--build <n>]  the result: say what changed; a build request needs --build, the live build that holds the change
  easel decline <claim> --reason <text>            the request goes to a person
  easel requests [--canvas <k>] [--state <state>]  the requests; --state person: those that need a person
  easel edit <canvas> <n> --text <t>               make a request clear: it waits again, with no tries
  easel close <canvas> <n> [--text <t>]            close a request
  easel deliveries <canvas> <n>                    each delivery of a request to the channels
  easel channel set <name> github --repo <o/n> --label <l> [--trigger <t>] --token-file <f>
                                                   deliver each waiting request to a private GitHub repository (owner)
  easel channel set <name> nats --url <u> --subject <s> --seed-file <f> [--inbox <p>] [--canvas <k>]...
                                                   publish each waiting request to JetStream on <s>.<canvas>;
                                                   <u> is nats://, tls://, ws:// or wss://; --inbox: the inbox
                                                   prefix of the key (_INBOX when none); --canvas: only these (owner)
  easel channel ls                                 the channels; the last 4 characters of each token, the public key of each nkey (owner)
  easel channel rm <name>                          remove a channel; its issues stay on GitHub (owner)
  easel agree <canvas> <n>                         let a request of a viewer start an agent (owner)
  easel channel limits <name> [--running <n>] [--per-day <n>]
                                                   the most agents that the starter of a nats channel runs
                                                   at the same time (1 to 20) and starts in a UTC day (owner)
  easel channel report <name> --running <n> --today <n> [--at running|day]
  easel channel report <name> --started <canvas>:<n>:<period> --agent <id>
  easel channel report <name> --failed <canvas>:<n>:<period> --cause <t> --retry <ms>
                                                   the starter of a nats channel says what it does; prints the limits

With EASEL_TOKEN set, the CLI sends that token to EASEL_SERVER, and reads and writes no hosts file.
The hosts file is $EASEL_CONFIG_HOME/easel/hosts.json; with no EASEL_CONFIG_HOME, it is
$XDG_CONFIG_HOME/easel/hosts.json, or ~/.config/easel/hosts.json.

Exit: 0 success, 1 another answer, 2 refused, 64 usage, 65 invalid, 69 unreachable, 70 failed,
76 missing, 78 a hosts file that cannot be read.
`;

const options = {
  json: { type: "boolean" },
  server: { type: "string" },
  port: { type: "string" },
  name: { type: "string" },
  setup: { type: "string" },
  "no-wait": { type: "boolean" },
  "allow-drop": { type: "boolean" },
  force: { type: "boolean" },
  variants: { type: "string" },
  "no-browser": { type: "boolean" },
  "print-token": { type: "boolean" },
  resume: { type: "boolean" },
  owner: { type: "boolean" },
  open: { type: "boolean" },
  side: { type: "string" },
  since: { type: "string" },
  trace: { type: "string" },
  build: { type: "string" },
  reason: { type: "string" },
  size: { type: "string" },
  id: { type: "string" },
  base: { type: "string" },
  api: { type: "string" },
  baseline: { type: "boolean" },
  from: { type: "string" },
  remove: { type: "boolean" },
  ready: { type: "boolean" },
  out: { type: "string", short: "o" },
  password: { type: "string" },
  "no-password": { type: "boolean" },
  scale: { type: "string" },
  region: { type: "string" },
  canvas: { type: "string", multiple: true },
  n: { type: "string" },
  wait: { type: "string" },
  lease: { type: "string" },
  text: { type: "string" },
  html: { type: "string" },
  option: { type: "string", multiple: true },
  state: { type: "string" },
  repo: { type: "string" },
  label: { type: "string" },
  trigger: { type: "string" },
  "token-file": { type: "string" },
  url: { type: "string" },
  subject: { type: "string" },
  "seed-file": { type: "string" },
  inbox: { type: "string" },
  running: { type: "string" },
  "per-day": { type: "string" },
  today: { type: "string" },
  started: { type: "string" },
  agent: { type: "string" },
  failed: { type: "string" },
  cause: { type: "string" },
  retry: { type: "string" },
  at: { type: "string" },
  page: { type: "string" },
  file: { type: "string", short: "f" },
  after: { type: "string" },
  below: { type: "string" },
  section: { type: "string" },
  rev: { type: "string" },
  flow: { type: "boolean" },
  first: { type: "boolean" },
  wrap: { type: "string" },
  "no-wrap": { type: "boolean" },
  gap: { type: "string" },
  locale: { type: "string" },
  help: { type: "boolean", short: "h" },
} as const;

const common = { json: z.boolean().optional(), server: z.string().optional() };

const oneCanvas = z
  .array(z.string())
  .max(1)
  .optional()
  .transform((named) => named?.[0]);

const buildFlag = z
  .string()
  .regex(/^\d+$/, "--build takes a build number")
  .transform((typed) => Number(typed));

const opsInvocations = [
  z
    .object({ positionals: z.tuple([z.literal("status")]), values: z.strictObject(common) })
    .transform(({ values }): unknown => ({ at: values.server, command: { kind: "status" } })),
  z
    .object({
      positionals: z.union([
        z.tuple([z.literal("errors")]),
        z.tuple([z.literal("errors"), z.literal("ls")]),
      ]),
      values: z.strictObject({
        ...common,
        open: z.boolean().optional(),
        side: z.string().optional(),
        since: since.optional(),
      }),
    })
    .transform(({ values }): unknown => ({
      at: values.server,
      command: {
        kind: "errors",
        act: { kind: "ls", open: !!values.open, side: values.side, since: values.since },
      },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("errors"), z.literal("show"), z.string()]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, , fingerprint], values }): unknown => ({
      at: values.server,
      command: { kind: "errors", act: { kind: "show", find: { fingerprint } } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("errors"), z.literal("show")]),
      values: z.strictObject({ ...common, trace: z.string() }),
    })
    .transform(({ values }): unknown => ({
      at: values.server,
      command: { kind: "errors", act: { kind: "show", find: { trace: values.trace } } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("errors"), z.literal("resolve"), z.string()]),
      values: z.strictObject({ ...common, build: buildFlag }),
    })
    .transform(({ positionals: [, , fingerprint], values }): unknown => ({
      at: values.server,
      command: { kind: "errors", act: { kind: "resolve", fingerprint, build: values.build } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("errors"), z.literal("hand-off"), z.string()]),
      values: z.strictObject({ ...common, reason: z.string() }),
    })
    .transform(({ positionals: [, , fingerprint], values }): unknown => ({
      at: values.server,
      command: { kind: "errors", act: { kind: "hand-off", fingerprint, reason: values.reason } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("errors"), z.literal("tick")]),
      values: z.strictObject(common),
    })
    .transform(({ values }): unknown => ({
      at: values.server,
      command: { kind: "errors", act: { kind: "tick" } },
    })),
] as const;

const framesInvocations = [
  z
    .object({
      positionals: z.tuple([z.literal("canvas"), z.literal("new"), z.string()]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, , name], values }): unknown => ({
      at: values.server,
      command: { kind: "frames", act: { kind: "canvas new", name } },
    })),
  z
    .object({
      positionals: z.union([
        z.tuple([z.literal("canvas")]),
        z.tuple([z.literal("canvas"), z.literal("ls")]),
      ]),
      values: z.strictObject(common),
    })
    .transform(({ values }): unknown => ({
      at: values.server,
      command: { kind: "frames", act: { kind: "canvas ls" } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("canvas"), z.literal("rm"), z.string()]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, , canvas], values }): unknown => ({
      at: values.server,
      command: { kind: "frames", act: { kind: "canvas rm", canvas } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("put"), z.string(), z.string()]),
      values: z.strictObject({
        ...common,
        name: z.string().optional(),
        size: z.string().optional(),
        id: z.string().optional(),
        base: z.string().optional(),
        ready: z.boolean().optional(),
        page: z.string().optional(),
        at: z.string().optional(),
        after: z.string().optional(),
        below: z.string().optional(),
        section: z.string().optional(),
        rev: z.string().optional(),
      }),
    })
    .transform(({ positionals: [, canvas, file], values }): unknown => ({
      at: values.server,
      command: {
        kind: "frames",
        act: {
          kind: "put",
          canvas,
          file,
          name: values.name,
          size: values.size,
          id: values.id,
          base: values.base,
          ready: values.ready,
          page: values.page,
          at: values.at,
          after: values.after,
          below: values.below,
          section: values.section,
          rev: values.rev,
        },
      },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("move"), z.string(), z.string()]),
      values: z.strictObject({
        ...common,
        at: z.string().optional(),
        after: z.string().optional(),
        below: z.string().optional(),
        section: z.string().optional(),
        page: z.string().optional(),
        size: z.string().optional(),
        rev: z.string().optional(),
      }),
    })
    .transform(({ positionals: [, canvas, id], values }): unknown => ({
      at: values.server,
      command: {
        kind: "pages",
        act: {
          kind: "move",
          canvas,
          id,
          at: values.at,
          after: values.after,
          below: values.below,
          section: values.section,
          page: values.page,
          size: values.size,
          rev: values.rev,
        },
      },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("section"), z.string(), z.string()]),
      values: z.strictObject({
        ...common,
        page: z.string().optional(),
        at: z.string().optional(),
        flow: z.boolean().optional(),
        after: z.string().optional(),
        first: z.boolean().optional(),
        wrap: z.string().optional(),
        "no-wrap": z.boolean().optional(),
        gap: z.string().optional(),
        rev: z.string().optional(),
      }),
    })
    .transform(({ positionals: [, canvas, name], values }): unknown => ({
      at: values.server,
      command: {
        kind: "pages",
        act: {
          kind: "section",
          canvas,
          name,
          page: values.page,
          at: values.at,
          flow: values.flow,
          after: values.after,
          first: values.first,
          wrap: values.wrap,
          noWrap: values["no-wrap"],
          gap: values.gap,
          rev: values.rev,
        },
      },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("layout"), z.string()]),
      values: z.strictObject({ ...common, page: z.string().optional() }),
    })
    .transform(({ positionals: [, canvas], values }): unknown => ({
      at: values.server,
      command: { kind: "pages", act: { kind: "layout", canvas, page: values.page } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("pages"), z.string()]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, canvas], values }): unknown => ({
      at: values.server,
      command: { kind: "pages", act: { kind: "pages", canvas } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("page"), z.literal("new"), z.string(), z.string()]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, , canvas, name], values }): unknown => ({
      at: values.server,
      command: { kind: "pages", act: { kind: "page new", canvas, name } },
    })),
  z
    .object({
      positionals: z.tuple([
        z.literal("page"),
        z.literal("rename"),
        z.string(),
        z.string(),
        z.string(),
      ]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, , canvas, page, name], values }): unknown => ({
      at: values.server,
      command: { kind: "pages", act: { kind: "page rename", canvas, page, name } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("page"), z.literal("rm"), z.string(), z.string()]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, , canvas, page], values }): unknown => ({
      at: values.server,
      command: { kind: "pages", act: { kind: "page rm", canvas, page } },
    })),
  z
    .object({
      positionals: z.tuple(
        [z.literal("page"), z.literal("order"), z.string(), z.string()],
        z.string(),
      ),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, , canvas, ...pages], values }): unknown => ({
      at: values.server,
      command: { kind: "pages", act: { kind: "page order", canvas, pages } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("ls"), z.string()]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, canvas], values }): unknown => ({
      at: values.server,
      command: { kind: "frames", act: { kind: "ls", canvas } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("get"), z.string(), z.string()]),
      values: z.strictObject({ ...common, out: z.string().optional() }),
    })
    .transform(({ positionals: [, canvas, id], values }): unknown => ({
      at: values.server,
      command: { kind: "frames", act: { kind: "get", canvas, id, out: values.out } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("rm"), z.string(), z.string()]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, canvas, id], values }): unknown => ({
      at: values.server,
      command: { kind: "frames", act: { kind: "rm", canvas, id } },
    })),
  z
    .object({
      positionals: z.tuple([z.enum(["ready", "explore"]), z.string(), z.string()]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [kind, canvas, id], values }): unknown => ({
      at: values.server,
      command: { kind: "frames", act: { kind, canvas, id } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("share"), z.string()]),
      values: z.strictObject({
        ...common,
        password: z.string().optional(),
        "no-password": z.literal(true).optional(),
      }),
    })
    .transform(({ positionals: [, canvas], values }): unknown => ({
      at: values.server,
      command: {
        kind: "share",
        act: {
          kind: "share",
          canvas,
          password: values.password,
          noPassword: values["no-password"],
        },
      },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("unshare"), z.string()]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, canvas], values }): unknown => ({
      at: values.server,
      command: { kind: "share", act: { kind: "unshare", canvas } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("shot"), z.string(), z.string()]),
      values: z.strictObject({
        ...common,
        out: z.string(),
        scale: z.string().optional(),
        region: z.string().optional(),
      }),
    })
    .transform(({ positionals: [, canvas, id], values }): unknown => ({
      at: values.server,
      command: {
        kind: "frames",
        act: {
          kind: "shot",
          canvas,
          id,
          out: values.out,
          scale: values.scale,
          region: values.region,
        },
      },
    })),
] as const;

const queueInvocations = [
  z
    .object({
      positionals: z.tuple([z.literal("next")]),
      values: z.strictObject({
        ...common,
        canvas: oneCanvas,
        n: z.string().optional(),
        wait: z.string().optional(),
        lease: z.string().optional(),
      }),
    })
    .transform(({ values: { server, canvas, n, wait, lease } }): unknown => ({
      at: server,
      command: { kind: "queue", act: { kind: "next", canvas, n, wait, lease } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("extend"), z.string()]),
      values: z.strictObject({ ...common, lease: z.string().optional() }),
    })
    .transform(({ positionals: [, claim], values }): unknown => ({
      at: values.server,
      command: { kind: "queue", act: { kind: "extend", claim, lease: values.lease } },
    })),
  z
    .object({
      positionals: z.tuple([z.enum(["release", "decline"]), z.string()]),
      values: z.strictObject({ ...common, reason: z.string() }),
    })
    .transform(({ positionals: [kind, claim], values }): unknown => ({
      at: values.server,
      command: { kind: "queue", act: { kind, claim, reason: values.reason } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("ask"), z.string()]),
      values: z.strictObject({
        ...common,
        text: z.string(),
        html: z.string().optional(),
        option: z.array(z.string()).optional(),
      }),
    })
    .transform(({ positionals: [, claim], values }): unknown => ({
      at: values.server,
      command: {
        kind: "queue",
        act: { kind: "ask", claim, text: values.text, html: values.html, options: values.option },
      },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("raise"), z.string(), z.string()]),
      values: z.strictObject({
        ...common,
        text: z.string(),
        option: z.array(z.string()).optional(),
        at: z.string().optional(),
      }),
    })
    .transform(({ positionals: [, canvas, stage], values }): unknown => ({
      at: values.server,
      command: {
        kind: "queue",
        act: {
          kind: "raise",
          canvas,
          stage,
          text: values.text,
          options: values.option,
          at: values.at,
        },
      },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("resolve"), z.string()]),
      values: z.strictObject({
        ...common,
        text: z.string(),
        html: z.string().optional(),
        build: buildFlag.optional(),
      }),
    })
    .transform(({ positionals: [, claim], values }): unknown => ({
      at: values.server,
      command: {
        kind: "queue",
        act: { kind: "resolve", claim, text: values.text, html: values.html, build: values.build },
      },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("requests")]),
      values: z.strictObject({
        ...common,
        canvas: oneCanvas,
        state: z.string().optional(),
      }),
    })
    .transform(({ values }): unknown => ({
      at: values.server,
      command: {
        kind: "queue",
        act: { kind: "requests", canvas: values.canvas, state: values.state },
      },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("edit"), z.string(), z.string()]),
      values: z.strictObject({ ...common, text: z.string() }),
    })
    .transform(({ positionals: [, canvas, n], values }): unknown => ({
      at: values.server,
      command: { kind: "queue", act: { kind: "edit", canvas, n, text: values.text } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("close"), z.string(), z.string()]),
      values: z.strictObject({ ...common, text: z.string().optional() }),
    })
    .transform(({ positionals: [, canvas, n], values }): unknown => ({
      at: values.server,
      command: { kind: "queue", act: { kind: "close", canvas, n, text: values.text } },
    })),
] as const;

const lookInvocations = [
  z
    .object({
      positionals: z.tuple([z.literal("kit"), z.literal("capsules")]),
      values: z.strictObject(common),
    })
    .transform(({ values }): unknown => ({
      at: values.server,
      command: { kind: "look", act: { kind: "capsules" } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("kit"), z.literal("accept")]),
      values: z.strictObject(common),
    })
    .transform(({ values }): unknown => ({
      at: values.server,
      command: { kind: "look", act: { kind: "accept" } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("kit"), z.literal("check"), z.string()]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, , file], values }): unknown => ({
      at: values.server,
      command: { kind: "look", act: { kind: "check", file } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("look"), z.literal("get")]),
      values: z.strictObject({ ...common, out: z.string().optional(), at: z.string().optional() }),
    })
    .transform(({ values }): unknown => ({
      at: values.server,
      command: { kind: "look", act: { kind: "get", out: values.out, at: values.at } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("look"), z.literal("set"), z.string()]),
      values: z.strictObject({ ...common, base: z.string() }),
    })
    .transform(({ positionals: [, , file], values }): unknown => ({
      at: values.server,
      command: { kind: "look", act: { kind: "set", file, base: values.base } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("look"), z.literal("undo")]),
      values: z.strictObject({ ...common, base: z.string() }),
    })
    .transform(({ values }): unknown => ({
      at: values.server,
      command: { kind: "look", act: { kind: "undo", base: values.base } },
    })),
] as const;

const textsInvocations = [
  z
    .object({
      positionals: z.tuple([z.literal("texts"), z.literal("ls")]),
      values: z.strictObject(common),
    })
    .transform(({ values }): unknown => ({
      at: values.server,
      command: { kind: "texts", act: { kind: "ls" } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("texts"), z.literal("set"), z.string(), z.string()]),
      values: z.strictObject({
        ...common,
        locale: z.string().optional(),
        base: z.string().optional(),
      }),
    })
    .transform(({ positionals: [, , key, text], values }): unknown => ({
      at: values.server,
      command: {
        kind: "texts",
        act: { kind: "set", key, text, locale: values.locale, base: values.base },
      },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("texts"), z.literal("set")]),
      values: z.strictObject({ ...common, file: z.string(), base: z.string().optional() }),
    })
    .transform(({ values }): unknown => ({
      at: values.server,
      command: { kind: "texts", act: { kind: "setFile", file: values.file, base: values.base } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("texts"), z.literal("uses")]),
      values: z.strictObject({ ...common, canvas: oneCanvas }),
    })
    .transform(({ values }): unknown => ({
      at: values.server,
      command: { kind: "texts", act: { kind: "uses", canvas: values.canvas } },
    })),
] as const;

const fixturesInvocations = [
  z
    .object({
      positionals: z.tuple([z.literal("fixtures"), z.literal("ls")]),
      values: z.strictObject(common),
    })
    .transform(({ values }): unknown => ({
      at: values.server,
      command: { kind: "fixtures", act: { kind: "ls" } },
    })),
  z
    .object({
      positionals: z.union([
        z.tuple([z.literal("fixtures"), z.literal("get"), z.string()]),
        z.tuple([z.literal("fixtures"), z.literal("get"), z.string(), z.string()]),
      ]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, , cell, name], values }): unknown => ({
      at: values.server,
      command: { kind: "fixtures", act: { kind: "get", cell, name } },
    })),
  z
    .object({
      positionals: z.tuple([
        z.literal("fixtures"),
        z.literal("set"),
        z.string(),
        z.string(),
        z.string(),
      ]),
      values: z.strictObject({ ...common, base: z.string().optional() }),
    })
    .transform(({ positionals: [, , cell, name, file], values }): unknown => ({
      at: values.server,
      command: { kind: "fixtures", act: { kind: "set", cell, name, file, base: values.base } },
    })),
] as const;

const casesInvocations = [
  z
    .object({
      positionals: z.tuple([z.literal("cases"), z.literal("ls"), z.string(), z.string()]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, , canvas, frame], values }): unknown => ({
      at: values.server,
      command: { kind: "cases", act: { kind: "ls", canvas, frame } },
    })),
  z
    .object({
      positionals: z.tuple([
        z.literal("cases"),
        z.literal("set"),
        z.string(),
        z.string(),
        z.string(),
      ]),
      values: z.strictObject({ ...common, base: z.string().optional() }),
    })
    .transform(({ positionals: [, , canvas, frame, file], values }): unknown => ({
      at: values.server,
      command: { kind: "cases", act: { kind: "set", canvas, frame, file, base: values.base } },
    })),
] as const;

const partsInvocations = [
  z
    .object({ positionals: z.tuple([z.literal("parts")]), values: z.strictObject(common) })
    .transform(({ values }): unknown => ({
      at: values.server,
      command: { kind: "parts", act: { kind: "ls" } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("parts"), z.literal("publish"), z.string()]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, , canvas], values }): unknown => ({
      at: values.server,
      command: { kind: "parts", act: { kind: "publish", canvas } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("parts"), z.literal("show"), z.string(), z.string()]),
      values: z.strictObject({ ...common, out: z.string().optional() }),
    })
    .transform(({ positionals: [, , canvas, id], values }): unknown => ({
      at: values.server,
      command: { kind: "parts", act: { kind: "show", canvas, id, out: values.out } },
    })),
] as const;

const stageInvocations = [
  z
    .object({
      positionals: z.union([
        z.tuple([z.literal("stage"), z.literal("check")]),
        z.tuple([z.literal("stage"), z.literal("check"), z.string()]),
      ]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, , canvas], values }): unknown => ({
      at: values.server,
      command: { kind: "stage", act: { kind: "check", canvas } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("stage"), z.literal("put"), z.string()]),
      values: z.strictObject({
        ...common,
        "allow-drop": z.boolean().optional(),
        variants: z.string().optional(),
      }),
    })
    .transform(({ positionals: [, , canvas], values }): unknown => ({
      at: values.server,
      command: {
        kind: "stage",
        act: {
          kind: "put",
          canvas,
          allowDrop: values["allow-drop"] ?? false,
          variants: values.variants?.split(","),
        },
      },
    })),
] as const;

const designInvocations = [
  z
    .object({
      positionals: z.tuple([z.literal("copy"), z.string()], z.string()),
      values: z.strictObject({ ...common, force: z.boolean().optional() }),
    })
    .transform(({ positionals: [, ...paths], values }): unknown => ({
      at: values.server,
      command: { kind: "design", act: { kind: "copy", paths, force: values.force ?? false } },
    })),
  z
    .object({ positionals: z.tuple([z.literal("patch")]), values: z.strictObject(common) })
    .transform(({ values }): unknown => ({
      at: values.server,
      command: { kind: "design", act: { kind: "patch" } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("fixture"), z.literal("new"), z.string()]),
      values: z.strictObject({ ...common, api: z.string() }),
    })
    .transform(({ positionals: [, , area], values }): unknown => ({
      at: values.server,
      command: {
        kind: "design",
        act: { kind: "fixture", act: { kind: "new", area, api: values.api } },
      },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("fixture"), z.enum(["list", "check"])]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, kind], values }): unknown => ({
      at: values.server,
      command: { kind: "design", act: { kind: "fixture", act: { kind } } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("check")]),
      values: z.strictObject(common),
    })
    .transform(({ values }): unknown => ({
      at: values.server,
      command: { kind: "design", act: { kind: "check" } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("review"), z.literal("build")]),
      values: z.strictObject(common),
    })
    .transform(({ values }): unknown => ({
      at: values.server,
      command: { kind: "design", act: { kind: "review", act: { kind: "build" } } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("annotations"), z.literal("check")]),
      values: z.strictObject(common),
    })
    .transform(({ values }): unknown => ({
      at: values.server,
      command: { kind: "design", act: { kind: "annotations" } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("tokens"), z.literal("check"), z.string()], z.string()),
      values: z.strictObject({ ...common, baseline: z.boolean().optional() }),
    })
    .transform(({ positionals: [, , ...files], values }): unknown => ({
      at: values.server,
      command: {
        kind: "design",
        act: { kind: "look", act: { files, baseline: values.baseline ?? false } },
      },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("push"), z.string()]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, canvas], values }): unknown => ({
      at: values.server,
      command: { kind: "design", act: { kind: "push", act: { canvas } } },
    })),
  z
    .object({ positionals: z.tuple([z.literal("ids")]), values: z.strictObject(common) })
    .transform(({ values }): unknown => ({
      at: values.server,
      command: { kind: "design", act: { kind: "ids" } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("option"), z.literal("new"), z.string()]),
      values: z.strictObject({ ...common, from: z.string().optional() }),
    })
    .transform(({ positionals: [, , name], values }): unknown => ({
      at: values.server,
      command: {
        kind: "design",
        act: { kind: "option", act: { kind: "new", name, from: values.from } },
      },
    })),
  z
    .object({
      positionals: z.tuple(
        [z.literal("option"), z.literal("take"), z.string(), z.string()],
        z.string(),
      ),
      values: z.strictObject({ ...common, remove: z.boolean().optional() }),
    })
    .transform(({ positionals: [, , name, ...paths], values }): unknown => ({
      at: values.server,
      command: {
        kind: "design",
        act: { kind: "option", act: { kind: "take", name, paths, remove: values.remove ?? false } },
      },
    })),
  z
    .object({
      positionals: z.tuple([
        z.literal("option"),
        z.enum(["show", "merge", "patch", "drop", "check"]),
        z.string(),
      ]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, kind, name], values }): unknown => ({
      at: values.server,
      command: { kind: "design", act: { kind: "option", act: { kind, name } } },
    })),
] as const;

const channelInvocations = [
  z
    .object({
      positionals: z.tuple([z.literal("channel"), z.literal("set"), z.string(), z.string()]),
      values: z.strictObject({
        ...common,
        repo: z.string().optional(),
        label: z.string().optional(),
        trigger: z.string().optional(),
        "token-file": z.string().optional(),
        url: z.string().optional(),
        subject: z.string().optional(),
        "seed-file": z.string().optional(),
        inbox: z.string().optional(),
        canvas: z.array(z.string()).optional(),
      }),
    })
    .transform(({ positionals: [, , name, channel], values }): unknown => ({
      at: values.server,
      command: {
        kind: "channel",
        act: {
          kind: "set",
          name,
          channel,
          repo: values.repo,
          label: values.label,
          trigger: values.trigger,
          tokenFile: values["token-file"],
          url: values.url,
          subject: values.subject,
          seedFile: values["seed-file"],
          inbox: values.inbox,
          canvases: values.canvas,
        },
      },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("channel"), z.literal("ls")]),
      values: z.strictObject(common),
    })
    .transform(({ values }): unknown => ({
      at: values.server,
      command: { kind: "channel", act: { kind: "ls" } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("channel"), z.literal("rm"), z.string()]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, , name], values }): unknown => ({
      at: values.server,
      command: { kind: "channel", act: { kind: "rm", name } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("agree"), z.string(), z.string()]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, canvas, n], values }): unknown => ({
      at: values.server,
      command: { kind: "starts", act: { kind: "agree", canvas, n } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("channel"), z.literal("limits"), z.string()]),
      values: z.strictObject({
        ...common,
        running: z.string().optional(),
        "per-day": z.string().optional(),
      }),
    })
    .transform(({ positionals: [, , name], values }): unknown => ({
      at: values.server,
      command: {
        kind: "starts",
        act: { kind: "limits", name, running: values.running, perDay: values["per-day"] },
      },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("channel"), z.literal("report"), z.string()]),
      values: z.strictObject({
        ...common,
        running: z.string().optional(),
        today: z.string().optional(),
        at: z.string().optional(),
        started: z.string().optional(),
        agent: z.string().optional(),
        failed: z.string().optional(),
        cause: z.string().optional(),
        retry: z.string().optional(),
      }),
    })
    .transform(({ positionals: [, , name], values }): unknown => ({
      at: values.server,
      command: {
        kind: "starts",
        act: {
          kind: "report",
          name,
          running: values.running,
          today: values.today,
          at: values.at,
          started: values.started,
          agent: values.agent,
          failed: values.failed,
          cause: values.cause,
          retry: values.retry,
        },
      },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("deliveries"), z.string(), z.string()]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, canvas, n], values }): unknown => ({
      at: values.server,
      command: { kind: "channel", act: { kind: "deliveries", canvas, n } },
    })),
] as const;

const invocation = z.union([
  z
    .object({
      positionals: z.union([
        z.tuple([z.literal("login")]),
        z.tuple([z.literal("login"), z.string()]),
      ]),
      values: z.strictObject({
        ...common,
        name: z.string(),
        setup: z.string().optional(),
        "no-wait": z.boolean().optional(),
      }),
    })
    .transform(({ positionals: [, at], values }): unknown => ({
      at: at ?? values.server,
      command: {
        kind: "login",
        name: values.name,
        setup: values.setup,
        noWait: !!values["no-wait"],
      },
    })),
  z
    .object({
      positionals: z.union([
        z.tuple([z.literal("login")]),
        z.tuple([z.literal("login"), z.string()]),
      ]),
      values: z.strictObject({ ...common, name: z.string(), "print-token": z.literal(true) }),
    })
    .transform(({ positionals: [, at], values }): unknown => ({
      at: at ?? values.server,
      command: { kind: "login", name: values.name, noWait: false, printToken: true },
    })),
  z
    .object({
      positionals: z.union([
        z.tuple([z.literal("login")]),
        z.tuple([z.literal("login"), z.string()]),
      ]),
      values: z.strictObject({ ...common, resume: z.literal(true) }),
    })
    .transform(({ positionals: [, at], values }): unknown => ({
      at: at ?? values.server,
      command: { kind: "resume" },
    })),
  z
    .object({
      positionals: z.union([
        z.tuple([z.enum(["whoami", "logout", "mcp"])]),
        z.tuple([z.literal("users")]).transform(() => ["users", "ls"] as const),
        z.tuple([z.literal("users"), z.literal("ls")]),
      ]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [kind, act], values }): unknown => ({
      at: values.server,
      command: kind === "users" ? { kind, act: { kind: act } } : { kind },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("users"), z.literal("approve"), z.string()]),
      values: z.strictObject({ ...common, owner: z.boolean().optional() }),
    })
    .transform(({ positionals: [, , code], values }): unknown => ({
      at: values.server,
      command: { kind: "users", act: { kind: "approve", code, owner: !!values.owner } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("users"), z.literal("add"), z.string()]),
      values: z.strictObject({ ...common, owner: z.boolean().optional() }),
    })
    .transform(({ positionals: [, , name], values }): unknown => ({
      at: values.server,
      command: { kind: "users", act: { kind: "add", name, owner: !!values.owner } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("users"), z.literal("end"), z.string()]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, , session], values }): unknown => ({
      at: values.server,
      command: { kind: "users", act: { kind: "end", session } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("users"), z.literal("rename"), z.string(), z.string()]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, , name, to], values }): unknown => ({
      at: values.server,
      command: { kind: "users", act: { kind: "rename", name, to } },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("open")]),
      values: z.strictObject({ ...common, "no-browser": z.boolean().optional() }),
    })
    .transform(({ values }): unknown => ({
      at: values.server,
      command: { kind: "open", noBrowser: !!values["no-browser"] },
    })),
  z
    .object({
      positionals: z.tuple([z.literal("users"), z.enum(["deny", "revoke"]), z.string()]),
      values: z.strictObject(common),
    })
    .transform(({ positionals: [, kind, word], values }): unknown => ({
      at: values.server,
      command: {
        kind: "users",
        act: kind === "deny" ? { kind, code: word } : { kind, name: word },
      },
    })),
  ...opsInvocations,
  ...framesInvocations,
  ...queueInvocations,
  ...channelInvocations,
  ...lookInvocations,
  ...textsInvocations,
  ...fixturesInvocations,
  ...casesInvocations,
  ...partsInvocations,
  ...stageInvocations,
  ...designInvocations,
]);

const argv = z
  .array(z.string())
  .transform((args, ctx): unknown => {
    try {
      return parseArgs({ args, options, allowPositionals: true, strict: true });
    } catch (error) {
      ctx.addIssue({ code: "custom", message: String(Object(error).message) });
      return z.NEVER;
    }
  })
  .pipe(
    z.union([
      z
        .object({ values: z.looseObject({ help: z.literal(true) }) })
        .transform(() => ({ help: true as const })),
      invocation.pipe(z.object({ at: z.string().optional(), command })),
    ]),
  );

const configEnv = z
  .object({
    EASEL_CONFIG_HOME: z.string().optional(),
    XDG_CONFIG_HOME: z.string().optional(),
    HOME: z.string().optional(),
  })
  .transform((env) =>
    join(
      env.EASEL_CONFIG_HOME || env.XDG_CONFIG_HOME || join(env.HOME ?? "", ".config"),
      "easel",
      "hosts.json",
    ),
  );

const origin = z
  .string()
  .transform((typed) => {
    const local = /^(localhost|127\.|\[::1\])/.test(typed) ? "http" : "https";

    return URL.parse(/^https?:\/\//.test(typed) ? typed : `${local}://${typed}`)?.origin ?? "null";
  })
  .pipe(z.string().regex(/^https?:\/\//, "not a server URL"));

type Early = { code: number; text: string; json: Record<string, unknown> };

const tokenEnv = z
  .object({ EASEL_TOKEN: z.string().optional(), EASEL_SERVER: z.string().optional() })
  .transform((env) => (env.EASEL_TOKEN ? { token: env.EASEL_TOKEN, at: env.EASEL_SERVER } : null));

type Planned = { path: string; server: string; token: string | null; command: Command };

const tokenRun = z
  .object({
    token: z.string(),
    at: z.string().optional(),
    asked: z.custom<{ at?: string; command: Command }>(),
    path: z.string(),
  })
  .transform(({ token, at, asked, path }): Early | Planned => {
    const server = origin.safeParse(at ?? "");
    if (!server.success) {
      const usage = "EASEL_TOKEN needs EASEL_SERVER, the address of its server";
      return { code: 64, text: usage, json: { usage } };
    }

    const typed = origin.safeParse(asked.at ?? server.data);
    if (typed.success && typed.data === server.data) {
      return { path, server: server.data, token, command: asked.command };
    }

    const usage = `EASEL_TOKEN is for ${server.data}: unset it to use ${asked.at}`;
    return { code: 64, text: usage, json: { usage } };
  });

const localServer = "http://127.0.0.1";

const hostRun = z
  .object({ asked: z.custom<{ at?: string; command: Command }>(), path: z.string() })
  .transform(({ asked, path }): Early | Planned => {
    const hosts = hostsAt.safeParse(path);
    if (!hosts.success) {
      const text = `${path} is not a hosts file: fix it, or delete it and log in again`;
      return { code: 78, text, json: { config: path } };
    }

    const local = asked.command.kind === "design" ? localServer : undefined;
    const at = origin.safeParse(asked.at ?? hosts.data.default ?? local);
    if (!at.success) {
      const usage = "no server: run `easel login <server> --name <name>`, or pass --server";
      return { code: 64, text: usage, json: { usage } };
    }

    return { path, server: at.data, token: null, command: asked.command };
  });

const plan = z
  .object({ args: z.array(z.string()), env: configEnv, tokenEnv })
  .transform(({ args, env: path, tokenEnv }): Early | Planned => {
    const asked = argv.safeParse(args);
    if (!asked.success) {
      const usage = asked.error.issues[0]?.message;
      return { code: 64, text: `${usage}\n\n${help}`, json: { usage } };
    }
    if ("help" in asked.data) return { code: 0, text: help, json: { help } };
    if (tokenEnv) return tokenRun.parse({ ...tokenEnv, asked: asked.data, path });
    return hostRun.parse({ asked: asked.data, path });
  });

const main = defineMain(async (ctx) => {
  const { env, args, signal, stdout, stderr, exit, cwd } = ctx;
  if (args[0] === "serve") {
    return (await import("./server")).default({ ...ctx, args: args.slice(1) });
  }
  if (args[0] === "review" && args[1] === "serve") {
    return (await import("./easel-review")).default({ ...ctx, args: args.slice(2) });
  }

  const asJson = args.includes("--json");
  const planned = plan.parse({ args, env, tokenEnv: env });
  if ("code" in planned) {
    (asJson || !planned.code ? stdout : stderr).write(
      asJson ? `${JSON.stringify(planned.json)}\n` : `${planned.text}\n`,
    );
    exit(planned.code);
    return { closed: Promise.resolve() };
  }

  const app = createScope({
    signal,
    tags: [
      stdinText(() => Bun.stdin.text()),
      stageRunner({ command: ["bun", "cmds/stage.ts"], cwd }),
      stageTinker({ command: ["bun", "--bun", "tinker", "check"], cwd }),
      designHome(cwd),
      pictureFetch((request) => fetch(request)),
      browserOpener(async (url) => {
        const desktop = process.platform !== "linux" || !!(env.DISPLAY || env.WAYLAND_DISPLAY);
        const command = process.platform === "darwin" ? "open" : "xdg-open";
        if (!desktop || !Bun.which(command)) return false;

        const opened = Bun.spawn([command, url], {
          stdin: "ignore",
          stdout: "ignore",
          stderr: "ignore",
        });
        return (await opened.exited) === 0;
      }),
      mcpLink(async () => {
        const { StdioServerTransport } = await import("@modelcontextprotocol/sdk/server/stdio.js");
        return new StdioServerTransport();
      }),
    ],
    capsules: [
      ws.client({ url: `${planned.server.replace(/^http/, "ws")}/rpc`, meta: cli.bearer }),
      access.login({ remote: ws.client }),
      access.open({ remote: ws.client }),
      access.user({ remote: ws.client }),
      access.owner({ remote: ws.client }),
      access.rename({ remote: ws.client }),
      ops.user({ remote: ws.client }),
      ops.owner({ remote: ws.client }),
      frames.api({ remote: ws.client }),
      kit.api({ remote: ws.client }),
      words.api({ remote: ws.client }),
      parts.api({ remote: ws.client }),
      queue.api({ remote: ws.client }),
      queue.viewer({ remote: ws.client }),
      queue.channels({ remote: ws.client }),
      queue.starts({ remote: ws.client }),
      stage.api({ remote: ws.client }),
      cli({
        stdout,
        stderr,
        json: asJson,
        server: planned.server,
        hosts: planned.path,
        token: planned.token,
      }),
    ],
  });
  const live = await app.ready;
  exit(await live.run(cli.run, { input: planned.command, signal }));
  return app;
});

export default main;

if (import.meta.main) await run(main);
