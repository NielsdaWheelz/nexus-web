import { admittedExternalMediaId } from "@/lib/actions/mediaContinuation";
import type { ActionContext } from "@/lib/actions/ResourceActionsProvider";
import type { ExternalChoice } from "../external";
import type { MenuOrigin } from "../subject";
import { menuCommands, performResource, type Run } from "./command";

export function performExternal(choice: ExternalChoice, ctx: ActionContext, run: Run, origin: MenuOrigin) {
  const { media } = choice;
  const { title, target } = media;
  const owner = ctx.mediaContinuations;
  const live = () => owner.readSubject(target);
  const { command, focus } = menuCommands(ctx, run, origin, { ref: `external:${target}`, title });
  const remote = { remote: true };
  switch (choice.act) {
    case "StartLectern": {
      const id = admittedExternalMediaId(live());
      if (id !== null) return performResource({ kind: "Resource", ref: `media:${id}`, title, act: "Lectern", id,
        control: { kind: "Set", intent: "Ensure" } }, ctx, run, origin);
      return command("LecternMembership", () => owner.start(media, { kind: "Lectern" }, null), remote);
    }
    case "Lectern": {
      const { id, control } = choice;
      if (admittedExternalMediaId(live()) !== id) return;
      return performResource({ kind: "Resource", ref: `media:${id}`, title, act: "Lectern", id, control }, ctx, run, origin);
    }
    case "Libraries": return command("LibraryPlacement", () => owner.openLibraries(media, focus, choice.id), remote);
    case "Recover": {
      const id = choice.destination === "Lectern" ? "LecternMembership" : "LibraryPlacement";
      return command(id, () => {
        const operation = live();
        if (operation?.intentId === choice.intentId && operation.failure === choice.failure) owner.recover(choice.intentId, focus);
      }, remote);
    }
  }
}
