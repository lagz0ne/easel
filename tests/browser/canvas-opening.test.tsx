import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

import { openingNoHold } from "@/routes";

const routerMinimumHoldMs = 500;
const pageShownSoonMs = 250;

test("a canvas or share link shows its page as soon as its loader answers: the Opening view holds no minimum time", async () => {
  const loader = { answer: (value: string) => value };
  const answered = new Promise<string>((resolve) => {
    loader.answer = (value) => {
      resolve(value);
      return value;
    };
  });
  const root = createRootRoute();
  const link = createRoute({
    getParentRoute: () => root,
    path: "/c/$canvas",
    loader: () => answered,
    ...openingNoHold,
    component: () => <p>the canvas page</p>,
  });
  const router = createRouter({
    routeTree: root.addChildren([link]),
    history: createMemoryHistory({ initialEntries: ["/c/product"] }),
  });
  const view = createRoot(document.body.appendChild(document.createElement("div")));
  onTestFinished(() => view.unmount());
  view.render(<RouterProvider router={router} />);

  await expect.element(page.getByText("Opening the link")).toBeInTheDocument();
  const answeredAt = performance.now();
  loader.answer("in");
  await expect.element(page.getByText("the canvas page")).toBeInTheDocument();

  expect(performance.now() - answeredAt).toBeLessThan(pageShownSoonMs);
  expect(pageShownSoonMs).toBeLessThan(routerMinimumHoldMs);
});
