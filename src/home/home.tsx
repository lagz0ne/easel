import { Link } from "@tanstack/react-router";
import { useData, useRun } from "@tinkered/react";
import { z } from "zod";

import { access } from "@/access";
import { authPaths, codeLetters, ownerContracts } from "@/access/contract";

import { codesBoard, homeBoard } from "./contract";
import type { HomeRow, WaitingCode } from "./contract";
import {
  askAgain,
  askForCode,
  codeAtOnce,
  copyApproveCommand,
  signInStep,
  useSignInLink,
} from "./signin";
import type { OpenLink, Site, Who } from "./signin";

import "./home.css";

const formatsMadeOnFirstUse: { when?: Intl.DateTimeFormat; until?: Intl.DateTimeFormat } = {};

const signedOut = z.object({ signIn: z.literal(true) });

function AnotherWay() {
  return (
    <p className="e-home-note">
      Or run <code>easel open</code> on a computer where your CLI is signed in.
    </p>
  );
}

function NameStep() {
  const ask = useRun(askForCode);

  return (
    <>
      <form
        className="e-home-form"
        onSubmit={(event) => {
          event.preventDefault();
          const typed = new FormData(event.currentTarget).get("name");
          if (typeof typed === "string" && typed.trim()) {
            ask.run({ input: { name: typed.trim() } });
          }
        }}
      >
        <label htmlFor="e-home-name">Your name</label>
        <input
          id="e-home-name"
          name="name"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
        <button type="submit" className="e-home-primary" disabled={ask.isPending}>
          Get a code
        </button>
      </form>
      {ask.error ? <p role="alert">No answer. Try again.</p> : null}
      <p className="e-home-note">An owner of the team approves the code.</p>
      <AnotherWay />
    </>
  );
}

function NoNameStep() {
  useData(codeAtOnce({}));
  const ask = useRun(askForCode);

  return (
    <>
      <p role="status" className="e-home-note">
        Getting a code.
      </p>
      <button
        type="button"
        className="e-home-primary"
        disabled={ask.isPending}
        onClick={() => ask.run({ input: {} })}
      >
        Get a code
      </button>
      <AnotherWay />
    </>
  );
}

const approveText = {
  team: {
    ask: "Ask an owner to approve it with this command, or on their home page.",
    wait: "This page signs in when the owner approves it.",
  },
  single: {
    ask: "Type it on the home page of a browser where you are signed in, or approve it with this command.",
    wait: "This page signs in when you approve it.",
  },
};

type CodeProps = { code: string; expiresAt: number; single: boolean };

function CodeStep({ code, expiresAt, single }: CodeProps) {
  const text = single ? approveText.single : approveText.team;
  const until = (formatsMadeOnFirstUse.until ??= new Intl.DateTimeFormat(undefined, {
    timeStyle: "short",
  }));

  return (
    <div role="status" className="e-home-code">
      <p className="e-home-label">Your code</p>
      <p className="e-home-big">{code}</p>
      <p>{text.ask}</p>
      <CopyLine code={code} />
      <p>{text.wait}</p>
      <p className="e-home-note">The code works until {until.format(expiresAt)}.</p>
      <AnotherWay />
    </div>
  );
}

function CopyLine({ code }: { code: string }) {
  const copy = useRun(copyApproveCommand);

  return (
    <div className="e-home-copy">
      <code>easel users approve {code}</code>
      <button type="button" onClick={() => copy.run({ input: { code } })}>
        {copy.isSuccess ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

function Again({ text }: { text: string }) {
  const again = useRun(askAgain);

  return (
    <div role="status" className="e-home-code">
      <p>{text}</p>
      <button type="button" className="e-home-primary" onClick={() => again.run()}>
        Get a new code
      </button>
    </div>
  );
}

function FirstStep({ single }: { single: boolean }) {
  return single ? <NoNameStep /> : <NameStep />;
}

function Step({ single }: { single: boolean }) {
  const step = useData(signInStep);
  switch (step.kind) {
    case "name":
      return <FirstStep single={single} />;
    case "code":
      return <CodeStep code={step.code} expiresAt={step.expiresAt} single={single} />;
    case "lost":
      return <Again text="No answer from easel." />;
    case "denied":
      return <Again text="An owner denied the code." />;
    case "expired":
      return <Again text="The code ran out." />;
    case "slow":
      return (
        <Again text={`Too many tries. Wait ${Math.ceil(step.retryIn / 1000)} s, then try again.`} />
      );
    case "in":
      return <p role="status">Approved. Signing in.</p>;
  }
}

export function SignIn({ site }: { site: Site }) {
  return (
    <main className="e-home e-home-narrow">
      <h1>Sign in to easel</h1>
      <Step single={site.mode === "single"} />
    </main>
  );
}

function BadLink() {
  return (
    <main className="e-home e-home-narrow">
      <h1>This sign-in link does not work</h1>
      <p>
        A link works one time, for 5 minutes. Run <code>easel open</code> again.
      </p>
      <p>
        <Link to="/">Sign in with a code</Link>
      </p>
    </main>
  );
}

type AskProps = { link: string; name: string; now: string | null };

function AskToSignIn({ link, name, now }: AskProps) {
  const use = useRun(useSignInLink);
  if (use.isSuccess) {
    return (
      <main className="e-home e-home-narrow">
        <p role="status">Signing in.</p>
      </main>
    );
  }

  return (
    <main className="e-home e-home-narrow">
      <h1>Sign in as {name}</h1>
      <p>
        This link comes from <code>easel open</code>. Use it only if you ran that command.
      </p>
      {now !== null && now !== name ? (
        <p role="note">
          This browser is signed in as {now}. The button signs it in as {name}.
        </p>
      ) : null}
      <button
        type="button"
        className="e-home-primary"
        disabled={use.isPending}
        onClick={() => use.run({ input: { link } })}
      >
        Sign in as {name}
      </button>
    </main>
  );
}

export function OpenPage({ link }: { link: OpenLink }) {
  switch (link.kind) {
    case "bad":
      return <BadLink />;
    case "slow":
      return (
        <main className="e-home e-home-narrow">
          <p role="status">
            Too many tries. Wait {Math.ceil(link.retryIn / 1000)} s, then open the link again.
          </p>
        </main>
      );
    case "ask":
      return <AskToSignIn link={link.link} name={link.name} now={link.now} />;
  }
}

function Row({ row }: { row: HomeRow }) {
  const frames = `${row.frames} ${row.frames === 1 ? "frame" : "frames"}`;
  const pages = `${row.pages} ${row.pages === 1 ? "page" : "pages"}`;
  const when = (formatsMadeOnFirstUse.when ??= new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }));

  return (
    <li>
      <Link className="e-home-row" to="/c/$canvas" params={{ canvas: row.canvas }} reloadDocument>
        <span className="e-home-main">
          <span className="e-home-name">{row.name}</span>
          <span className="e-home-meta">
            {frames} · {pages} · changed {when.format(row.changed)}
          </span>
        </span>
        {row.inbox ? (
          <span className="e-home-inbox">
            <span aria-hidden="true">{row.inbox}</span>
            <span className="e-home-unseen">{row.inbox} wait for you</span>
          </span>
        ) : null}
      </Link>
    </li>
  );
}

function CanvasList({ list }: { list: readonly HomeRow[] }) {
  if (!list.length) {
    return (
      <p className="e-home-note">
        No canvases yet. An agent makes one with <code>easel canvas new &lt;name&gt;</code>.
      </p>
    );
  }

  const sorted = list.toSorted(
    (a, b) => Number(b.inbox > 0) - Number(a.inbox > 0) || b.changed - a.changed,
  );
  return (
    <ul className="e-home-list" aria-label="Canvases">
      {sorted.map((row) => (
        <Row key={row.canvas} row={row} />
      ))}
    </ul>
  );
}

type SlotProps = { row: WaitingCode; me: string; busy: boolean; approve: () => void };

function ApproveSlot({ row, me, busy, approve }: SlotProps) {
  if (row.name === "") return null;
  if (row.user && row.name !== me) {
    return <span className="e-home-meta">Only {row.name} can sign it in</span>;
  }

  return (
    <button
      type="button"
      className="e-home-primary"
      disabled={busy}
      aria-label={`Approve ${row.code} of ${row.name}`}
      onClick={approve}
    >
      Approve
    </button>
  );
}

function CodeRow({ row, me }: { row: WaitingCode; me: string }) {
  const approve = useRun(access.owner["users.approve"]);
  const deny = useRun(access.owner["users.deny"]);
  const busy = approve.isPending || deny.isPending;
  const who = row.name || "a browser";
  const from = row.browser ? "a browser" : "the CLI";
  const until = (formatsMadeOnFirstUse.until ??= new Intl.DateTimeFormat(undefined, {
    timeStyle: "short",
  }));

  return (
    <li className="e-home-wait">
      <span className="e-home-main">
        {row.name ? (
          <>
            <span className="e-home-name">{row.name}</span>
            <span className="e-home-meta">
              <code>{row.code}</code> · {from} · until {until.format(row.expiresAt)}
            </span>
          </>
        ) : (
          <>
            <code className="e-home-name">{row.code}</code>
            <span className="e-home-meta">
              {from} · until {until.format(row.expiresAt)}
            </span>
          </>
        )}
      </span>
      <span className="e-home-acts">
        <button
          type="button"
          disabled={busy}
          aria-label={`Deny ${row.code} of ${who}`}
          onClick={() => deny.run({ input: { code: row.code } })}
        >
          Deny
        </button>
        <ApproveSlot
          row={row}
          me={me}
          busy={busy}
          approve={() => approve.run({ input: { code: row.code, owner: false } })}
        />
      </span>
      {approve.error || deny.error ? <p role="alert">No answer. Try again.</p> : null}
    </li>
  );
}

type Approved = z.infer<(typeof ownerContracts)["users.approve"]["output"]>;

function TypedAnswer({ answer, failed }: { answer: Approved | undefined; failed: boolean }) {
  if (failed) return <p role="alert">No answer. Try again.</p>;
  switch (answer?.kind) {
    case undefined:
    case "approved":
      return null;
    case "theirs":
      return <p role="alert">Only {answer.name} can sign in with this code.</p>;
    case "single":
      return <p role="alert">This code asks for a new user. This easel has one person.</p>;
    case "gone":
      return <p role="alert">No code like this waits. Read the code on your device again.</p>;
  }
}

const codeLetter = `[${codeLetters}${codeLetters.toLowerCase()}]`;

const codePattern = `${codeLetter}{4}(?:\\s|-)?${codeLetter}{4}`;

function TypeCode() {
  const approve = useRun(access.owner["users.approve"]);

  return (
    <form
      className="e-home-type"
      onSubmit={(event) => {
        event.preventDefault();
        const typed = new FormData(event.currentTarget).get("code");
        if (typeof typed === "string") approve.run({ input: { code: typed, owner: false } });
      }}
    >
      <label htmlFor="e-home-type">Code on your device</label>
      <span className="e-home-type-line">
        <input
          id="e-home-type"
          name="code"
          placeholder="XXXX-XXXX"
          pattern={codePattern}
          autoComplete="one-time-code"
          autoCapitalize="characters"
          spellCheck={false}
          required
        />
        <button type="submit" className="e-home-primary" disabled={approve.isPending}>
          Approve
        </button>
      </span>
      <TypedAnswer answer={approve.data} failed={Boolean(approve.error)} />
    </form>
  );
}

function Codes({ me }: { me: string }) {
  const part = codesBoard.codes.where({});
  const list = useData(part);
  if (!list.length) return null;

  return (
    <section className="e-home-codes" aria-labelledby="e-home-codes">
      <h2 id="e-home-codes">Codes that wait for you</h2>
      {list.some((row) => row.name === "") ? <TypeCode /> : null}
      <ul className="e-home-list" aria-labelledby="e-home-codes">
        {list.map((row) => (
          <CodeRow key={row.code} row={row} me={me} />
        ))}
      </ul>
    </section>
  );
}

type ListedProps = { list: readonly HomeRow[]; ready: boolean; lost: boolean };

function Listed({ list, ready, lost }: ListedProps) {
  if (ready) return <CanvasList list={list} />;

  return (
    <p role="status" className="e-home-note">
      {lost ? "No answer from easel. It tries again." : "Opening"}
    </p>
  );
}

function HomeTitle({ project }: { project: string | null }) {
  return <h1>{project ?? "Canvases"}</h1>;
}

type HomeProps = { name: string; owner: boolean; site: Site };

function Home({ name, owner, site }: HomeProps) {
  const part = homeBoard.rows.where({});
  const list = useData(part);
  const state = useData(homeBoard.status(part));
  if (state?.status === "fault" && signedOut.safeParse(state.fault.payload).success) {
    return <SignIn site={site} />;
  }

  return (
    <main className="e-home">
      <header className="e-home-head">
        <HomeTitle project={site.project} />
        <Link to="/texts" className="e-home-texts">
          Texts
        </Link>
        <form method="post" action={authPaths.out} className="e-home-out">
          <span className="e-home-meta">{owner ? `${name} (owner)` : name}</span>
          <button type="submit">Sign out</button>
        </form>
      </header>
      {owner ? <Codes me={name} /> : null}
      <Listed list={list} ready={state?.status === "ready"} lost={state?.status === "fault"} />
    </main>
  );
}

export function HomePage({ who, site }: { who: Who; site: Site }) {
  switch (who.kind) {
    case "out":
      return <SignIn site={site} />;
    case "in":
      return <Home name={who.name} owner={who.owner} site={site} />;
  }
}
