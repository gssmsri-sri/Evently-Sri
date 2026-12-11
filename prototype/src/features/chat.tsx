import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useStore } from '../store/store';
import { sendMessage, userName } from '../store/actions';
import { can, findMember, hasGroupAccess } from '../store/rules';
import { MentionList, mentionableIds, useMentions } from '../components/mention';
import { Blocked, Button, Check, EmptyState } from '../components/ui';
import { MAX_PHOTO_BYTES, fmtDate, fmtTime, readPhoto } from '../components/util';
import { useEvent } from './event';

export function Chat() {
  const { event, me } = useEvent();
  if (!hasGroupAccess(event, findMember(event, me))) return <Blocked text="Accept the invitation to join the chat." />;
  return <ChatRoom key={`${event.id}:${me}`} />;
}

function ChatRoom() {
  const { state, update, toast } = useStore();
  const { event, me, now } = useEvent();
  const key = `${event.id}:${me}`;
  const [since] = useState(() => state.lastRead[key] ?? '');
  const [text, setText] = useState('');
  const messages =state.messages.filter((m) => m.eventId === event.id).sort((a, b) => a.at.localeCompare(b.at));
  const firstUnread = messages.find((m) => m.authorId !== me && m.at > since)?.id;
  const latest = messages.at(-1)?.at ?? '';
  const end = useRef<HTMLDivElement>(null);
  const divider = useRef<HTMLParagraphElement>(null);
  const mounted = useRef(false);

  // CHT-2: open at the first unread message, then follow new ones.
  useEffect(() => {
    const target = !mounted.current && divider.current ? divider.current : end.current;
    target?.scrollIntoView({ block: mounted.current || !divider.current ? 'end' : 'center' });
    mounted.current = true;
  }, [messages.length]);

  useEffect(() => {
    if (latest > (state.lastRead[key] ?? '')) update((d) => void (d.lastRead[key] = latest));
  }, [latest, key, state.lastRead, update]);

  const maySend = can(event, me, 'chat', now);

  // @mention: people who can read this chat.
  const mentions = useMentions(state, mentionableIds(state, event, me), text, setText);

  const attach = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_PHOTO_BYTES) return toast('File is over 20 MB. Choose a smaller one.');
    try {
      const extra = file.type.startsWith('image/') ? { photo: await readPhoto(file, 480) } : { fileName: file.name };
      update((d) => sendMessage(d, event.id, '', extra));
    } catch {
      toast('Photo not added. Try a JPEG or PNG file.');
    }
  };

  return (
    <div className="px-4">
      <Check label="Mute this event" checked={!!state.muted[key]} onChange={(on) => update((d) => void (d.muted[key] = on))} />
      {messages.length === 0 && <EmptyState text="Say hello to your event group." />}
      <ol className="space-y-2 pb-3">
        {messages.map((m) => {
          const own = m.authorId === me;
          const author = findMember(event, m.authorId) ? userName(state, m.authorId) : 'Former member';
          const reported = m.reportedBy?.includes(me);
          return (
            <li key={m.id}>
              {m.id === firstUnread && (
                <p ref={divider} className="my-2 border-t border-red-500 pt-1 text-center text-xs font-bold">New messages</p>
              )}
              <div className={`w-fit max-w-[85%] rounded-3xl p-3 px-4 ${own ? 'ml-auto rounded-br-md bg-accent text-white' : 'rounded-bl-md border border-line bg-card'}`}>
                <p className={`text-xs ${own ? 'text-white' : 'text-muted'}`}>{own ? 'You' : author} · {fmtDate(m.at)} {fmtTime(m.at)}</p>
                {m.removed ? (
                  <p className={`italic ${own ? 'text-white' : 'text-muted'}`}>Removed</p>
                ) : (
                  <>
                    {m.photo && <img src={m.photo} alt={`Photo from ${author}`} className="mt-1 max-h-60 rounded-lg" />}
                    {m.fileName && <p>📎 {m.fileName}</p>}
                    {m.body && (
                      <p className="whitespace-pre-wrap break-words">
                        {m.body.split(/(@[\p{L}\p{N}_]+)/u).map((part, i) => (part.startsWith('@') ? <strong key={i}>{part}</strong> : part))}
                      </p>
                    )}
                    <div className="flex justify-end gap-3 text-xs">
                      {!own && (
                        <button
                          type="button"
                          className="min-h-8 underline disabled:no-underline"
                          disabled={reported}
                          onClick={() => {
                            update((d) => void (d.messages.find((x) => x.id === m.id)!.reportedBy ??= []).push(me));
                            toast('Reported to the admin.');
                          }}
                        >
                          {reported ? 'Reported' : 'Report'}
                        </button>
                      )}
                      {((own && maySend) || can(event, me, 'moderate', now)) && (
                        <button type="button" className="min-h-8 underline" onClick={() => update((d) => void (d.messages.find((x) => x.id === m.id)!.removed = true))}>
                          Delete
                        </button>
                      )}
                    </div>
                    {can(event, me, 'moderate', now) && !!m.reportedBy?.length && <p className="text-xs font-bold">⚠️ Reported</p>}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <div ref={end} className="scroll-mb-40" />
      {maySend ? (
        <form
          className="sticky bottom-20 flex items-center gap-2 bg-page py-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            update((d) => sendMessage(d, event.id, text.trim()));
            setText('');
          }}
        >
          <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-soft focus-within:outline-2">
            <span aria-hidden>📎</span>
            <input type="file" className="sr-only" aria-label="Attach a photo or file" onChange={attach} />
          </label>
          <div className="relative min-w-0 flex-1">
            <MentionList state={state} mentions={mentions} />
            <input
              className="w-full"
              aria-label="Message"
              placeholder="Message, or @name"
              value={text}
              onKeyDown={mentions.onKeyDown}
              onChange={(e) => mentions.onTextChange(e.target.value)}
            />
          </div>
          <Button type="submit">Send</Button>
        </form>
      ) : (
        <p className="py-3 text-center text-muted">You cannot post in this chat.</p>
      )}
    </div>
  );
}
