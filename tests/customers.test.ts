import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import type { z } from "zod";

import type { TablesInsert, TablesUpdate } from "@/types/database";

// ---------------------------------------------------------------- module mocks
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new RedirectError(url);
  }),
}));

const session = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/auth/session", () => session);

const supabaseServer = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => supabaseServer);

class RedirectError extends Error {
  constructor(readonly url: string) {
    super(`redirect:${url}`);
  }
}

import { archiveCustomer, createCustomer, updateCustomer } from "@/features/customers/actions/customer-actions";
import {
  buildCustomerSearchFilters,
  getCustomer,
  listCustomers,
} from "@/features/customers/queries/customer-queries";
import { customerFormSchema, toCustomerInsert } from "@/features/customers/schemas/customer-form";
import {
  CUSTOMER_PAGE_SIZE,
  customerListHref,
  parseCustomerSearch,
} from "@/features/customers/schemas/customer-search";

// ---------------------------------------------------------------- fake Supabase client
type Call = [method: string, ...args: unknown[]];
type Result = { data?: unknown; count?: number | null; error?: { code: string; message?: string } | null };

/** Records every builder call per table; awaiting a chain resolves to the next queued result for that table. */
function fakeSupabase(results: Record<string, Result[]> = {}) {
  const calls: Record<string, Call[][]> = {};
  const from = vi.fn((table: string) => {
    const chain: Call[] = [];
    (calls[table] ??= []).push(chain);
    const builder: Record<string, unknown> = new Proxy(
      {},
      {
        get(_, prop: string) {
          if (prop === "then") {
            const result = results[table]?.shift() ?? { data: [], count: 0, error: null };
            return (resolve: (value: Result) => unknown) => resolve({ error: null, ...result });
          }
          return (...args: unknown[]) => {
            chain.push([prop, ...args]);
            return builder;
          };
        },
      },
    );
    return builder;
  });
  return { client: { from, rpc: vi.fn() }, calls };
}

const uuid = "8f14e45f-ceea-467a-9575-6c6b4a1f1b11";
const admin = { id: "a", email: "a@x.io", fullName: null, isActive: true, roles: ["admin"] };
const validInput = {
  first_name: " Ana ",
  last_name: "Krasniqi",
  email: " Ana@Example.COM ",
  phone: "00383  44 123 456",
  address_line1: "",
  city: "Prishtina",
  internal_notes: "",
};

const methods = (chain: Call[]) => chain.map(([method]) => method);
const find = (chain: Call[], method: string) => chain.filter(([m]) => m === method).map(([, ...args]) => args);

beforeEach(() => {
  vi.clearAllMocks();
  session.getCurrentUser.mockResolvedValue(admin);
});

// ---------------------------------------------------------------- validation
describe("customerFormSchema", () => {
  it("normalizes input", () => {
    expect(customerFormSchema.parse(validInput)).toEqual({
      first_name: "Ana",
      last_name: "Krasniqi",
      email: "ana@example.com",
      phone: "+383 44 123 456",
      address_line1: null,
      city: "Prishtina",
      internal_notes: null,
    });
  });

  it("requires first and last name", () => {
    const result = customerFormSchema.safeParse({ first_name: "  ", last_name: "" });
    expect(result.error?.issues.map((issue) => issue.path[0]).sort()).toEqual(["first_name", "last_name"]);
  });

  it.each([
    [{ email: "not-an-email" }, "email"],
    [{ phone: "call me" }, "phone"],
    [{ phone: "12" }, "phone"],
    [{ first_name: "x".repeat(101) }, "first_name"],
    [{ internal_notes: "x".repeat(5001) }, "internal_notes"],
  ])("rejects %j", (override, field) => {
    const result = customerFormSchema.safeParse({ ...validInput, ...override });
    expect(result.error?.issues[0]?.path[0]).toBe(field);
  });

  it("accepts common phone formats", () => {
    for (const phone of ["+383 44 123 456", "(044) 123-456", "044.123.456"]) {
      expect(customerFormSchema.safeParse({ ...validInput, phone }).success).toBe(true);
    }
  });

  it("derives the display name and stays compatible with database types", () => {
    const row = toCustomerInsert(customerFormSchema.parse(validInput));
    expect(row.name).toBe("Ana Krasniqi");
    expectTypeOf(row).toExtend<TablesInsert<"customers">>();
    expectTypeOf<z.output<typeof customerFormSchema>>().toExtend<TablesUpdate<"customers">>();
  });
});

// ---------------------------------------------------------------- search params
describe("customer search params", () => {
  it("falls back to defaults for missing or invalid values", () => {
    expect(parseCustomerSearch({})).toEqual({ q: "", city: "", sort: "newest", page: 1 });
    expect(parseCustomerSearch({ sort: "evil", page: "-3", q: ["  ana ", "x"] })).toEqual({
      q: "ana",
      city: "",
      sort: "newest",
      page: 1,
    });
    expect(parseCustomerSearch({ page: "2.5" }).page).toBe(1);
    expect(parseCustomerSearch({ page: "4", sort: "name", city: "Peja" })).toMatchObject({ page: 4, sort: "name", city: "Peja" });
  });

  it("builds list URLs without default values", () => {
    expect(customerListHref({ q: "", sort: "newest", page: 1 })).toBe("/customers");
    expect(customerListHref({ q: "a b", city: "Peja", sort: "name", page: 3 })).toBe(
      "/customers?q=a+b&city=Peja&sort=name&page=3",
    );
  });
});

// ---------------------------------------------------------------- queries
describe("buildCustomerSearchFilters", () => {
  it("searches first name, last name, email, phone and city for every word", () => {
    expect(buildCustomerSearchFilters(" ana  kra ")).toEqual([
      'first_name.ilike."%ana%",last_name.ilike."%ana%",email.ilike."%ana%",phone.ilike."%ana%",city.ilike."%ana%"',
      'first_name.ilike."%kra%",last_name.ilike."%kra%",email.ilike."%kra%",phone.ilike."%kra%",city.ilike."%kra%"',
    ]);
    expect(buildCustomerSearchFilters("   ")).toEqual([]);
  });

  it("escapes LIKE wildcards and filter syntax", () => {
    const [filter] = buildCustomerSearchFilters('50%_a,b)"');
    expect(filter.split(",ilike")[0]).toContain('first_name.ilike."%50\\\\%\\\\_a,b)\\"%"');
  });

  it("limits the number of terms", () => {
    expect(buildCustomerSearchFilters("a b c d e f g")).toHaveLength(5);
  });
});

describe("listCustomers", () => {
  it("excludes archived customers and paginates server-side", async () => {
    const { client, calls } = fakeSupabase({ customers: [{ data: [{ id: "1" }], count: 45 }] });
    const result = await listCustomers(client as never, parseCustomerSearch({ page: "3" }));

    const chain = calls.customers[0];
    expect(find(chain, "select")[0]).toEqual([expect.any(String), { count: "exact" }]);
    expect(find(chain, "is")).toContainEqual(["deleted_at", null]);
    expect(find(chain, "range")).toEqual([[2 * CUSTOMER_PAGE_SIZE, 3 * CUSTOMER_PAGE_SIZE - 1]]);
    expect(result).toMatchObject({ total: 45, page: 3, pageCount: 3, outOfRange: false });
  });

  it("applies search and city filters", async () => {
    const { client, calls } = fakeSupabase();
    await listCustomers(client as never, parseCustomerSearch({ q: "ana k", city: "Peja" }));

    const chain = calls.customers[0];
    expect(find(chain, "or")).toHaveLength(2);
    expect(find(chain, "eq")).toEqual([["city", "Peja"]]);
  });

  it.each([
    ["newest", [["created_at", { ascending: false }], ["id"]]],
    ["oldest", [["created_at", { ascending: true }], ["id"]]],
    ["name", [["last_name"], ["first_name"], ["id"]]],
  ])("sorts by %s", async (sort, expected) => {
    const { client, calls } = fakeSupabase();
    await listCustomers(client as never, parseCustomerSearch({ sort }));
    expect(find(calls.customers[0], "order")).toEqual(expected);
  });

  it("reports pages past the end instead of failing", async () => {
    const { client } = fakeSupabase({ customers: [{ data: null, count: null, error: { code: "PGRST103" } }] });
    const result = await listCustomers(client as never, parseCustomerSearch({ page: "99" }));
    expect(result).toMatchObject({ customers: [], outOfRange: true });
  });

  it("throws on other errors", async () => {
    const { client } = fakeSupabase({ customers: [{ data: null, error: { code: "XX000" } }] });
    await expect(listCustomers(client as never, parseCustomerSearch({}))).rejects.toThrow("Failed to load customers");
  });
});

describe("getCustomer", () => {
  it("does not query for malformed ids", async () => {
    const { client } = fakeSupabase();
    expect(await getCustomer(client as never, "not-a-uuid")).toBeNull();
    expect(client.from).not.toHaveBeenCalled();
  });

  it("loads the active customer with non-deleted projects", async () => {
    const { client, calls } = fakeSupabase({ customers: [{ data: { id: uuid, projects: [] } }] });
    expect(await getCustomer(client as never, uuid)).toEqual({ id: uuid, projects: [] });
    const chain = calls.customers[0];
    expect(find(chain, "select")[0][0]).toContain("projects(id, code, name, status, project_type, created_at, updated_at)");
    expect(find(chain, "is")).toEqual([["deleted_at", null], ["projects.deleted_at", null]]);
  });
});

// ---------------------------------------------------------------- actions
describe("customer actions: authorization", () => {
  it.each([
    ["signed out", null],
    ["employee", { ...admin, roles: ["employee"] }],
    ["client", { ...admin, roles: ["client"] }],
    ["deactivated admin", { ...admin, isActive: false }],
  ])("rejects %s users before touching the database", async (_, user) => {
    session.getCurrentUser.mockResolvedValue(user);
    const expected = { error: "You do not have permission to manage customers." };
    expect(await createCustomer(validInput)).toEqual(expected);
    expect(await updateCustomer(uuid, validInput)).toEqual(expected);
    expect(await archiveCustomer(uuid)).toEqual(expected);
    expect(supabaseServer.createClient).not.toHaveBeenCalled();
  });

  it("maps RLS rejections to a permission error", async () => {
    const { client } = fakeSupabase({ customers: [{ data: null, error: { code: "42501" } }] });
    supabaseServer.createClient.mockResolvedValue(client);
    expect(await createCustomer(validInput)).toEqual({ error: "You do not have permission to manage customers." });
  });
});

describe("createCustomer", () => {
  it("inserts normalized data and redirects to the new customer", async () => {
    const { client, calls } = fakeSupabase({ customers: [{ data: { id: uuid } }] });
    supabaseServer.createClient.mockResolvedValue(client);

    await expect(createCustomer(validInput)).rejects.toThrow(`redirect:/customers/${uuid}`);
    const [insert] = find(calls.customers[0], "insert")[0];
    expect(insert).toMatchObject({ first_name: "Ana", name: "Ana Krasniqi", email: "ana@example.com", address_line1: null });
    expect(insert).not.toHaveProperty("created_by");
  });

  it("returns field errors for invalid input without a database call", async () => {
    const result = await createCustomer({ ...validInput, first_name: "", email: "bad" });
    expect(Object.keys(result.fieldErrors ?? {}).sort()).toEqual(["email", "first_name"]);
    expect(supabaseServer.createClient).not.toHaveBeenCalled();
  });

  it("reports duplicate emails on the email field", async () => {
    const { client } = fakeSupabase({ customers: [{ data: null, error: { code: "23505" } }] });
    supabaseServer.createClient.mockResolvedValue(client);
    expect(await createCustomer(validInput)).toEqual({
      fieldErrors: { email: "Another customer already uses this email address." },
    });
  });
});

describe("updateCustomer", () => {
  it("updates only the active customer and redirects to it", async () => {
    const { client, calls } = fakeSupabase({ customers: [{ data: { id: uuid } }] });
    supabaseServer.createClient.mockResolvedValue(client);

    await expect(updateCustomer(uuid, { ...validInput, city: "" })).rejects.toThrow(`redirect:/customers/${uuid}`);
    const chain = calls.customers[0];
    expect(find(chain, "update")[0][0]).toMatchObject({ first_name: "Ana", city: null });
    expect(find(chain, "eq")).toEqual([["id", uuid]]);
    expect(find(chain, "is")).toEqual([["deleted_at", null]]);
  });

  it("reports missing or archived customers", async () => {
    const { client } = fakeSupabase({ customers: [{ data: null, error: { code: "PGRST116" } }] });
    supabaseServer.createClient.mockResolvedValue(client);
    expect((await updateCustomer(uuid, validInput)).error).toMatch(/no longer exists/);
    expect((await updateCustomer("nope", validInput)).error).toMatch(/no longer exists/);
  });
});

describe("archiveCustomer", () => {
  it("refuses while the customer has open projects", async () => {
    const { client, calls } = fakeSupabase({ projects: [{ count: 2 }] });
    supabaseServer.createClient.mockResolvedValue(client);

    expect((await archiveCustomer(uuid)).error).toMatch(/2 open projects/);
    expect(find(calls.projects[0], "in")[0]).toEqual(["status", ["draft", "designing", "waiting_for_client_approval", "approved", "in_production", "ready_for_installation", "installed"]]);
    expect(calls.customers).toBeUndefined();
  });

  it("soft-deletes instead of deleting and redirects to the list", async () => {
    const { client, calls } = fakeSupabase({ projects: [{ count: 0 }], customers: [{ data: { id: uuid } }] });
    supabaseServer.createClient.mockResolvedValue(client);

    await expect(archiveCustomer(uuid)).rejects.toThrow("redirect:/customers");
    const chain = calls.customers[0];
    expect(methods(chain)).not.toContain("delete");
    expect(find(chain, "update")[0][0]).toEqual({ deleted_at: expect.any(String) });
    expect(find(chain, "is")).toEqual([["deleted_at", null]]);
  });
});
