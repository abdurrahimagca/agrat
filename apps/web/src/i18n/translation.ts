/** The same keys as the English texts. */
export type Translation<English> = { [Key in keyof English]: string };
