import { expect, test } from "vite-plus/test";

import { shareEnv } from "@/frames/share-env.server";

test("the share link keeps its limit of opens a minute unless EASEL_SHARE_OPENS_PER_MINUTE sets one, as the speed gate does: it opens one link from 127.0.0.1 more than 30 times in a minute", () => {
  expect(shareEnv.parse({})).toEqual({});
  expect(shareEnv.parse({ EASEL_SHARE_OPENS_PER_MINUTE: "10000" })).toEqual({
    opensPerMinute: 10_000,
  });
  expect(() => shareEnv.parse({ EASEL_SHARE_OPENS_PER_MINUTE: "0" })).toThrow();
  expect(() => shareEnv.parse({ EASEL_SHARE_OPENS_PER_MINUTE: "many" })).toThrow();
});
