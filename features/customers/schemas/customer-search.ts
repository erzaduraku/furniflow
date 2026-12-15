import { z } from "zod";

export const CUSTOMER_SORTS = ["newest", "oldest", "name"] as const;
export type CustomerSort = (typeof CUSTOMER_SORTS)[number];
export const CUSTOMER_PAGE_SIZE = 20;

const firstValue = (value: unknown) => (Array.isArray(value) ? value[0] : value);

/** URL search params for the customer list. Invalid values fall back to defaults instead of erroring. */
export const customerSearchSchema = z.object({
  q: z.preprocess(firstValue, z.string().trim().max(100).catch("")).default(""),
  city: z.preprocess(firstValue, z.string().trim().max(120).catch("")).default(""),
  sort: z.preprocess(firstValue, z.enum(CUSTOMER_SORTS).catch("newest")).default("newest"),
  page: z.preprocess(firstValue, z.coerce.number().int().min(1).max(100_000).catch(1)).default(1),
});

export type CustomerSearchParams = z.output<typeof customerSearchSchema>;

export function parseCustomerSearch(params: Record<string, string | string[] | undefined>): CustomerSearchParams {
  return customerSearchSchema.parse(params);
}

/** Builds a /customers URL, omitting default values. */
export function customerListHref(params: Partial<CustomerSearchParams>): string {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.city) search.set("city", params.city);
  if (params.sort && params.sort !== "newest") search.set("sort", params.sort);
  if (params.page && params.page > 1) search.set("page", String(params.page));
  const query = search.toString();
  return query ? `/customers?${query}` : "/customers";
}
