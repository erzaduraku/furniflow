/**
 * Workshop glossary (Albanian). Always use these words in the UI:
 * "sirtar" (never "fiok"), "Banaku" (never "Pllaka e punës"),
 * "Hekurishtet" for handles/runners/hinges/legs ("Pajisje" means appliances only).
 */
export const TERMS = {
  drawer: "Sirtar",
  drawers: "Sirtarët",
  drawerRunners: "Shinat e sirtarëve",
  countertop: "Banaku",
  hardware: "Hekurishtet",
  handles: "Dorezat",
  runners: "Shina",
  hinges: "Menteshat",
  legs: "Këmbë",
  plinth: "Bazamenti",
  fronts: "Frontet",
  carcass: "Trupi",
  appliances: "Pajisjet",
  edgeBanding: "Kantimi",
} as const;

/** "1 sirtar", "3 sirtarë". */
export const drawerCount = (n: number) => `${n} ${n === 1 ? "sirtar" : "sirtarë"}`;
