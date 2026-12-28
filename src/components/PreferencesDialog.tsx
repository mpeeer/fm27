import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Keyboard,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { AREA_MAP, AREA_SCREENS, SCREENS, SCREEN_MAP, type ScreenId } from '../navigation';
import {
  DEFAULT_BOOKMARKS,
  DENSITY_OPTIONS,
  LANDING_AREAS,
  SHORTCUT_ACTIONS,
  defaultShortcuts,
  shortcutFromEvent,
  shortcutLabel,
  type Prefs,
  type ShortcutActionId,
} from '../preferences';
import { useFocusTrap } from './useFocusTrap';

interface PreferencesDialogProps {
  open: boolean;
  prefs: Prefs;
  initialTab?: PrefTab;
  onChange: (next: Prefs) => void;
  onClose: () => void;
}

type PrefTab = 'display' | 'shortcuts' | 'bookmarks';

const TABS: { id: PrefTab; label: string; icon: typeof Bookmark }[] = [
  { id: 'display', label: 'Display & navigation', icon: SlidersHorizontal },
  { id: 'shortcuts', label: 'Keyboard shortcuts', icon: Keyboard },
  { id: 'bookmarks', label: 'Bookmarks', icon: Bookmark },
];

export function PreferencesDialog({ open, prefs, initialTab = 'display', onChange, onClose }: PreferencesDialogProps) {
  const [tab, setTab] = useState<PrefTab>(initialTab);
  const [recording, setRecording] = useState<ShortcutActionId | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, open);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      return;
    }
    setRecording(null);
    setRecordError(null);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  // Escape closes the dialog, unless a shortcut is being recorded (then it cancels the recording).
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !recording) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, recording, onClose]);

  // Capture the next key press while a shortcut row is recording.
  useEffect(() => {
    if (!open || !recording) return;
    const onKey = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') {
        setRecording(null);
        setRecordError(null);
        return;
      }
      const key = shortcutFromEvent(event);
      if (!key) return;
      const clash = SHORTCUT_ACTIONS.find(
        (action) => action.id !== recording && prefs.shortcuts[action.id].toLowerCase() === key.toLowerCase(),
      );
      if (clash) {
        setRecordError(`${shortcutLabel(key)} is already used by "${clash.label}". Pick another key.`);
        return;
      }
      onChange({ ...prefs, shortcuts: { ...prefs.shortcuts, [recording]: key } });
      setRecording(null);
      setRecordError(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, recording, prefs, onChange]);

  if (!open) return null;

  const setLanding = (area: keyof Prefs['landing'], screen: ScreenId) => {
    onChange({ ...prefs, landing: { ...prefs.landing, [area]: screen } });
  };

  const moveBookmark = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= prefs.bookmarks.length) return;
    const next = [...prefs.bookmarks];
    [next[index], next[target]] = [next[target], next[index]];
    onChange({ ...prefs, bookmarks: next });
  };

  const addBookmark = (id: ScreenId) => {
    if (prefs.bookmarks.includes(id)) return;
    onChange({ ...prefs, bookmarks: [...prefs.bookmarks, id] });
  };

  const removeBookmark = (id: ScreenId) => {
    onChange({ ...prefs, bookmarks: prefs.bookmarks.filter((item) => item !== id) });
  };

  const addableScreens = SCREENS.filter((item) => item.area !== 'matchday' && !prefs.bookmarks.includes(item.id));

  return (
    <div className="modal-backdrop pref-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="modal-card pref-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pref-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="pref-head">
          <div>
            <p className="eyebrow">Game setup</p>
            <h2 id="pref-title">Preferences</h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close preferences">
            <X size={18} />
          </button>
        </div>

        <div className="pref-tabs" role="tablist" aria-label="Preference sections">
          {TABS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                role="tab"
                aria-selected={tab === item.id}
                className={`pref-tab ${tab === item.id ? 'active' : ''}`}
                onClick={() => setTab(item.id)}
              >
                <Icon size={15} /> {item.label}
              </button>
            );
          })}
        </div>

        <div className="pref-body">
          {tab === 'display' && (
            <>
              <section className="pref-section">
                <h3>Information density</h3>
                <p className="pref-section-sub">Choose how much fits on screen. The whole game updates at once.</p>
                <div className="density-options" role="radiogroup" aria-label="Information density">
                  {DENSITY_OPTIONS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={prefs.density === option.id}
                      className={`density-option ${prefs.density === option.id ? 'active' : ''}`}
                      onClick={() => onChange({ ...prefs, density: option.id })}
                    >
                      <span className={`density-sample density-sample-${option.id}`} aria-hidden="true">
                        <i />
                        <i />
                        <i />
                      </span>
                      <span className="density-copy">
                        <strong>{option.label}</strong>
                        <small>{option.hint}</small>
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="pref-section">
                <h3>Landing spots</h3>
                <p className="pref-section-sub">
                  Pick the screen each primary menu opens first. Use the small arrow beside a primary menu to jump straight to
                  any other screen in that area.
                </p>
                <div className="landing-grid">
                  {LANDING_AREAS.map((area) => (
                    <label className="landing-row" key={area.id}>
                      <span>{area.label}</span>
                      <select
                        value={prefs.landing[area.id]}
                        onChange={(event) => setLanding(area.id, event.target.value as ScreenId)}
                      >
                        {AREA_SCREENS[area.id].map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </section>

              <section className="pref-section">
                <h3>Portal tiles</h3>
                <p className="pref-section-sub">
                  The League pulse and Squad snapshot tiles swap places with each other, and so do the League table and Club
                  inbox tiles. Use the <strong>Swap tile</strong> dropdown on the Portal itself; your choice is saved.
                </p>
              </section>
            </>
          )}

          {tab === 'shortcuts' && (
            <>
              <section className="pref-section">
                <h3>Keyboard shortcuts</h3>
                <p className="pref-section-sub">
                  Press a shortcut anywhere outside a text field. Pick <strong>Change</strong>, then press the key you want.
                  Escape cancels.
                </p>
                <div className="shortcut-list">
                  {SHORTCUT_ACTIONS.map((action) => {
                    const isRecording = recording === action.id;
                    return (
                      <div className={`shortcut-row ${isRecording ? 'recording' : ''}`} key={action.id}>
                        <span className="shortcut-name">{action.label}</span>
                        <span className="key-badge">{isRecording ? 'Press a key…' : shortcutLabel(prefs.shortcuts[action.id])}</span>
                        <button
                          type="button"
                          className={`btn btn-sm ${isRecording ? 'btn-primary' : 'btn-default'}`}
                          onClick={() => {
                            setRecording(isRecording ? null : action.id);
                            setRecordError(null);
                          }}
                        >
                          {isRecording ? 'Cancel' : 'Change'}
                        </button>
                      </div>
                    );
                  })}
                </div>
                {recordError && (
                  <p className="pref-error" role="alert">
                    {recordError}
                  </p>
                )}
                <button
                  type="button"
                  className="btn btn-default btn-sm pref-reset"
                  onClick={() => {
                    onChange({ ...prefs, shortcuts: defaultShortcuts() });
                    setRecording(null);
                    setRecordError(null);
                  }}
                >
                  <RotateCcw size={14} /> Reset shortcuts
                </button>
              </section>
            </>
          )}

          {tab === 'bookmarks' && (
            <>
              <section className="pref-section">
                <h3>Your bookmarks</h3>
                <p className="pref-section-sub">
                  Bookmarks sit in a bar under the secondary menu with text labels. Reorder them here, or use the{' '}
                  <strong>Bookmark</strong> button above the page content to add the screen you are viewing.
                </p>
                {prefs.bookmarks.length === 0 ? (
                  <p className="pref-note">No bookmarks yet. Add a screen from the list below.</p>
                ) : (
                  <ol className="bookmark-manage-list">
                    {prefs.bookmarks.map((id, index) => {
                      const item = SCREEN_MAP[id];
                      const Icon = item.icon;
                      return (
                        <li key={id} className="bookmark-manage-row">
                          <span className="bookmark-manage-order">{index + 1}</span>
                          <span className="bookmark-manage-icon">
                            <Icon size={15} />
                          </span>
                          <span className="bookmark-manage-name">
                            <strong>{item.label}</strong>
                            <small>{item.area === 'matchday' ? 'Matchday' : AREA_MAP[item.area].label}</small>
                          </span>
                          <button
                            type="button"
                            className="icon-btn icon-btn-sm"
                            onClick={() => moveBookmark(index, -1)}
                            disabled={index === 0}
                            aria-label={`Move ${item.label} up`}
                          >
                            <ArrowUp size={14} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn-sm"
                            onClick={() => moveBookmark(index, 1)}
                            disabled={index === prefs.bookmarks.length - 1}
                            aria-label={`Move ${item.label} down`}
                          >
                            <ArrowDown size={14} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn-sm"
                            onClick={() => removeBookmark(id)}
                            aria-label={`Remove ${item.label} bookmark`}
                          >
                            <Trash2 size={14} />
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </section>

              <section className="pref-section">
                <h3>Add a screen</h3>
                {addableScreens.length === 0 ? (
                  <p className="pref-note">Every screen is already bookmarked.</p>
                ) : (
                  <div className="bookmark-add-list">
                    {addableScreens.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          type="button"
                          key={item.id}
                          className="bookmark-add-chip"
                          onClick={() => addBookmark(item.id)}
                          aria-label={`Add ${item.label} to bookmarks`}
                        >
                          <Plus size={13} />
                          <Icon size={13} />
                          <span>{item.label}</span>
                          <small>{item.area === 'matchday' ? '' : AREA_MAP[item.area].label}</small>
                        </button>
                      );
                    })}
                  </div>
                )}
                <button
                  type="button"
                  className="btn btn-default btn-sm pref-reset"
                  onClick={() => onChange({ ...prefs, bookmarks: [...DEFAULT_BOOKMARKS] })}
                >
                  <RotateCcw size={14} /> Reset bookmarks
                </button>
              </section>
            </>
          )}
        </div>

        <div className="pref-foot">
          <span>Changes save automatically in this browser.</span>
          <button className="btn btn-primary btn-sm" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
