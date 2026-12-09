import { CheckCheck } from "lucide-react";
import { AttachmentList } from "@/components/shared/AttachmentList";
import { PersonAvatar } from "@/components/shared/PersonAvatar";
import { cn } from "@/lib/cn";
import { formatDateTime, humanize } from "@/lib/format";
import { messageStamp } from "../format";
import type { Message } from "../types";

/** One chat message: own messages sit right in a light brand tint, everyone else's left on white. */
export function MessageBubble({ message, mine }: { message: Message; mine: boolean }) {
  return (
    <div className={cn("flex max-w-[88%] gap-2 sm:max-w-[70%]", mine ? "self-end" : "self-start")}>
      {!mine && <PersonAvatar name={message.sender.name} size="sm" className="mt-5 shrink-0" />}

      <div className={cn("flex min-w-0 flex-col gap-1", mine && "items-end")}>
        {!mine && (
          <span className="truncate px-1 text-micro text-fg-muted">
            <span className="font-medium text-fg">{message.sender.name}</span> · {humanize(message.sender.role)}
          </span>
        )}

        <div
          className={cn(
            "flex flex-col gap-2 rounded-dialog px-3.5 py-2.5",
            mine
              ? "rounded-br-input border border-primary-100 bg-primary-50"
              : "rounded-bl-input border border-border bg-surface",
          )}
        >
          {message.body && <p className="whitespace-pre-wrap break-words text-body text-fg">{message.body}</p>}
          <AttachmentList items={message.attachments} />
        </div>

        <span className="flex items-center gap-1 whitespace-nowrap px-1 text-micro tabular-nums text-fg-muted">
          <time dateTime={message.sentAt} title={formatDateTime(message.sentAt)}>
            {messageStamp(message.sentAt)}
          </time>
          {mine && message.readByOthers && (
            <>
              <span aria-hidden>·</span>
              <CheckCheck aria-hidden className="size-3.5 text-primary" />
              Seen
            </>
          )}
        </span>
      </div>
    </div>
  );
}
