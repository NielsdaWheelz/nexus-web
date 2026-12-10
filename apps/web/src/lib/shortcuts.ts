import type { PlatformKind } from "@/lib/renderEnvironment/types";

// fixed app shortcuts; each feature owns when its action is available.
export const SHORTCUTS = {
  "Nexus.Open": {
    label: "Open Nexus",
    description: "Opens Nexus and focuses its query. An open desktop palette keeps its current state.",
    key: "k",
    shift: false,
    alt: false,
  },
  "Nexus.Ask": {
    label: "ask the librarian",
    description: "sends the command argument to the librarian, or opens the librarian when it is empty.",
    key: "Enter",
    shift: false,
    alt: false,
  },
  "Nexus.Keep": {
    label: "note to today",
    description: "saves the command argument to today in place, or opens today at a new line when it is empty.",
    key: "Enter",
    shift: false,
    alt: true,
  },
  "Nexus.KeepOpen": {
    label: "note to today in a new pane",
    description: "saves the command argument and opens today at the note in a new pane.",
    key: "Enter",
    shift: true,
    alt: true,
  },
  "Pane.Search": {
    label: "Search this pane",
    description: "searches the active pane; / does too, outside a text field. otherwise uses browser find.",
    key: "f",
    shift: false,
    alt: false,
  },
  "pane-next": {
    label: "Next pane",
    description: "Moves to the next visible pane, except while typing or using a menu or dialog.",
    key: "ArrowRight",
    shift: true,
    alt: false,
  },
  "pane-previous": {
    label: "Previous pane",
    description: "Moves to the previous visible pane, except while typing or using a menu or dialog.",
    key: "ArrowLeft",
    shift: true,
    alt: false,
  },
  "Stage.Reach": {
    label: "Go to notices",
    description: "Moves focus to a standing notice. Esc closes or tucks it and returns focus.",
    key: ".",
    shift: false,
    alt: false,
  },
} as const;

export const NEW_PANE_HINT = "shift-click or shift-enter opens in a new pane";

export const PANE_STRIP_DESCRIPTION = "left/right browse pane titles and close controls, then minimize and layout. home/end reach the first title/last control. enter or space activates. shift+enter opens the focused title's page in a new pane. tab leaves the strip. delete or backspace closes the focused pane. shift+m maximizes or restores layout. shift+h minimizes the focused pane. middle-press closes a chip.";

// These keys belong to the focused toolbar control, not the app-wide matcher.
export const PANE_STRIP_SHORTCUTS = [
  {
    id: "PaneStrip.Browse",
    title: "Browse pane titles and controls",
    description: "Moves focus through titles and controls, including minimized panes and disabled minimize. Wraps at either end without activating a pane.",
    meta: "← / →",
  },
  {
    id: "PaneStrip.Edge",
    title: "First or last control",
    description: "Focuses the first title or the layout control without activating it.",
    meta: "Home / End",
  },
  {
    id: "PaneStrip.Open",
    title: "Activate title or control",
    description: "A title selects its pane and enters its content. Shift-click or Shift+Enter on a title opens its current page in a new pane. A management control keeps focus in the strip.",
    meta: "Enter / Space",
  },
  {
    id: "PaneStrip.Leave",
    title: "Leave the strip",
    description: "Tab or Shift+Tab leaves from the current roving control.",
    meta: "Tab / Shift+Tab",
  },
  {
    id: "PaneStrip.Close",
    title: "Close pane",
    description: "Closes the focused pane once per press. The resource remains available.",
    meta: "Delete / Backspace",
  },
  {
    id: "PaneStrip.Maximize",
    title: "Maximize or restore layout",
    description: "Maximizes the focused pane, or restores the canvas when that pane is already maximized. Focus stays in the strip.",
    meta: "Shift+M",
  },
  {
    id: "PaneStrip.Minimize",
    title: "Minimize pane",
    description: "Minimizes the focused title or close control's pane once per press, keeping focus. The last visible pane stays visible and explains why.",
    meta: "Shift+H",
  },
  {
    id: "PaneStrip.MiddleClose",
    title: "Close chip",
    description: "A middle press closes that pane without selecting it or starting a drag.",
    meta: "Middle-click",
  },
] as const;

/** The outline's local editing grammar; these are not app-wide shortcuts. */
export function outlineShortcuts(platform: PlatformKind): readonly {
  id: string; title: string; description: string; meta: string;
}[] {
  const meta = usesMeta(platform);
  return [
    {id:"Outline.Task",title:"Make a task",description:"Type [ ] then space at the start of a note. The checkbox belongs to that note; Return creates ordinary writing in an outline.",meta:"[ ] + Space"},
    {id: "Outline.Insert", title: "Insert or split an item", description: "Return splits the item at the caret; from its start it leaves the caret and puts an empty item above, and from the end of an open parent it starts the first child. An empty nested item outdents instead, an empty top-level item stays, and with items selected Return edits the first one.", meta: "Enter"},
    {id: "Outline.LineBreak", title: "Insert a line break", description: "Starts another line within the same note. Return inside code also stays in the note.", meta: "Shift+Enter"},
    {id: "Outline.Indent", title: "Indent or outdent", description: "Tab nests the item, or every selected item, under the item above; Shift+Tab lifts it out after its parent and the siblings below follow. Lines keep their order; a first sibling or a top-level item stays where it is.", meta: "Tab / Shift+Tab"},
    {id: "Outline.Move", title: "Move items up or down", description: "Moves the item, or every selected item, past its neighbouring sibling in one step; the caret keeps its place. At the first or last sibling nothing moves.", meta: meta ? "⌘⇧↑ / ⌘⇧↓" : "Alt+Shift+↑ / Alt+Shift+↓"},
    {id: "Outline.Collapse", title: "Collapse or expand", description: "Hides or shows the children of the item, or of every selected item, for this session; the caret stays. An item without children is unchanged, and a branch still being written stays open.", meta: meta ? "⌘↑ / ⌘↓" : "Alt+↑ / Alt+↓"},
    {id: "Outline.Delete", title: "Join or remove items", description: "Backspace at the start joins the item into the one above, Delete at the end pulls the next sibling in, and an empty item or a selected branch is removed from this outline; the resources remain. An item with children refuses until they are removed or joined, and a held key stops at the item's edge.", meta: "Backspace / Delete"},
    {id: "Outline.Select", title: "Select items", description: "Escape from item text or Space on its bullet selects the item; on touch, hold the bullet and release to choose Select item. Shift-click extends the range from the anchor, or starts one.", meta: "Esc / Space / Shift-click"},
    {id: "Outline.SelectFromText", title: "Select from the text", description: "Shift+Up from the first line or Shift+Down from the last selects the item and extends to its neighbour. Inside the text they extend the text selection as usual.", meta: meta ? "⇧↑ / ⇧↓" : "Shift+↑ / Shift+↓"},
    {id: "Outline.SelectAll", title: "Select all", description: "Selects the item's text; again, the item itself; a third time, every item shown in this outline. Items not yet shown are not selected.", meta: meta ? "⌘A" : "Ctrl+A"},
    {id: "Outline.History", title: "Undo or redo", description: "Undoes or redoes the last change in this outline, including writing and item changes.", meta: meta ? "⌘Z / ⌘⇧Z" : "Ctrl+Z / Ctrl+Shift+Z"},
    {id: "Outline.Edit", title: "Edit the item's text", description: "On a focused item, puts the caret at the end of its text. Tab skips item text, so this is the keyboard's way in.", meta: "F2"},
    {id: "Outline.Browse", title: "Browse items", description: "With items selected, Up and Down step to the neighbouring shown item and stop at the first and last. Shift extends or shrinks the range from its anchor.", meta: "↑ / ↓"},
    {id: "Outline.Copy", title: "Copy or cut items", description: "Copies the selected items as links to the same notes, with indented text for other apps. Cut also removes them from this outline, with undo.", meta: meta ? "⌘C / ⌘X" : "Ctrl+C / Ctrl+X"},
    {id: "Outline.Paste", title: "paste paragraphs as bullets", description: "each paragraph becomes a bullet. copied outline items link after selected items or above an empty bullet.", meta: meta ? "⌘V" : "Ctrl+V"},
    {id: "Outline.PasteText", title: "paste into one bullet", description: "keeps the line breaks in the text. with items selected, adds one bullet after them.", meta: meta ? "⌘⇧V" : "Ctrl+Shift+V"},
    {id: "Outline.Clear", title: "Clear item selection", description: "Clears the selection and returns focus to the bullet. Tab then moves on.", meta: "Esc"},
  ];
}

type Shortcut = (typeof SHORTCUTS)[keyof typeof SHORTCUTS];

/** The librarian textarea owns these keys; they are not app-wide shortcuts. */
export function librarianLineShortcuts(platform: PlatformKind) {
  return [
    { id: "LibrarianLine.Send", title: "Send", description: "Sends the question in a wide window.", meta: "Enter" },
    { id: "LibrarianLine.SendAnyWidth", title: "Send at any width", description: "Sends the question at every window width.", meta: usesMeta(platform) ? "⌘↵" : "Ctrl+Enter" },
    { id: "LibrarianLine.LineBreak", title: "Line break", description: "Enter also breaks the line in a phone-width window.", meta: "Shift+Enter" },
    { id: "LibrarianLine.Recall", title: "Recall the last question", description: "In an empty line on the latest window, recalls the newest question’s text.", meta: "↑" },
  ];
}

export function usesMeta(platform: PlatformKind): boolean {
  return platform === "mac" || platform === "ios";
}

/** The same primary-modifier undo/redo grammar for text and selected blocks. */
export function outlineHistoryCommand(
  event: Pick<KeyboardEvent, "key" | "shiftKey" | "metaKey" | "altKey" | "ctrlKey">,
  platform: PlatformKind,
): "undo" | "redo" | null {
  const primary = usesMeta(platform) ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
  if (!primary || event.altKey) return null;
  const key = event.key.toLowerCase();
  return key === "z" ? event.shiftKey ? "redo" : "undo" : key === "y" && !event.shiftKey ? "redo" : null;
}

/** Tab/Shift+Tab and the move chord. Any extra modifier disqualifies. */
export function outlineStructuralCommand(
  event: Pick<KeyboardEvent, "key" | "shiftKey" | "metaKey" | "altKey" | "ctrlKey">,
  platform: PlatformKind,
): "indent" | "outdent" | "move_up" | "move_down" | null {
  if (event.key === "Tab")
    return event.metaKey || event.ctrlKey || event.altKey ? null : event.shiftKey ? "outdent" : "indent";
  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return null;
  const chord = usesMeta(platform) ? event.metaKey && !event.altKey : event.altKey && !event.metaKey;
  if (!chord || !event.shiftKey || event.ctrlKey) return null;
  return event.key === "ArrowUp" ? "move_up" : "move_down";
}

/** The unshifted arrow chord folds; the shifted one is the move above. */
export function outlineFoldCommand(
  event: Pick<KeyboardEvent, "key" | "shiftKey" | "metaKey" | "altKey" | "ctrlKey">,
  platform: PlatformKind,
): "collapse" | "expand" | null {
  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return null;
  const chord = usesMeta(platform) ? event.metaKey && !event.altKey : event.altKey && !event.metaKey;
  if (!chord || event.shiftKey || event.ctrlKey) return null;
  return event.key === "ArrowUp" ? "collapse" : "expand";
}

export function matchesShortcut(
  shortcut: Shortcut,
  event: KeyboardEvent,
  platform: PlatformKind,
): boolean {
  const meta = usesMeta(platform);
  return !event.defaultPrevented && !event.isComposing &&
    event.metaKey === (meta && !shortcut.alt) && event.ctrlKey === (!meta && !shortcut.alt) &&
    event.altKey === shortcut.alt && event.shiftKey === shortcut.shift &&
    event.key.toLowerCase() === shortcut.key.toLowerCase();
}

export function formatShortcut(shortcut: Shortcut, platform: PlatformKind): string {
  const key = shortcut.key === "ArrowRight" ? "→"
    : shortcut.key === "ArrowLeft" ? "←" : shortcut.key.toUpperCase();
  return usesMeta(platform)
    ? `${shortcut.alt ? "⌥" : "⌘"}${shortcut.shift ? "⇧" : ""}${key}`
    : `${shortcut.alt ? "Alt" : "Ctrl"}+${shortcut.shift ? "Shift+" : ""}${key}`;
}

export function shortcutAriaKeys(shortcut: Shortcut, platform: PlatformKind): string {
  const key = shortcut.key.length === 1 ? shortcut.key.toUpperCase() : shortcut.key;
  return `${shortcut.alt ? "Alt" : usesMeta(platform) ? "Meta" : "Control"}+${shortcut.shift ? "Shift+" : ""}${key}`;
}
