import { useOutcome } from "@/components/feedback/Feedback";
import { useWorkGuard } from "@/lib/unsavedWork";
import { localCall, type LocalItem } from "./localContent";

/** Opening the isolated reader leaves the entire workspace document. */
export function useOpenReadingCopy() {
  const guard = useWorkGuard();
  const { say } = useOutcome();
  return (item: LocalItem) => {
    if (!guard.confirmDocumentExit()) return false;
    void localCall("open_reader", { media_id: item.media_id }).catch(() => say({ fact: `couldn’t open “${item.title}”.` }));
    return true;
  };
}
