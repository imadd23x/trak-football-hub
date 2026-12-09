// Written by scripts/kit-words.mjs from src/locales/<language>/events.json:
// don't edit it here. Change the words there, then run node scripts/kit-words.mjs.
// TRAK-792: the words a match's kit line is said with, in every language Trak has.

export interface KitWords {
  /** "Home kit", by slot. */
  slotKit: Record<string, string>;
  /** Each colour's name, by its English name. */
  color: Record<string, string>;
  /** Each pattern's word in the kit's sentence ("stripes"), by pattern. */
  pattern: Record<string, string>;
  /** "{{shirt}} shirt{{pattern}}, {{trim}} trim, {{shorts}} shorts, {{socks}} socks". */
  describe: string;
  /** " with {{color}} {{pattern}}". */
  describePattern: string;
  /** "{{slotKit}}: {{kit}}". */
  kitLine: string;
}

export const KIT_WORDS: Record<string, KitWords> = {
  "el": {
    "slotKit": {
      "home": "Εμφάνιση εντός",
      "away": "Εμφάνιση εκτός",
      "alternate": "Εναλλακτική εμφάνιση"
    },
    "color": {
      "White": "Λευκό",
      "Black": "Μαύρο",
      "Silver": "Ασημί",
      "Slate": "Γκρι σχιστόλιθου",
      "Navy": "Μπλε σκούρο",
      "Royal blue": "Ρουά",
      "Sky blue": "Γαλάζιο",
      "Ice blue": "Παγωμένο γαλάζιο",
      "Red": "Κόκκινο",
      "Burgundy": "Μπορντό",
      "Coral": "Κοραλί",
      "Pink": "Ροζ",
      "Orange": "Πορτοκαλί",
      "Amber": "Κεχριμπαρί",
      "Yellow": "Κίτρινο",
      "Gold": "Χρυσό",
      "Forest green": "Κυπαρισσί",
      "Green": "Πράσινο",
      "Mint": "Μέντα",
      "Lime": "Λαχανί",
      "Teal": "Πετρόλ",
      "Turquoise": "Τιρκουάζ",
      "Purple": "Μωβ",
      "Lavender": "Λεβάντα"
    },
    "pattern": {
      "stripes": "ρίγες",
      "hoops": "οριζόντιες ρίγες",
      "sash": "διαγώνια ταινία",
      "halves": "το ένα μισό",
      "chest-band": "ταινία στο στήθος"
    },
    "describe": "Φανέλα σε {{shirt}}{{pattern}}, τελείωμα σε {{trim}}, σορτς σε {{shorts}}, κάλτσες σε {{socks}}",
    "describePattern": " με {{pattern}} σε {{color}}",
    "kitLine": "{{slotKit}}: {{kit}}"
  },
  "en": {
    "slotKit": {
      "home": "Home kit",
      "away": "Away kit",
      "alternate": "Alternate kit"
    },
    "color": {
      "White": "White",
      "Black": "Black",
      "Silver": "Silver",
      "Slate": "Slate",
      "Navy": "Navy",
      "Royal blue": "Royal blue",
      "Sky blue": "Sky blue",
      "Ice blue": "Ice blue",
      "Red": "Red",
      "Burgundy": "Burgundy",
      "Coral": "Coral",
      "Pink": "Pink",
      "Orange": "Orange",
      "Amber": "Amber",
      "Yellow": "Yellow",
      "Gold": "Gold",
      "Forest green": "Forest green",
      "Green": "Green",
      "Mint": "Mint",
      "Lime": "Lime",
      "Teal": "Teal",
      "Turquoise": "Turquoise",
      "Purple": "Purple",
      "Lavender": "Lavender"
    },
    "pattern": {
      "stripes": "stripes",
      "hoops": "hoops",
      "sash": "sash",
      "halves": "halves",
      "chest-band": "chest band"
    },
    "describe": "{{shirt}} shirt{{pattern}}, {{trim}} trim, {{shorts}} shorts, {{socks}} socks",
    "describePattern": " with {{color}} {{pattern}}",
    "kitLine": "{{slotKit}}: {{kit}}"
  }
};
