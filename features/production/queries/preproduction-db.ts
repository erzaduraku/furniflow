/** The pre-production migrations are not applied to this database: missing table or function. */
export const isMissingSchema = (code: string | undefined) => code === "PGRST205" || code === "42P01" || code === "PGRST202";
