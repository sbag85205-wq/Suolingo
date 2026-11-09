import { Avatar } from './Avatar';
import { formatShort, formatTime } from '../lib/date';
import type { DailyMessage, Profile } from '../lib/api';

/** Chat-style bubble: author's character + nickname + message + date. */
export function MessageBubble({ message, author, mine }: { message: DailyMessage; author: Profile | null; mine: boolean }) {
  return (
    <div className={`chat ${mine ? 'mine' : ''}`}>
      <Avatar id={author?.avatar_id} size={36} alt={author?.nickname} />
      <div className="chat-body">
        <span className="chat-name">{author?.nickname ?? '알 수 없음'}{mine && <em> · 나</em>}</span>
        <p className="bubble">{message.content}</p>
        <time className="chat-time" dateTime={message.created_at}>
          {formatShort(message.date)} · {formatTime(message.created_at)}
          {message.updated_at !== message.created_at && ' (수정됨)'}
        </time>
      </div>
    </div>
  );
}
