export type StationId = "projects" | "experience" | "ai-lab" | "skills" | "about";

/** One published thing: a slab in the 3D world, and the glass card that opens for it. */
export type ShowcaseItem = {
  key: string;
  station: StationId;
  /** Small label above the title, e.g. "Project". */
  kicker: string;
  title: string;
  /** The short description. */
  text: string;
  /** One line in small capitals under the description. */
  note: string;
  tags: string[];
  image: string | null;
  links: Array<{ label: string; href: string }>;
};
