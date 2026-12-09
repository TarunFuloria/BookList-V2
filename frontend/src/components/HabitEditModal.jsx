import { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { HB_ICONS, HB_DAYS } from '../utils/habits';
import { XIcon } from './Icons';

const HabitEditModalInner = ({ habit, onClose, onSave, onDelete, showToast }) => {
  const isPreset = HB_ICONS.some(([, list]) => list.some(([x]) => x === habit.emoji));
  const [name, setName] = useState(habit.name || '');
  const [emoji, setEmoji] = useState(habit.emoji || '✅');
  const [ownEmoji, setOwnEmoji] = useState(isPreset ? '' : (habit.emoji || ''));
  const [days, setDays] = useState(
    Array.isArray(habit.days) && habit.days.length ? [...habit.days] : [0, 1, 2, 3, 4, 5, 6]
  );
  const nameInputRef = useRef(null);

  useEffect(() => {
    document.body.classList.add('modal-open');
    const t = setTimeout(() => {
      if (nameInputRef.current) {
        nameInputRef.current.focus();
        nameInputRef.current.select();
      }
    }, 10);
    return () => {
      clearTimeout(t);
      document.body.classList.remove('modal-open');
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSave = () => {
    const nm = name.trim().slice(0, 60);
    if (!nm) {
      showToast('Give the habit a name.');
      nameInputRef.current?.focus();
      return;
    }
    if (!days.length) {
      showToast('Pick at least one day.');
      return;
    }
    const own = ownEmoji.trim();
    const ownEmo = /\p{Extended_Pictographic}/u.test(own) ? [...own].slice(0, 3).join('') : '';
    onSave(habit.id, {
      name: nm,
      emoji: ownEmo || emoji,
      days: [...days].sort((a, b) => a - b)
    });
    onClose();
  };

  const handleDelete = () => {
    onDelete(habit.id);
    onClose();
  };

  const toggleDay = (idx) => {
    setDays(prev =>
      prev.includes(idx) ? prev.filter(d => d !== idx) : [...prev, idx].sort((a, b) => a - b)
    );
  };

  const handleOwnEmojiChange = (e) => {
    const val = e.target.value;
    setOwnEmoji(val);
    const trimmed = val.trim();
    if (/\p{Extended_Pictographic}/u.test(trimmed)) {
      setEmoji([...trimmed].slice(0, 3).join(''));
    }
  };

  return (
    <div
      className="modal-back"
      id="hbeBack"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label="Edit habit"
        style={{ maxWidth: '520px' }}
      >
        <div className="modal-head">
          <h2>Edit habit</h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close"
          >
            <XIcon />
          </button>
        </div>

        <div className="modal-body">
          <div className="field">
            <label htmlFor="hbeName">Habit</label>
            <input
              ref={nameInputRef}
              className="input"
              id="hbeName"
              maxLength={60}
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSave();
                }
              }}
            />
          </div>

          <div className="field">
            <label>Icon</label>
            {HB_ICONS.map(([group, list]) => (
              <div key={group}>
                <div className="hb-emo-g">{group}</div>
                <div className="hb-emojis">
                  {list.map(([icon, title]) => {
                    const isSelected = icon === emoji && !ownEmoji.trim();
                    return (
                      <button
                        key={icon}
                        type="button"
                        className={`hb-emo ${isSelected ? 'on' : ''}`}
                        title={title}
                        aria-label={title}
                        aria-pressed={isSelected}
                        onClick={() => {
                          setEmoji(icon);
                          setOwnEmoji('');
                        }}
                      >
                        {icon}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <div className="hb-emo-own">
              <span>Or type any emoji</span>
              <input
                className="input"
                id="hbeEmoOwn"
                maxLength={8}
                placeholder="🙂"
                aria-label="Your own emoji"
                autoComplete="off"
                value={ownEmoji}
                onChange={handleOwnEmojiChange}
              />
            </div>
          </div>

          <div className="field">
            <label>Days</label>
            <div className="hb-days">
              {HB_DAYS.map((dayLabel, i) => {
                const active = days.includes(i);
                return (
                  <button
                    key={dayLabel}
                    type="button"
                    className={`hb-day ${active ? 'on' : ''}`}
                    aria-pressed={active}
                    onClick={() => toggleDay(i)}
                  >
                    {dayLabel}
                  </button>
                );
              })}
            </div>
            <p className="hint">Only scheduled days count towards your completion rate.</p>
          </div>
        </div>

        <div className="modal-foot">
          <button
            type="button"
            className="text-btn danger"
            onClick={handleDelete}
          >
            Delete habit
          </button>
          <span className="grow"></span>
          <button
            type="button"
            className="pill plain"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="pill ink"
            onClick={handleSave}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
};

export const HabitEditModal = () => {
  const {
    habitsData,
    habitEditId,
    setHabitEditId,
    updateHabit,
    deleteHabit,
    showToast
  } = useApp();

  const habit = habitEditId && habitsData?.habits
    ? habitsData.habits.find(h => h.id === habitEditId) || null
    : null;

  if (!habit) return null;

  return (
    <HabitEditModalInner
      key={habit.id}
      habit={habit}
      onClose={() => setHabitEditId(null)}
      onSave={updateHabit}
      onDelete={deleteHabit}
      showToast={showToast}
    />
  );
};
