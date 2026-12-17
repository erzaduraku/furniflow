// User-facing strings of the staff app shell (sidebar, header, user menu).

export const NAV_LABELS = {
  home: "Ballina",
  projects: "Projektet",
  customers: "Klientët",
  calendar: "Kalendari",
  production: "Punëtoria",
  settings: "Cilësimet",
  portal: "Projektet e mia",
  newProject: "Projekt i ri",
  mainNavigation: "Navigimi kryesor",
  toggleSidebar: "Hap ose mbyll menunë",
} as const;

export const HEADER_LABELS = {
  notifications: "Njoftimet",
  notificationsUnread: (count: number) => `Njoftimet, ${count} të palexuara`,
  userMenu: "Menuja e përdoruesit",
  signOut: "Dil",
  noRole: "Pa rol",
} as const;

export const CALENDAR_PLACEHOLDER = {
  title: "Kalendari",
  description: "Matjet, takimet dhe montimet e javës do të shfaqen këtu.",
} as const;
