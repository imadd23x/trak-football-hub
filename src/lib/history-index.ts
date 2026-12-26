/** Where the current entry sits in the browser's history (React Router keeps it there). */
export const historyIndex = () => (window.history.state as { idx?: number } | null)?.idx
