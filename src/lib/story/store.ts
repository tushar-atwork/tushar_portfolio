/**
 * The one piece of state shared by the page and the 3D canvas. A plain object,
 * read every frame, so scrolling never re-renders React.
 */
export const storyStore = {
  /** Where the scroll position says the story is. */
  target: 0,
  /** Which project is open on the laptop. */
  project: 0,
};
