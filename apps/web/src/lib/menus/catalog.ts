import { askTheLibrarian, closePane, openPaneAlone, selectItem, shelvePane } from "@/lib/actions/labels";
import * as Icon from "@/lib/ui/icons";
import type { TodoChoice } from "@/lib/notes/work";

export const SLOTS = ["Go", "Here", "Use", "Keep", "Make", "About", "Danger"] as const;
export type Slot = typeof SLOTS[number];
type Class = "Navigate" | "Chooser" | "Set" | "Create" | "Device" | "Order";
export type Ask = { readonly question: string; readonly consequence: string; readonly act: string };
type Verb = { readonly slot: Slot; readonly word: string } & (
  | { readonly class: Class; readonly glyph?: Icon.Glyph; readonly popup?: never }
  | { readonly class: "Chooser"; readonly glyph?: Icon.Glyph; readonly popup: "dialog" }
  | { readonly class: "Destroy"; readonly glyph?: never; readonly ask: (title: string) => Ask; readonly popup?: never }
);

function verb(slot: Slot, kind: Class, word: string, glyph?: Icon.Glyph): Verb {
  return { slot, class: kind, word, glyph };
}

export function quoted(title: string): string {
  const chars = Array.from(title);
  return `“${chars.slice(0, 24).join("")}${chars.length > 24 ? "…" : ""}”`;
}

function destroy(word: string, consequence: string, slot: Slot = "Danger",
  question = (title: string, act: string) => `${act} ${quoted(title)}?`): Verb {
  const act = word.slice(0, -1);
  return { slot, class: "Destroy", word, ask: title => ({ question: question(title, act), consequence, act }) };
}

const cannotUndo = "this cannot be undone.";
const deleteNamed = (title: string) => `delete ${quoted(title)}?`;
const deleteThis = (noun: string) => (title: string) => `delete this ${noun} ${quoted(title)}?`;
const deleteTracked = "deletes the note everywhere, including every page where it appears. sync ends jarvis access and cancels any reminder.";
const acknowledged = (definition: Verb, done: string) => ({ ...definition, done });

export const VERBS = {
  Open: verb("Go", "Navigate", "open"),
  OpenBeside: verb("Go", "Navigate", "open beside"),
  Play: verb("Use", "Device", "play", Icon.Play),
  Pause: verb("Use", "Device", "pause", Icon.Pause),
  Resume: verb("Use", "Device", "resume", Icon.Play),
  Replay: verb("Use", "Device", "replay", Icon.Again),
  PlayNext: verb("Use", "Create", "play next"),
  AddToQueue: verb("Use", "Create", "add to queue"),
  Transcribe: verb("Use", "Chooser", "request transcript…"),
  RetryTranscript: verb("Use", "Create", "retry transcript"),
  OpenTranscript: verb("Use", "Navigate", "open transcript"),
  TranscribeAll: verb("Use", "Chooser", "transcribe all episodes…"),
  EditTitle: verb("Use", "Navigate", "rename"),
  EditNote: verb("Use", "Navigate", "edit note"),
  Status: verb("Use", "Chooser", "status…"),
  DueDate: verb("Use", "Chooser", "due date…"),
  Annotate: verb("Use", "Navigate", "annotate"),
  EditAnnotation: verb("Use", "Navigate", "edit annotation"),
  ChangeColour: verb("Use", "Chooser", "change colour…"),
  AdjustSelection: verb("Use", "Navigate", "adjust selection"),
  RetryAnswer: verb("Use", "Navigate", "retry answer"),
  RetryTurnHere: verb("Use", "Create", "retry turn"),
  RetryUpload: verb("Use", "Create", "retry upload"),
  RetryUploadWithoutLibraries: verb("Use", "Create", "skip missing libraries"),
  ChooseAgain: verb("Use", "Chooser", "choose it again…"),
  MarkFinished: verb("Keep", "Set", "mark finished", Icon.Check),
  MarkUnread: verb("Keep", "Set", "mark unread"),
  MarkPlayed: verb("Keep", "Set", "mark played", Icon.Check),
  MarkUnplayed: verb("Keep", "Set", "mark unplayed"),
  MarkAllFinished: verb("Keep", "Chooser", "mark all finished…"),
  MarkAllUnread: verb("Keep", "Chooser", "mark all unread…"),
  MarkAllPlayed: verb("Keep", "Chooser", "mark all played…"),
  MarkAllUnplayed: verb("Keep", "Chooser", "mark all unplayed…"),
  UndoMarkFinished: verb("Keep", "Device", "undo mark finished", Icon.Undo),
  UndoMarkUnread: verb("Keep", "Device", "undo mark unread", Icon.Undo),
  UndoMarkPlayed: verb("Keep", "Device", "undo mark played", Icon.Undo),
  UndoMarkUnplayed: verb("Keep", "Device", "undo mark unplayed", Icon.Undo),
  CheckLectern: verb("Keep", "Device", "retry checking lectern", Icon.Again),
  RetryLectern: verb("Keep", "Set", "retry lectern change", Icon.Again),
  RetryExternal: verb("Keep", "Create", "retry adding item", Icon.Again),
  AddToLectern: verb("Keep", "Set", "add to lectern", Icon.Add),
  RemoveFromLectern: verb("Keep", "Set", "remove from lectern", Icon.Remove),
  AddUnfinishedToLectern: verb("Keep", "Chooser", "collect unfinished…"),
  Libraries: { slot: "Keep", class: "Chooser", word: "libraries…", glyph: Icon.Library, popup: "dialog" },
  AddToAll: verb("Keep", "Set", "add to all", Icon.Add),
  Subscribe: verb("Keep", "Chooser", "subscribe…"),
  Unsubscribe: verb("Keep", "Chooser", "unsubscribe…"),
  Download: verb("Keep", "Device", "download", Icon.Download),
  DownloadTranscript: verb("Keep", "Device", "download transcript", Icon.Download),
  RetryDownload: verb("Keep", "Device", "retry download", Icon.Again),
  RetryUpdate: verb("Keep", "Device", "retry update", Icon.Again),
  RetryMissing: verb("Keep", "Device", "retry missing content", Icon.Again),
  CancelDownload: verb("Keep", "Device", "cancel download", Icon.Stop),
  RemoveDownload: verb("Keep", "Device", "remove download", Icon.Remove),
  StopTracking: acknowledged(verb("Keep", "Set", "stop tracking"), "tracking stopped."),
  ResumeTracking: acknowledged(verb("Keep", "Set", "resume tracking"), "tracking resumed."),
  StopReviewing: acknowledged(verb("Keep", "Set", "stop reviewing"), "reviewing stopped."),
  ResumeReviewing: acknowledged(verb("Keep", "Set", "resume reviewing"), "reviewing resumed."),
  MakeTodo: acknowledged(verb("Keep", "Set", "make todo"), "made a todo."),
  MakeHabit: acknowledged(verb("Keep", "Set", "make daily habit"), "made a daily habit."),
  Chat: verb("Make", "Navigate", askTheLibrarian),
  Share: verb("Make", "Chooser", "share…", Icon.Share),
  LinkTo: verb("Make", "Chooser", "link to…", Icon.Link),
  Metadata: verb("About", "Chooser", "metadata…"),
  PlaybackDefaults: verb("About", "Chooser", "playback defaults…"),
  LibrarySettings: verb("About", "Chooser", "library settings…"),
  OpenSource: verb("About", "Navigate", "open source"),
  OpenFeed: verb("About", "Navigate", "open feed"),
  DownloadOriginal: verb("About", "Navigate", "download original"),
  RefreshSource: verb("About", "Create", "refresh source"),
  RetrySourceRefresh: verb("About", "Create", "retry", Icon.Again),
  ReloadSourceRefresh: verb("About", "Device", "reload"),
  RetryFeedFacts: verb("About", "Device", "check subscription again", Icon.Again),
  CheckEpisodes: verb("About", "Create", "check for episodes"),
  CheckArticles: verb("About", "Create", "check for articles"),
  RetrySource: verb("About", "Create", "retry source processing"),
  RepairSource: verb("About", "Create", "retry stopped processing"),
  RepairSearch: verb("About", "Create", "rebuild search index"),
  ResetProgress: destroy("reset progress…", "reading and playback progress will be cleared."),
  RemoveFromAll: verb("Danger", "Chooser", "remove from all…"),
  RemoveFromNexus: destroy("remove from nexus…", "this removes its entries from libraries you manage and your lectern, and revokes sharing you created. your notes and highlights remain. progress may be lost. other readers may lose access. this cannot be undone.",
    "Danger", title => `remove ${quoted(title)} from your nexus?`),
  RemoveEpisodes: verb("Danger", "Chooser", "remove episodes…"),
  RemoveArticles: verb("Danger", "Chooser", "remove articles…"),
  LeaveLibrary: destroy("leave library…", "you will lose access to this library."),
  DeleteLibrary: destroy("delete library…", "this removes the library for everyone. its things stay in their other libraries."),
  RemoveMember: destroy("remove member…", "they lose access through this library. other access stays."),
  TransferOwnership: destroy("transfer ownership…", "they become the owner. you stay an admin."),
  RevokeInvitation: destroy("revoke invitation…", "they can no longer accept this invitation."),
  DeletePage: acknowledged(destroy("delete page…", "its notes are kept.", "Danger", deleteNamed), "page deleted."),
  DeleteNote: acknowledged(destroy("delete note…", "pages and notes linked to it are kept.", "Danger", deleteNamed), "note deleted."),
  DeleteTodo: acknowledged(destroy("delete todo…", deleteTracked, "Danger", deleteThis("todo")), "todo deleted."),
  DeleteHabit: acknowledged(destroy("delete habit…", deleteTracked, "Danger", deleteThis("habit")), "habit deleted."),
  DeleteCard: acknowledged(destroy("delete card…", "deletes the note everywhere. its answer stays.", "Danger", deleteThis("card")), "card deleted."),
  DeleteHighlight: acknowledged(destroy("delete highlight…", "its annotation is deleted too. this cannot be undone.", "Danger", deleteThis("highlight")), "highlight deleted."),
  DeleteTurn: destroy("delete turn…", "the question and answer will be removed."),
  RemoveUpload: destroy("remove upload…", "the upload will stop."),
  Dismiss: verb("Danger", "Device", "dismiss"),
  DismissUnknown: destroy("dismiss…", "the earlier request may still finish."),
  AnswerToParent: verb("Here", "Set", "answer above"),
  SelectItem: verb("Here", "Device", selectItem),
  Collapse: verb("Here", "Device", "collapse"),
  Expand: verb("Here", "Device", "expand"),
  RemoveFromPage: verb("Here", "Set", "remove from page"),
  UnlinkFrom: verb("Here", "Set", "unlink"),
  RemoveSuggestion: verb("Here", "Set", "remove suggested connection"),
  NoteHome: verb("Here", "Navigate", "go to note"),
  ViewCreation: verb("Here", "Navigate", "view creation"),
  OpenMatchingPassage: verb("Here", "Navigate", "open matching passage"),
  ShowExcerpt: verb("Here", "Chooser", "show excerpt"),
  CopyQuestion: verb("Here", "Device", "copy question"),
  CopyAnswer: verb("Here", "Device", "copy answer"),
  TurnReferences: verb("Here", "Navigate", "references"),
  TurnDetails: verb("Here", "Device", "answer details"),
  CopyPassage: verb("Here", "Device", "copy passage"),
  SharePassage: verb("Here", "Chooser", "share passage…"),
  Relocate: verb("Here", "Navigate", "relocate"),
  MoveToNext: verb("Here", "Order", "move to next"),
  MoveEarlier: verb("Here", "Order", "move earlier"),
  MoveLater: verb("Here", "Order", "move later"),
  RemoveFromQueue: verb("Here", "Order", "remove from queue"),
  PlayFromHere: verb("Here", "Device", "play from here", Icon.Play),
  PlayerPrevious: verb("Here", "Device", "previous"),
  PlayerNext: verb("Here", "Device", "next"),
  PlayerChapters: { slot: "Here", class: "Chooser", word: "chapters", popup: "dialog" },
  PlayerQueue: { slot: "Here", class: "Chooser", word: "up next", popup: "dialog" },
  StopPlayback: verb("Use", "Device", "stop playback"),
  HidePlayer: verb("Use", "Device", "hide player"),
  OpenEpisode: verb("Use", "Navigate", "open episode"),
  OpenEpisodeBeside: verb("Use", "Navigate", "open episode beside"),
  RestartNexus: verb("Here", "Device", "restart nexus"),
  ContinueUpdate: verb("Here", "Device", "update nexus"),
  SignIn: verb("Here", "Device", "sign in"),
  ReviewPosition: verb("Here", "Navigate", "review reading position"),
  ReadingRecord: verb("Here", "Navigate", "reading record"),
  Imports: verb("Here", "Navigate", "imports"),
  Downloads: verb("Here", "Navigate", "downloads"),
  Settings: verb("Here", "Navigate", "settings"),
  SignOut: verb("Danger", "Device", "sign out"),
  HabitHistory: verb("Here", "Chooser", "habit history…"),
  RemoveFromLibrary: verb("Here", "Chooser", "remove subscription…"),
  ImportDetails: verb("Here", "Navigate", "import details"),
  Filter: verb("Here", "Chooser", "filter entries…"),
  FindInDocument: verb("Here", "Chooser", "find in document…"),
  Refresh: verb("Here", "Set", "refresh"),
  SaveCatalog: verb("Here", "Device", "save for offline"),
  HideDrawing: verb("Here", "Set", "hide drawing"),
  ShowDrawing: verb("Here", "Set", "show drawing"),
  ReaderSettings: { slot: "Here", class: "Chooser", word: "reader settings…", popup: "dialog" },
  ShelvePane: verb("Here", "Navigate", shelvePane),
  OpenPaneAlone: verb("Here", "Navigate", openPaneAlone),
  ClosePane: verb("Here", "Navigate", closePane),
  SharePlace: { slot: "Here", class: "Chooser", word: "share place…", popup: "dialog" },
  ImportHere: verb("Here", "Navigate", "import here"),
  NewLibrary: verb("Here", "Chooser", "new library…"),
  NewLibraryBeside: verb("Here", "Chooser", "new library beside…"),
  BrowsePodcasts: verb("Here", "Navigate", "browse podcasts"),
  BrowseFeeds: verb("Here", "Navigate", "browse feeds"),
  EditReadingBrief: verb("Here", "Chooser", "edit reading brief…"),
  EditReadingBriefBeside: verb("Here", "Chooser", "edit brief beside…"),
  MarkViewPlayed: { slot: "Here", class: "Chooser", word: "mark selection played…", popup: "dialog" },
  MarkViewUnplayed: { slot: "Here", class: "Chooser", word: "mark selection unplayed…", popup: "dialog" },
  MarkViewFinished: { slot: "Here", class: "Chooser", word: "mark selection finished…", popup: "dialog" },
  MarkViewUnread: { slot: "Here", class: "Chooser", word: "mark selection unread…", popup: "dialog" },
  TranscribeView: { slot: "Here", class: "Chooser", word: "transcribe selection…", popup: "dialog" },
  DiscardCapture: destroy("discard capture…", cannotUndo, "Here"),
} satisfies Record<string, Verb>;

export type VerbId = keyof typeof VERBS;

export function verbDefinition(id: VerbId): Verb {
  return VERBS[id];
}

export function todoSaved(choice: TodoChoice): string {
  if (choice.kind === "Status") return `status set to ${choice.lifecycle.state.replaceAll("_", " ")}.`;
  return choice.date === null ? "due date cleared." : "due date set.";
}
