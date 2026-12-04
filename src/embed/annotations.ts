import { operation } from "@tinkered/core";
import { z } from "zod";

export const annotationShape = z.object({
  id: z.string().regex(/^[0-9a-f]{8}$/, "an easel id: 8 hex"),
  view: z.string().min(1),
  base: z.string(),
  text: z.string(),
});

export const annotationList = z.array(annotationShape);

export type Annotation = z.infer<typeof annotationShape>;

export const annotationFindings = operation({
  label: "embed.annotationFindings",
  input: z.object({
    annotations: annotationList,
    where: z.record(z.string(), z.string()),
    text: z.string(),
  }),
  run: (_, { input: { annotations, where, text } }) => {
    const rows = text.split("\n");
    return annotations.flatMap((one) => {
      const line = Math.max(1, rows.findIndex((row) => row.includes(`"${one.id}"`)) + 1);
      const now = where[one.id];
      if (now === undefined) {
        const what = `${one.id} in ${one.view}: no element of design/copy has this id`;
        const fix = `close the annotation, or put it on an element of ${one.view}`;
        return [{ line, rule: "easel/annotation-gone", what, fix }];
      }

      if (now === one.view) {
        return [];
      }

      const what = `${one.id}: ${one.view} is now ${now}`;
      const fix = `write "view": "${now}" in the annotation, or move the element back`;
      return [{ line, rule: "easel/annotation-moved", what, fix }];
    });
  },
});
