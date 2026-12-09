/** Preserve native selection by occurrence and UTF-16 offsets through the read/editor
 * swap. Never apply a selection to changed text, a sibling, or a different note. */
type End = { occurrence: string; offset: number; text: string };
export type NoteViewSelection = { anchor: End; focus: End };
export function captureNoteSelection(root: HTMLElement): NoteViewSelection | null {
  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return null;
  const end = (node: Node | null, at: number): End | null => {
    const block = (node instanceof Element ? node : node?.parentElement)?.closest<HTMLElement>("[data-note-occurrence]");
    if (!node || !block || !root.contains(block)) return null;
    const range = document.createRange();
    range.selectNodeContents(block); range.setEnd(node, at);
    return { occurrence: block.dataset.noteOccurrence!, offset: range.toString().length, text: block.textContent ?? "" };
  };
  const anchor = end(selection.anchorNode, selection.anchorOffset), focus = end(selection.focusNode, selection.focusOffset);
  return anchor && focus ? {anchor, focus} : null;
}
export function restoreNoteSelection(saved: NoteViewSelection, find: (id: string) => HTMLElement | null) {
  function locate(end: End): [Node, number] | null {
    const block = find(end.occurrence);
    if (!block || block.textContent !== end.text) return null;
    const nodes = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    let at = end.offset;
    for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
      const length = node.textContent!.length;
      if (at <= length) return [node, at];
      at -= length;
    }
    return [block, 0];
  }
  const from = locate(saved.anchor), to = locate(saved.focus);
  if (from && to) window.getSelection()?.setBaseAndExtent(...from, ...to);
}
