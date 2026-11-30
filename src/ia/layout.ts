import { operation } from "@tinkered/core";
import { z } from "zod";

export const signedOutScreens: readonly string[] = ["open", "sign-in"];

export const signedOutRoles: readonly string[] = ["nobody"];

export const sectionNames: Readonly<Record<string, string>> = {
  open: "/open: a sign-in link",
  "sign-in": "/: sign in",
  home: "/: home",
};

export const iaLayout = operation({
  label: "ia.layout",
  input: z.object({
    screens: z.array(z.object({ name: z.string(), states: z.array(z.string()) })),
    roles: z.array(z.string()),
  }),
  run: (_, { input: { screens, roles } }) => ({
    pages: [
      {
        name: "First visit",
        sections: screens.map((screen) => ({
          name: sectionNames[screen.name] ?? screen.name,
          frames: roles
            .filter(
              (role) => !signedOutScreens.includes(screen.name) || signedOutRoles.includes(role),
            )
            .flatMap((role) =>
              screen.states.map((state) => ({
                key: `${role}.${screen.name}.${state
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, "-")
                  .replace(/^-|-$/g, "")}`,
                screen: screen.name,
                state,
                role,
              })),
            ),
        })),
      },
    ],
  }),
});
