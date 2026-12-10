import type { ActionContext } from "@/lib/actions/ResourceActionsProvider";
import { requestFeedRefresh } from "@/lib/feeds/api";
import type { FeedChoice } from "../feed";
import type { MenuOrigin } from "../subject";
import { menuCommands, type Run } from "./command";

export function performFeed(choice: FeedChoice, ctx: ActionContext, run: Run, origin: MenuOrigin): ReturnType<Run> {
  if (choice.act === "RetryRead") return choice.retry();
  const { command, say } = menuCommands(ctx, run, origin, choice.ref);
  return command("RefreshFeed", async acknowledge => {
    await requestFeedRefresh({ kind: "Feed", feed_id: choice.id }, ctx.sessionSignal());
    acknowledge();
    say(choice.fact);
  }, { remote: true, tracked: true, rawWrite: true });
}
