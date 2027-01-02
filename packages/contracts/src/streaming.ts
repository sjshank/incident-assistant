import z from "zod";

const runbookSourceSchema = z.object({
  sourcePath: z.string(),
  title: z.string(),
  section: z.string().nullable(),
  number: z.number().int().positive(),
});

// what does it mean ?
// This schema represents different types of streaming events that can occur.
// "status" events carry a message.
// "delta" events carry text updates.
// "done" events indicate completion.
// "error" events carry an error message.
// why discriminatedUnion ?
// We use a discriminated union to clearly differentiate between the different event types.
// The "type" field acts as the discriminator, allowing TypeScript and Zod to correctly infer the shape of each event.
export const streamEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("status"),
    message: z.string(),
  }),
  z.object({
    type: z.literal("delta"),
    text: z.string(),
  }),
  z.object({type: z.literal("done")}),
  z.object({
    type: z.literal("error"),
    error: z.string(),
  }),
  z.object({
    type: z.literal("sources"),
    sources: z.array(runbookSourceSchema),
  }),
]);

export type StreamEvent = z.infer<typeof streamEventSchema>;
