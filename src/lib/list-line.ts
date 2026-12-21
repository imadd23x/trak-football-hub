/** TRAK-963: facts on one line read as a list, "From Coach Nikos, training plan, due Fri 4 Dec", not with " · ".
 *  Every part after the first starts with a small letter; empty parts are left out. */
export const listLine = (parts: (string | null | undefined | false)[]) =>
  parts.filter((part): part is string => !!part)
    .map((part, i) => (i ? part.charAt(0).toLocaleLowerCase() + part.slice(1) : part))
    .join(', ')
