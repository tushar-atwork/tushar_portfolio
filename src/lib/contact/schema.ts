import { z } from "zod";
/** Pure contact-form rules shared by the browser form, the chatbot draft and the server. */

import { CONTACT_LIMITS } from "./limits.ts";
export { CONTACT_LIMITS };

// No control characters except tab/newline in the message; none at all in the name.
const NO_CONTROL = /^[^\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]*$/;
const NO_CONTROL_SINGLE_LINE = /^[^\u0000-\u001F\u007F]*$/;

export const contactInputSchema = z.strictObject({
  name: z.string().trim().min(1, "Please enter your name.").max(CONTACT_LIMITS.name).regex(NO_CONTROL_SINGLE_LINE, "Invalid characters."),
  email: z.email("Please enter a valid email address.").max(CONTACT_LIMITS.email),
  message: z
    .string()
    .trim()
    .min(CONTACT_LIMITS.messageMin, `Please write at least ${CONTACT_LIMITS.messageMin} characters.`)
    .max(CONTACT_LIMITS.messageMax)
    .regex(NO_CONTROL, "Invalid characters."),
});
export type ContactInput = z.infer<typeof contactInputSchema>;

/** Wire format from the browser: the content plus an anti-bot honeypot (must stay empty). */
export const contactRequestSchema = z.strictObject({
  ...contactInputSchema.shape,
  website: z.string().max(200).optional(),
});

export const sendRequestSchema = z.strictObject({
  ...contactRequestSchema.shape,
  token: z.string().min(20).max(2000),
});

export const MESSAGE_STATUSES = ["new", "read", "archived", "spam"] as const;
