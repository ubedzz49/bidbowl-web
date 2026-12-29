/** True when a control reached with the Tab key has focus: Space and Enter then belong to that control, not to a shortcut. */
export const keyOnControl = (e: KeyboardEvent): boolean => e.target instanceof Element && e.target.matches('button:focus-visible, a:focus-visible, input:focus, select:focus');
