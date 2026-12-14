/**
 * Ask for a glass card from outside the page's own markup, e.g. from a click in
 * the 3D scene. On its own so that asking does not pull in the card itself.
 */
export const openGlass = (key: string) => window.dispatchEvent(new CustomEvent("glass:open", { detail: key }));
