import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { expect, onTestFinished, test } from "vite-plus/test";

import { easelStage, markColor, markStyle } from "@/embed/stage";

async function stageWith(marks: readonly string[]) {
  const scope = await createScope({
    capsules: [exits({ store: localStorage }), easelStage({ marks })],
  }).ready;
  onTestFinished(async () => {
    await scope.close();
    for (const style of document.head.querySelectorAll("style[data-easel-marks]")) {
      style.remove();
    }
  });
  return scope;
}

function element(id: string) {
  const made = document.body.appendChild(document.createElement("span"));
  made.dataset.easelId = id;
  made.textContent = id;
  onTestFinished(() => made.remove());
  return made;
}

function outlineColor(of: HTMLElement) {
  const probe = document.body.appendChild(document.createElement("i"));
  probe.style.color = markColor;
  const expected = getComputedStyle(probe).color;
  probe.remove();
  return {
    now: getComputedStyle(of).outlineColor,
    expected,
    width: getComputedStyle(of).outlineWidth,
  };
}

test("the stage of a frame draws an outline on each element that an annotation names, and on no other", async () => {
  const named = element("0a1b2c3d");
  const other = element("99998888");
  await stageWith(["0a1b2c3d"]);

  const seen = outlineColor(named);
  expect(seen.now).toBe(seen.expected);
  expect(seen.width).toBe("2px");
  expect(getComputedStyle(other).outlineStyle).toBe("none");
});

test("an outline shows also on an element whose own style removes the outline", async () => {
  const rule = document.head.appendChild(document.createElement("style"));
  rule.textContent = ".plain { outline: none; }";
  onTestFinished(() => rule.remove());
  const named = element("0a1b2c3e");
  named.className = "plain";

  await stageWith(["0a1b2c3e"]);

  expect(outlineColor(named).width).toBe("2px");
});

test("a mark takes only easel ids, so a list with none of them draws nothing", async () => {
  const scope = await stageWith([]);

  expect(await scope.run(markStyle, { input: ['x"] body { display: none } [a="'] })).toEqual({
    kind: "unmarked",
  });
  expect(await scope.run(markStyle, { input: ["0a1b2c3d", "bad"] })).toEqual({
    kind: "marked",
    count: 1,
  });
  expect(document.head.querySelectorAll("style[data-easel-marks]")).toHaveLength(1);
});
