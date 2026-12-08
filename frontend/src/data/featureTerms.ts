// STARTER LIST - team must review before use.

export interface FeatureTermEntry {
  key: string;
  title: string;
  /** Synonym phrases ordered longest-first when scanned. */
  aliases: string[];
  followUp: string | null;
}

export const FEATURE_TERMS: FeatureTermEntry[] = [
  {
    key: "contact form",
    title: "Contact form",
    aliases: ["contact form", "inquiry form", "enquiry form"],
    followUp: "Fields and where messages go are not stated."
  },
  {
    key: "login",
    title: "Login",
    aliases: [
      "user account",
      "registration",
      "sign in",
      "sign up",
      "log in",
      "login"
    ],
    followUp: "Who can log in and what they can do is not stated."
  },
  {
    key: "payment",
    title: "Payment",
    aliases: ["online payment", "shopping cart", "checkout", "payments", "payment", "cart", "shop"],
    followUp: "Payment provider and accepted currencies are not stated."
  },
  {
    key: "booking",
    title: "Booking",
    aliases: ["appointment", "reservation", "booking"],
    followUp: "Booking rules, slots, and confirmations are not stated."
  },
  {
    key: "blog",
    title: "Blog",
    aliases: ["news section", "blog"],
    followUp: "Who writes posts and categories needed are not stated."
  },
  {
    key: "gallery",
    title: "Gallery",
    aliases: ["photo gallery", "testimonials", "portfolio", "gallery"],
    followUp: null
  },
  {
    key: "search",
    title: "Search",
    aliases: ["search bar", "search"],
    followUp: null
  },
  {
    key: "newsletter",
    title: "Newsletter",
    aliases: ["newsletter", "subscribe"],
    followUp: null
  },
  {
    key: "chat",
    title: "Chat",
    aliases: ["whatsapp button", "live chat", "whatsapp", "chat"],
    followUp: null
  },
  {
    key: "admin panel",
    title: "Admin panel",
    aliases: ["admin panel", "dashboard", "cms"],
    followUp: "Who manages content and admin permissions are not stated."
  },
  {
    key: "map",
    title: "Map",
    aliases: ["location map", "google map", "map"],
    followUp: null
  },
  {
    key: "multilingual",
    title: "Multilingual",
    aliases: ["multi-language", "multi language", "multilingual", "languages"],
    followUp: "Which languages are required is not stated."
  },
  {
    key: "seo",
    title: "SEO",
    aliases: ["search engine optimization", "seo"],
    followUp: null
  }
];
