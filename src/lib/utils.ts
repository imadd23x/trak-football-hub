import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// TRAK-980: Trak's named sizes (tailwind.config.ts). Without this, `text-note` reads as a text colour and is dropped
// beside a real one.
const twMerge = extendTailwindMerge<"kit-size">({
  extend: {
    classGroups: {
      "font-size": [{ text: ["note", "meta", "caption", "body", "heading", "card", "title", "figure"] }],
      "kit-size": [{ kit: ["row", "card", "hero", "headline", "cover"] }],
    },
    conflictingClassGroups: { "font-size": ["kit-size"], "kit-size": ["font-size"] },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
