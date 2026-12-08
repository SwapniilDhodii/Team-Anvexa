// STARTER LIST - team must review before use.

export interface DeliverableNounEntry {
  term: string;
  title: string;
  /** True for website-type deliverables fully supported by BriefReady. */
  websiteSupported: boolean;
  /**
   * True when this noun (e.g. "blog") counts as a standalone Deliverable only if
   * no primary site deliverable noun is present and it looks like the main build.
   */
  standaloneOnly: boolean;
}

// Ordered longest-first so multi-word nouns match before single words.
export const DELIVERABLE_NOUNS: DeliverableNounEntry[] = [
  {
    term: "e-commerce site",
    title: "E-commerce site",
    websiteSupported: true,
    standaloneOnly: false
  },
  {
    term: "ecommerce site",
    title: "E-commerce site",
    websiteSupported: true,
    standaloneOnly: false
  },
  {
    term: "portfolio site",
    title: "Portfolio site",
    websiteSupported: true,
    standaloneOnly: false
  },
  {
    term: "landing page",
    title: "Landing page",
    websiteSupported: true,
    standaloneOnly: false
  },
  {
    term: "online store",
    title: "Online store",
    websiteSupported: true,
    standaloneOnly: false
  },
  {
    term: "mobile app",
    title: "Mobile app",
    websiteSupported: false,
    standaloneOnly: false
  },
  {
    term: "web site",
    title: "Website",
    websiteSupported: true,
    standaloneOnly: false
  },
  {
    term: "web app",
    title: "Web app",
    websiteSupported: true,
    standaloneOnly: false
  },
  {
    term: "webpage",
    title: "Webpage",
    websiteSupported: true,
    standaloneOnly: false
  },
  {
    term: "website",
    title: "Website",
    websiteSupported: true,
    standaloneOnly: false
  },
  {
    term: "blog",
    title: "Blog",
    websiteSupported: true,
    standaloneOnly: true
  },
  {
    term: "logo",
    title: "Logo",
    websiteSupported: false,
    standaloneOnly: false
  }
];
