export type SearchHit = {
  id: string;
  href: string;
  title: string;
  subtitle: string;
};

export type SearchResults = {
  projects: SearchHit[];
  customers: SearchHit[];
  quotations: SearchHit[];
};

export const EMPTY_SEARCH_RESULTS: SearchResults = { projects: [], customers: [], quotations: [] };
