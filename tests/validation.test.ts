import { describe, expect, expectTypeOf, it } from "vitest";
import type { z } from "zod";

import { signInSchema } from "@/lib/validation/auth";
import { customerInsertSchema, customerUpdateSchema } from "@/lib/validation/customer";
import { profileUpdateSchema } from "@/lib/validation/profile";
import { projectInsertSchema, projectUpdateSchema } from "@/lib/validation/project";
import {
  obstacleInsertSchema,
  openingInsertSchema,
  roomInsertSchema,
  roomUpdateSchema,
  wallInsertSchema,
} from "@/lib/validation/room";
import type { TablesInsert, TablesUpdate } from "@/types/database";

const uuid = "8f14e45f-ceea-467a-9575-6c6b4a1f1b11";

// Validated output must be insertable as-is: keeps Zod schemas and generated DB types in sync.
describe("schema output matches database types", () => {
  it("is assignable to the generated Insert/Update types", () => {
    expectTypeOf<z.output<typeof customerInsertSchema>>().toExtend<TablesInsert<"customers">>();
    expectTypeOf<z.output<typeof projectInsertSchema>>().toExtend<TablesInsert<"projects">>();
    expectTypeOf<z.output<typeof projectUpdateSchema>>().toExtend<TablesUpdate<"projects">>();
    expectTypeOf<z.output<typeof profileUpdateSchema>>().toExtend<TablesUpdate<"profiles">>();
    expectTypeOf<z.output<typeof roomInsertSchema>>().toExtend<TablesInsert<"rooms">>();
    expectTypeOf<z.output<typeof wallInsertSchema>>().toExtend<TablesInsert<"walls">>();
    expectTypeOf<z.output<typeof openingInsertSchema>>().toExtend<TablesInsert<"room_openings">>();
    expectTypeOf<z.output<typeof obstacleInsertSchema>>().toExtend<TablesInsert<"room_obstacles">>();
  });
});

describe("signInSchema", () => {
  it("normalizes the email", () => {
    expect(signInSchema.parse({ email: "  Admin@Example.COM ", password: "x" }).email).toBe(
      "admin@example.com",
    );
  });

  it("rejects invalid email and empty password", () => {
    const result = signInSchema.safeParse({ email: "nope", password: "" });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path[0]).sort()).toEqual(["email", "password"]);
  });
});

describe("customerInsertSchema", () => {
  it("turns blank optional fields into null, upper-cases the country and derives the name", () => {
    const parsed = customerInsertSchema.parse({ first_name: " Ana ", last_name: "Krasniqi", email: "", country_code: "xk" });
    expect(parsed).toMatchObject({
      first_name: "Ana",
      name: "Ana Krasniqi",
      email: null,
      country_code: "XK",
      customer_type: "individual",
    });
  });

  it("requires first and last name", () => {
    expect(customerInsertSchema.safeParse({ first_name: "   ", last_name: "K" }).success).toBe(false);
    expect(customerInsertSchema.safeParse({ first_name: "Ana" }).success).toBe(false);
  });
});

describe("projectInsertSchema", () => {
  it("normalizes the code and defaults the status", () => {
    const parsed = projectInsertSchema.parse({ customer_id: uuid, code: "ff-2026-01", name: "Kitchen" });
    expect(parsed.code).toBe("FF-2026-01");
    expect(parsed.status).toBe("draft");
  });

  it("rejects unknown statuses and malformed codes", () => {
    expect(projectInsertSchema.safeParse({ customer_id: uuid, code: "-X", name: "A" }).success).toBe(false);
    expect(
      projectInsertSchema.safeParse({ customer_id: uuid, code: "AB", name: "A", status: "done" }).success,
    ).toBe(false);
  });

  it("does not allow changing customer or code on update", () => {
    expect(projectUpdateSchema.parse({ customer_id: uuid, code: "X1", name: "B" })).toEqual({ name: "B" });
  });

  it("does not reset omitted fields to defaults on partial updates", () => {
    expect(projectUpdateSchema.parse({})).toEqual({});
    expect(roomUpdateSchema.parse({ name: "Kitchen" })).toEqual({ name: "Kitchen" });
    expect(customerUpdateSchema.parse({})).toEqual({});
  });
});

describe("room geometry schemas", () => {
  it("accepts integer millimeters and rejects fractions", () => {
    expect(roomInsertSchema.safeParse({ project_id: uuid, name: "Kitchen", ceiling_height_mm: 2600 }).success).toBe(true);
    expect(roomInsertSchema.safeParse({ project_id: uuid, name: "Kitchen", ceiling_height_mm: 2600.5 }).success).toBe(false);
    expect(roomInsertSchema.safeParse({ project_id: uuid, name: "Kitchen", ceiling_height_mm: 500 }).success).toBe(false);
  });

  it("rejects zero-length walls", () => {
    const wall = { room_id: uuid, sequence: 0, start_x_mm: 0, start_y_mm: 0, end_x_mm: 0, end_y_mm: 0 };
    expect(wallInsertSchema.safeParse(wall).success).toBe(false);
    expect(wallInsertSchema.safeParse({ ...wall, end_x_mm: 3000 }).success).toBe(true);
  });

  it("validates openings", () => {
    const opening = { wall_id: uuid, opening_type: "door", offset_mm: 300, width_mm: 900, height_mm: 2100 };
    expect(openingInsertSchema.parse(opening)).toMatchObject({ sill_height_mm: 0, properties: {} });
    expect(openingInsertSchema.safeParse({ ...opening, width_mm: 10 }).success).toBe(false);
    expect(openingInsertSchema.safeParse({ ...opening, opening_type: "hatch" }).success).toBe(false);
  });

  it("validates obstacles", () => {
    const obstacle = {
      room_id: uuid,
      obstacle_type: "pipe",
      x_mm: 100,
      y_mm: -50,
      width_mm: 50,
      depth_mm: 50,
      height_mm: 2600,
    };
    expect(obstacleInsertSchema.parse(obstacle)).toMatchObject({ z_mm: 0, rotation_deg: 0 });
    expect(obstacleInsertSchema.safeParse({ ...obstacle, rotation_deg: 360 }).success).toBe(false);
    expect(obstacleInsertSchema.safeParse({ ...obstacle, width_mm: 0 }).success).toBe(false);
  });
});

describe("profileUpdateSchema", () => {
  it("only accepts https avatar URLs", () => {
    expect(profileUpdateSchema.safeParse({ avatar_url: "javascript:alert(1)" }).success).toBe(false);
    expect(profileUpdateSchema.safeParse({ avatar_url: "https://example.com/a.png" }).success).toBe(true);
  });

  it("does not expose protected fields", () => {
    expect(profileUpdateSchema.parse({ full_name: "Ana", is_active: false, email: "x@y.z" })).toEqual({
      full_name: "Ana",
    });
  });
});
