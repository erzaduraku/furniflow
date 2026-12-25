/**
 * The hardware choices of a kitchen (handles, runners, hinges, legs) with their Albanian texts, shared by the cabinet
 * schema, the choosing rules, the price list import and the Hekurishtet screen.
 */

export const HANDLE_STYLES = ["gola", "bar", "edge", "knob", "push"] as const;
export const HANDLE_FINISH_IDS = ["black", "inox", "bronze", "graphite"] as const;
export const RUNNER_TYPES = ["ball", "undermount", "metalbox"] as const;
export const RUNNER_LOADS = [30, 40, 70] as const;
export const HINGE_TYPES = ["straight", "half", "inset", "wide"] as const;
export const LEG_TYPES = ["plastic", "metal"] as const;
export const PLINTH_FINISHES = ["alu", "black", "body"] as const;

export type HandleStyle = (typeof HANDLE_STYLES)[number];
export type HandleFinishId = (typeof HANDLE_FINISH_IDS)[number];
export type RunnerType = (typeof RUNNER_TYPES)[number];
export type RunnerLoad = (typeof RUNNER_LOADS)[number];
export type HingeType = (typeof HINGE_TYPES)[number];
export type LegType = (typeof LEG_TYPES)[number];
export type PlinthFinish = (typeof PLINTH_FINISHES)[number];

export type HandleChoice = { style: HandleStyle; finish: HandleFinishId };
export type RunnerChoice = { type: RunnerType; softClose: boolean; fullExtension: boolean; loadKg: RunnerLoad };
export type HingeChoice = { type: HingeType; softClose: boolean };
export type LegChoice = { type: LegType; plinth: PlinthFinish };

export type HardwareStyle = { handle?: HandleChoice; runner?: RunnerChoice; hinge?: HingeChoice; legs?: LegChoice };

export const DEFAULT_HANDLE: HandleChoice = { style: "bar", finish: "black" };
export const DEFAULT_RUNNER: RunnerChoice = { type: "undermount", softClose: true, fullExtension: true, loadKg: 40 };
export const DEFAULT_HINGE: HingeChoice = { type: "straight", softClose: true };
export const DEFAULT_LEGS: LegChoice = { type: "plastic", plinth: "alu" };

type Option = { label: string; description: string };

export const HANDLE_OPTIONS: Record<HandleStyle, Option & { lineName: string }> = {
  gola: { label: "Pa doreza · profil gola", description: "profil alumini në krye të frontit", lineName: "Profil gola alumini" },
  bar: { label: "Shufër", description: "128 · 160 · 192 · 320 mm", lineName: "Dorezë shufër" },
  edge: { label: "Profil në buzë", description: "kapet nga buza e sipërme", lineName: "Profil në buzë" },
  knob: { label: "Pullë", description: "e rrumbullakët, Ø 30 mm", lineName: "Pullë Ø 30 mm" },
  push: { label: "Shtyje dhe hapet", description: "mekanizëm pa dorezë", lineName: "Mekanizëm shtyje-hape" },
};

export const HANDLE_FINISH_OPTIONS: Record<HandleFinishId, { label: string; color: string }> = {
  black: { label: "E zezë mat", color: "#1e1e1e" },
  inox: { label: "Inoks", color: "#b8bbbe" },
  bronze: { label: "Bronz", color: "#8a6a43" },
  graphite: { label: "Grafit", color: "#4a4b4d" },
};

export const RUNNER_OPTIONS: Record<RunnerType, Option & { lineName: string; recommended?: true }> = {
  ball: { label: "Shina me sfera", description: "anësore, hapje e plotë · ekonomike", lineName: "Shinë me sfera" },
  undermount: { label: "Shina nën sirtar", description: "hapje e plotë, mbyllje e butë · nuk duken", lineName: "Shina nën sirtar", recommended: true },
  metalbox: { label: "Kuti metalike me anë të holla", description: "sirtari dhe shinat bashkë · për lavaman e furrë", lineName: "Kuti metalike sirtari" },
};

export const HINGE_OPTIONS: Record<HingeType, Option & { lineName: string }> = {
  straight: { label: "E drejtë", description: "dera mbulon gjithë anësoren · më e zakonshmja", lineName: "Mentesha e drejtë" },
  half: { label: "Me gungë", description: "dy dyer mbi një anësore të përbashkët", lineName: "Mentesha me gungë" },
  inset: { label: "Dopio gungë", description: "dera brenda korpusit", lineName: "Mentesha dopio gungë" },
  wide: { label: "155°", description: "për kutinë e qoshes dhe pranë murit", lineName: "Mentesha 155°" },
};

export const LEG_OPTIONS: Record<LegType, Option & { lineName: string }> = {
  plastic: { label: "Këmbë plastike 100 mm", description: "rregullohen 95–115 mm · 4 për kuti", lineName: "Këmbë plastike" },
  metal: { label: "Këmbë metalike", description: "për kuti pa bazament", lineName: "Këmbë metalike" },
};

export const PLINTH_OPTIONS: Record<PlinthFinish, string> = { alu: "Alumin", black: "I zi", body: "Si korpusi" };
