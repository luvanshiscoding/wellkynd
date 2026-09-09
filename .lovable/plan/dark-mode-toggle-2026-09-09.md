# Dark mode toggle

## What will change
- Add a compact sun/moon button to the top navigation on desktop and mobile.
- Remember the visitor’s choice and otherwise follow their device setting.
- Replace the existing unused blue-grey dark colors with a warm botanical charcoal, soft ivory text, sage-green accents, and restrained borders.
- Prevent a light-theme flash while pages load and update browser controls for the selected theme.

## Technical details
- Add a small theme provider and reusable toggle control.
- Initialize the saved theme before the page is painted.
- Update only semantic dark-mode color tokens, preserving every page and customer flow.
- Verify both modes and navigation at desktop and mobile sizes.
