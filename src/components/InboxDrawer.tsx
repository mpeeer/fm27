import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  CalendarCheck,
  Dumbbell,
  Landmark,
  MailOpen,
  Sparkles,
  Telescope,
  Trophy,
  X,
} from 'lucide-react';
import type { InboxMessage, MessageType } from '../game/types';

const TYPE_META: Record<MessageType, { label: string; icon: typeof Landmark }> = {
  board: { label: 'Board', icon: Landmark },
  match: { label: 'Matchday', icon: Trophy },
  transfer: { label: 'Transfers', icon: ArrowLeftRight },
  scout: { label: 'Scouting', icon: Telescope },
  club: { label: 'Club', icon: Building2 },
  training: { label: 'Training', icon: Dumbbell },
  welcome: { label: 'Welcome', icon: Sparkles },
};

interface InboxDrawerProps {
  open: boolean;
  messages: InboxMessage[];
  onClose: () => void;
  onRead: (id: string) => void;
  onReadAll: () => void;
}

export function InboxDrawer({ open, messages, onClose, onRead, onReadAll }: InboxDrawerProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const firstUnread = messages.find((m) => !m.read) ?? messages[0];
    setSelectedId(firstUnread?.id ?? null);
    if (firstUnread && !firstUnread.read) onRead(firstUnread.id);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // We only want to pick an initial message when the drawer opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;
  const unread = messages.filter((m) => !m.read).length;

  const select = (message: InboxMessage) => {
    setSelectedId(message.id);
    if (!message.read) onRead(message.id);
  };

  return (
    <div className="drawer-backdrop" onMouseDown={onClose}>
      <aside className="drawer inbox-drawer" aria-label="Club inbox" onMouseDown={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <div>
            <p className="eyebrow">Club desk</p>
            <h2>Inbox</h2>
          </div>
          <div className="drawer-head-actions">
            {unread > 0 && (
              <button className="btn btn-ghost btn-sm" onClick={onReadAll}>
                <MailOpen size={15} /> Mark all read
              </button>
            )}
            <button className="icon-btn" onClick={onClose} aria-label="Close inbox">
              <X size={19} />
            </button>
          </div>
        </div>
        {messages.length === 0 ? (
          <div className="empty-state">
            <CalendarCheck size={28} />
            <h3>No messages yet</h3>
            <p>Board notes, match reports and scout updates will arrive here.</p>
          </div>
        ) : (
          <div className="inbox-list">
            {messages.map((message) => {
              const meta = TYPE_META[message.type];
              const Icon = meta.icon;
              const active = message.id === selectedId;
              return (
                <article key={message.id} className={`inbox-item ${active ? 'active' : ''} ${message.read ? 'read' : 'unread'}`}>
                  <button className="inbox-item-head" onClick={() => select(message)} aria-expanded={active}>
                    <span className={`inbox-icon inbox-icon-${message.type}`}>
                      <Icon size={16} />
                    </span>
                    <span className="inbox-item-text">
                      <span className="inbox-item-meta">
                        {meta.label} · {message.dateLabel}
                      </span>
                      <span className="inbox-item-title">
                        {message.title}
                        {!message.read && <span className="unread-dot" aria-label="Unread" />}
                      </span>
                    </span>
                  </button>
                  {active && <div className="inbox-body">{message.body}</div>}
                </article>
              );
            })}
          </div>
        )}
      </aside>
    </div>
  );
}
