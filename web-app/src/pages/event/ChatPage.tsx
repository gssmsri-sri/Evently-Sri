import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { formatWhen } from '../../lib/model';
import { useSession } from '../../lib/session';
import { useWorkspace } from '../../lib/workspace';
import { MentionInput, mentionedUserIds, type Mentionable } from '../../components/MentionInput';
import { ReplyPrompt } from '../../components/ReplyPrompt';
import { NotFoundInline } from '../NotFoundPage';
import { Icon } from '../../components/Icon';
import { InlineEmpty } from '../../components/EmptyState';

/** S11: event chat. Messages are read from and saved to the database. Type @ to mention someone. */
export default function ChatPage() {
  const { id = '' } = useParams();
  const { user } = useSession();
  const { eventById, messagesFor, profileById, postMessage, myRole, canSeeAttendees, canContribute } = useWorkspace();
  const event = eventById(id);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showJump, setShowJump] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const list = event ? messagesFor(id) : [];
  // @ suggestions follow the guest-list rule: everyone for organisers, organisers only when the list is hidden.
  const seeEveryone = myRole(id) === 'admin' || myRole(id) === 'coordinator' || canSeeAttendees(id);
  const candidates: Mentionable[] = event
    ? event.members
        .filter((m) => m.userId !== user!.id && (seeEveryone || m.role === 'admin'))
        .map((m) => ({ userId: m.userId, name: profileById(m.userId)?.displayName ?? '' }))
        .filter((c) => c.name)
    : [];

  // Newest message is always visible when the chat opens or a message arrives.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [list.length, id]);

  // Show the "Latest" button only when the reader has scrolled up.
  useEffect(() => {
    const onScroll = () => {
      const gap = document.documentElement.scrollHeight - window.scrollY - window.innerHeight;
      setShowJump(gap > 200);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [list.length]);

  if (!event) return <NotFoundInline />;

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setBusy(true);
    setError('');
    const err = await postMessage(id, body, mentionedUserIds(body, candidates));
    setBusy(false);
    if (err) {
      // The text stays in the box, so pressing Send again retries the same message.
      setError(`Not sent: ${err}. Your message is still in the box. Press Send to try again.`);
      return;
    }
    setText('');
  };

  const jumpToLatest = () => endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });

  return (
    <div className="chat">
      <ReplyPrompt eventId={id} what="read and send chat messages" />
      {list.length === 0 && canContribute(id) && <InlineEmpty icon="chat" tint="sky" title="No messages yet" text="Say hello to get the conversation going." />}
      <ol className="chat-thread" aria-label="Messages">
        {list.map((m) => {
          const own = m.authorId === user!.id;
          const author = profileById(m.authorId)?.displayName.split(' ')[0] ?? 'Former member';
          return (
            <li key={m.id} className={`msg ${own ? 'own' : ''}`}>
              <p className="msg-meta">{own ? 'You' : author} · {formatWhen(m.sentAt)}</p>
              <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.body}</p>
            </li>
          );
        })}
      </ol>
      <div ref={endRef} />

      <div className="chat-dock">
        {showJump && (
          <button type="button" className="jump-latest" onClick={jumpToLatest} aria-label="Jump to latest message">
            <Icon name="down" /> Latest
          </button>
        )}
        {error && <p className="field-error" role="alert">{error}</p>}
        <form className="composer" onSubmit={send}>
          <MentionInput
            ariaLabel="Message"
            placeholder="Message, or @name"
            value={text}
            onChange={setText}
            candidates={candidates}
            disabled={busy || !canContribute(id)}
          />
          <button type="submit" className="btn btn-primary composer-send" disabled={!text.trim() || busy || !canContribute(id)}>Send</button>
        </form>
      </div>
    </div>
  );
}
