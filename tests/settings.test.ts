import { describe, expect, it } from "vitest";

import { WORKSHOP_MATERIALS } from "@/engines/cabinet";
import { formatBytes, FREE_PLAN_LIMITS, spaceMeter } from "@/features/settings/space";
import { workshopStandardRows } from "@/features/settings/standard";

describe("space meter", () => {
  it("warns from 80 % of the limit", () => {
    expect(spaceMeter(79, 100)).toEqual({ percent: 79, warn: false });
    expect(spaceMeter(80, 100)).toEqual({ percent: 80, warn: true });
    expect(spaceMeter(130, 100)).toEqual({ percent: 130, warn: true });
    expect(spaceMeter(0, FREE_PLAN_LIMITS.databaseBytes)).toEqual({ percent: 0, warn: false });
  });

  it("formats sizes", () => {
    expect(formatBytes(FREE_PLAN_LIMITS.databaseBytes)).toBe("500 MB");
    expect(formatBytes(FREE_PLAN_LIMITS.storageBytes)).toBe("1 GB");
    expect(formatBytes(512 * 1024)).toBe("512 KB");
  });
});

describe("workshop standard", () => {
  it("names the body board and lists the five parts in order", () => {
    const rows = workshopStandardRows((id) => (id === WORKSHOP_MATERIALS.body ? "Iverica e bardhë" : null));
    expect(rows.map((r) => r.label)).toEqual(["Trupi", "Frontet", "Banaku", "Bazamenti", "Kantimi"]);
    expect(rows[0].value).toBe("Iverica e bardhë");
  });

  it("shows a dash when the board is not in the catalog", () => {
    expect(workshopStandardRows(() => null)[0].value).toBe("—");
  });
});
