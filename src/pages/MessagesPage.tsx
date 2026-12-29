import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Building2,
  Dumbbell,
  Globe,
  Landmark,
  Sparkles,
  Telescope,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import type { InboxMessage, MessageType, PageId } from '../game/types';

interface TopicMeta {
  label: string;
  icon: LucideIcon;
  next?: { label: string; page: PageId };
}

const TOPIC_ORDER: MessageType[] = ['board', 'match', 'transfer', 'scout', 'training', 'club', 'international', 'welcome'];

const TOPIC_META: Record<MessageType, TopicMeta> = {
  board: { label: 'Board', icon: Landmark, next: { label: 'Open club office', page: 'club' } },
  match: { label: 'Matchday', icon: Trophy, next: { label: 'View league table', page: 'season' } },
  transfer: { label: 'Transfers', icon: ArrowLeftRight, next: { label: 'Open transfer market', page: 'transfers' } },
  scout: { label: 'Scouting', icon: Telescope, next: { label: 'Open scouting network', page: 'scouting' } },
  training: { label: 'Training', icon: Dumbbell, next: { label: 'Open weekly plan', page: 'training' } },
  club: { label: 'Club', icon: Building2, next: { label: 'Open club office', page: 'club' } },
  international: { label: 'International', icon: Globe, next: { label: 'Open International hub', page: 'international' } },
  welcome: { label: 'Welcome', icon: Sparkles, next: { label: 'Open tactics board', page: 'tactics' } },
};

interface MessagesPageProps {
  messages: InboxMessage[];
  onRead: (id: string) => void;
  onNavigate: (page: PageId) => void;
}

export function MessagesPage({ messages, onRead, onNavigate }: MessagesPageProps) {
  const [filter, setFilter] = useState<MessageType | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const first = messages.find((m) => !m.read) ?? messages[0];
    return first?.id ?? null;
  });
  const counts = useMemo(() => {
    const map: Record<MessageType, number> = { board: 0, match: 0, transfer: 0, scout: 0, training: 0, club: 0, international: 0, welcome: 0 };
    for (const message of messages) map[message.type] += 1;
    return map;
  }, [messages]);

  const topics = TOPIC_ORDER.filter((type) => counts[type] > 0);
  const visible = filter === 'all' ? messages : messages.filter((m) => m.type === filter);
  const selected = visible.find((m) => m.id === selectedId) ?? visible[0] ?? null;

  // Whatever message is shown in the reading pane counts as read, including one surfaced by a topic filter.
  useEffect(() => {
    if (selected && !selected.read) onRead(selected.id);
  }, [selected, onRead]);

  const openMessage = (message: InboxMessage) => {
    setSelectedId(message.id);
    if (!message.read) onRead(message.id);
  };

  return (
    <div className="messages-page">
      <div className="page-head">
        <div>
          <p className="eyebrow">Portal · Messages</p>
          <h1>Club messages</h1>
          <p className="page-sub">
            Every club message, colour-coded by topic. Pick a topic on the left, then read the full message beside it.
          </p>
        </div>
      </div>

      <div className="messages-layout">
        <section className="panel messages-list-panel" aria-label="Message list">
          <div className="messages-filter" role="group" aria-label="Filter by topic">
            <button
              className={`msg-pill msg-pill-all ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
              aria-pressed={filter === 'all'}
            >
              All <span>{messages.length}</span>
            </button>
            {topics.map((type) => {
              const meta = TOPIC_META[type];
              const Icon = meta.icon;
              return (
                <button
                  key={type}
                  className={`msg-pill msg-${type} ${filter === type ? 'active' : ''}`}
                  onClick={() => setFilter(type)}
                  aria-pressed={filter === type}
                >
                  <Icon size={13} /> {meta.label} <span>{counts[type]}</span>
                </button>
              );
            })}
          </div>

          <div className="messages-list">
            {visible.length === 0 && <div className="empty-state">No messages in this topic yet.</div>}
            {visible.map((message) => {
              const meta = TOPIC_META[message.type];
              const Icon = meta.icon;
              const active = selected?.id === message.id;
              return (
                <article
                  key={message.id}
                  className={`message-card msg-${message.type} ${active ? 'active' : ''} ${message.read ? '' : 'unread'}`}
                >
                  <button
                    className="message-card-button"
                    onClick={() => openMessage(message)}
                    aria-expanded={active}
                    aria-current={active ? 'true' : undefined}
                  >
                    <span className="message-topic-icon">
                      <Icon size={17} />
                    </span>
                    <span className="message-card-text">
                      <span className="message-card-top">
                        <span className="message-topic-chip">{meta.label}</span>
                        <span className="message-date">{message.dateLabel}</span>
                      </span>
                      <strong className="message-card-title">{message.title}</strong>
                      <span className="message-card-preview">{message.body}</span>
                    </span>
                    <span className={`unread-dot ${message.read ? 'read' : ''}`} aria-label={message.read ? 'Read' : 'Unread'} />
                  </button>
                  {active && (
                    <div className="message-inline-body">
                      <p>{message.body}</p>
                      {meta.next && (
                        <button className="link-btn" onClick={() => onNavigate(meta.next!.page)}>
                          {meta.next.label} <ArrowRight size={13} />
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>

        <aside className="panel message-pane" aria-label="Selected message" aria-live="polite">
          {selected ? (
            (() => {
              const meta = TOPIC_META[selected.type];
              const Icon = meta.icon;
              return (
                <>
                  <div className="message-pane-head">
                    <span className="message-topic-chip">
                      <Icon size={13} /> {meta.label}
                    </span>
                    <span className="message-pane-date">{selected.dateLabel}</span>
                  </div>
                  <h2 className="message-pane-title">{selected.title}</h2>
                  <div className="message-pane-body">{selected.body}</div>
                  {meta.next && (
                    <div className="message-pane-foot">
                      <button className="btn btn-primary btn-sm" onClick={() => onNavigate(meta.next!.page)}>
                        {meta.next.label} <ArrowRight size={14} />
                      </button>
                    </div>
                  )}
                </>
              );
            })()
          ) : (
            <div className="empty-state">Select a message to read it here.</div>
          )}
        </aside>
      </div>
    </div>
  );
}
