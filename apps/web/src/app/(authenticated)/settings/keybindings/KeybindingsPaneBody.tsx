"use client";

import CollectionView from "@/components/collections/CollectionView";
import PaneSection from "@/components/ui/PaneSection";
import PaneSurface from "@/components/ui/PaneSurface";
import { presentSettingsRow } from "@/lib/collections/presenters/settings";
import { useRenderEnvironment } from "@/lib/renderEnvironment/provider";
import { formatShortcut, librarianLineShortcuts, outlineShortcuts, SHORTCUTS, SPINE_SHORTCUTS } from "@/lib/shortcuts";
import { usePaneReturnReady } from "@/lib/workspace/paneReturnMemento";

export default function KeybindingsPaneBody() {
  const { platform } = useRenderEnvironment();
  usePaneReturnReady(true);

  return (
    <PaneSurface>
      <PaneSection description="Shortcuts are fixed. Find destinations and quick actions in Nexus.">
        <CollectionView
          returnScope="Settings.Keybindings.Commands"
          rows={Object.entries(SHORTCUTS).map(([id, shortcut]) =>
            presentSettingsRow({
              id,
              title: shortcut.label,
              description: shortcut.description,
              meta: formatShortcut(shortcut, platform),
            }),
          )}
          status="ready"
          ariaLabel="keyboard shortcuts"
          surface={false}
        />
      </PaneSection>
      <PaneSection title="pane spines" description="These shortcuts apply while a spine has focus.">
        <CollectionView
          returnScope="Settings.Keybindings.PaneSpines"
          rows={SPINE_SHORTCUTS.map(presentSettingsRow)}
          status="ready"
          ariaLabel="pane spine shortcuts"
          surface={false}
        />
      </PaneSection>
      <PaneSection title="librarian line" description="These keys apply while writing a question. Recall is available on the latest window with search closed.">
        <CollectionView
          returnScope="Settings.Keybindings.LibrarianLine"
          rows={librarianLineShortcuts(platform).map(presentSettingsRow)}
          status="ready"
          ariaLabel="librarian line shortcuts"
          surface={false}
        />
      </PaneSection>
      <PaneSection title="outline" description="These keys apply while editing or selecting an item. Touch screens offer six buttons for indentation, movement, undo and redo.">
        <CollectionView
          returnScope="Settings.Keybindings.Outline"
          rows={outlineShortcuts(platform).map(presentSettingsRow)}
          status="ready"
          ariaLabel="outline shortcuts"
          surface={false}
        />
      </PaneSection>
    </PaneSurface>
  );
}
