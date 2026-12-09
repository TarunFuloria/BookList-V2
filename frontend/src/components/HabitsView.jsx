import { useState, useRef, useEffect } from 'react';
import Sortable from 'sortablejs';
import { useApp } from '../context/AppContext';
import { ymd, today0 } from '../utils/constants';
import {
  HB_DAYS,
  hbDow,
  hbMonday,
  hbDone,
  hbDue,
  hbStats,
  hbStreak,
  hbFmtRange
} from '../utils/habits';
import { BackIcon, CheckIcon, PlusIcon, GripIcon } from './Icons';

export const HabitsView = () => {
  const {
    habitsData,
    habitsWeek,
    setHabitsWeek,
    setHabitEditId,
    addHabit,
    toggleHabitTick,
    reorderHabits,
    setUi
  } = useApp();

  const [newHabitName, setNewHabitName] = useState('');
  const mainInputRef = useRef(null);
  const hbTableRef = useRef(null);
  const habitsCount = habitsData?.habits?.length || 0;

  // Drag to reorder habit rows
  useEffect(() => {
    if (!hbTableRef.current || habitsCount <= 1) return;
    const sortable = Sortable.create(hbTableRef.current, {
      animation: 160,
      handle: '.hb-grip',
      draggable: '.hb-tr.hb-data',
      ghostClass: 'sortable-ghost',
      chosenClass: 'sortable-chosen',
      dragClass: 'sortable-drag',
      onEnd: () => {
        const ids = Array.from(hbTableRef.current.querySelectorAll('.hb-tr.hb-data'))
          .map(c => c.dataset.id)
          .filter(Boolean);
        reorderHabits(ids);
      }
    });
    return () => {
      try { sortable.destroy(); } catch {}
    };
  }, [habitsCount, reorderHabits]);

  const handleBack = () => {
    if (window.history.state?.modalView) {
      window.history.back();
    } else {
      setUi(prev => ({ ...prev, viewing: false }));
    }
  };

  const handleAddHabit = (e) => {
    e.preventDefault();
    if (!addHabit(newHabitName)) {
      mainInputRef.current?.focus();
      return;
    }
    setNewHabitName('');
    mainInputRef.current?.focus();
  };

  if (!habitsData) {
    return (
      <>
        <div className="main-head hb-head">
          <button
            type="button"
            className="icon-btn back"
            id="back"
            aria-label="Back"
            onClick={handleBack}
          >
            <BackIcon />
          </button>
          <div className="title-wrap">
            <div className="title">Habits</div>
            <div className="sub">Loading…</div>
          </div>
        </div>
      </>
    );
  }

  const m = hbMonday(habitsWeek);
  const st = hbStats(habitsData, m);
  const prev = hbStats(habitsData, hbMonday(habitsWeek - 1));
  const t = today0();
  const tk = ymd(t);

  const label = habitsWeek === 0
    ? 'This week'
    : habitsWeek === -1
    ? 'Last week'
    : habitsWeek === 1
    ? 'Next week'
    : hbFmtRange(m);

  const habits = habitsData.habits || [];
  const todayDue = habits.filter(h => hbDue(h, t));
  const todayDone = todayDue.filter(h => hbDone(habitsData, h, tk));
  const diff = st.pct != null && prev.pct != null ? st.pct - prev.pct : null;
  const best = habits.reduce((b, h) => {
    const s = hbStreak(habitsData, h);
    return s > b.s ? { s, h } : b;
  }, { s: 0, h: null });
  const perfect = st.perDay.filter(x => x && x.done === x.due).length;
  const pctTxt = st.pct == null ? '—' : `${st.pct}%`;

  return (
    <>
      <div className="main-head hb-head">
        <button
          type="button"
          className="icon-btn back"
          id="back"
          aria-label="Back"
          onClick={handleBack}
        >
          <BackIcon />
        </button>
        <div className="title-wrap">
          <div className="title">Habits</div>
          <div className="sub">
            {label} · {hbFmtRange(m)} {m.getFullYear()}
          </div>
        </div>
        <div className="j-nav">
          <button
            type="button"
            className="icon-btn"
            aria-label="Previous week"
            onClick={() => setHabitsWeek(w => w - 1)}
          >
            <BackIcon size={20} />
          </button>
          {habitsWeek !== 0 ? (
            <button
              type="button"
              className="j-label"
              title="Back to this week"
              onClick={() => setHabitsWeek(0)}
            >
              {hbFmtRange(m)}
            </button>
          ) : (
            <span className="j-label">{hbFmtRange(m)}</span>
          )}
          <button
            type="button"
            className="icon-btn j-next"
            aria-label="Next week"
            onClick={() => setHabitsWeek(w => w + 1)}
          >
            <BackIcon size={20} />
          </button>
          {habitsWeek !== 0 && (
            <button
              type="button"
              className="pill plain"
              onClick={() => setHabitsWeek(0)}
            >
              This week
            </button>
          )}
        </div>
      </div>

      {!habits.length ? (
        <div className="hb-scroll" id="hbMain">
          <div className="hb-inner">
            <div className="crm-empty hb-empty">
              <b>Start with one or two habits</b>
              <span className="muted">
                Add the things you want to do every day — drink water, walk 30 minutes, read 10 pages. Tick them off each day and watch your weekly completion rate.
              </span>
              <form
                className="hb-add-row"
                id="hbNewMain"
                style={{ border: 0, padding: '4px 0 0', width: '100%' }}
                onSubmit={handleAddHabit}
                autoComplete="off"
              >
                <input
                  ref={mainInputRef}
                  className="input"
                  id="hbNewMainName"
                  placeholder="e.g. Read 10 pages"
                  maxLength={60}
                  aria-label="New habit name"
                  value={newHabitName}
                  onChange={(e) => setNewHabitName(e.target.value)}
                />
                <button className="send" type="submit" aria-label="Add habit">
                  <PlusIcon />
                </button>
              </form>
            </div>
          </div>
        </div>
      ) : (
        <div className="hb-scroll" id="hbMain">
          <div className="hb-inner">
            <div className="hb-stats">
            <div className="hb-stat hb-main-stat">
              <div
                className="hb-ring"
                style={{ '--p': st.pct || 0 }}
                role="img"
                aria-label={`Weekly completion ${pctTxt}`}
              >
                <b>{pctTxt}</b>
              </div>
              <div className="hb-main-txt">
                <small>Weekly completion</small>
                <b>{st.done} of {st.due} done</b>
                <span>
                  {diff == null ? (
                    st.due ? 'Keep going — every tick counts' : 'Nothing due yet this week'
                  ) : (
                    <>
                      <span className={diff >= 0 ? 'up' : 'down'}>
                        {diff >= 0 ? '▲' : '▼'} {Math.abs(diff)}%
                      </span>{' '}
                      vs previous week
                    </>
                  )}
                </span>
              </div>
            </div>

            <div className="hb-stat">
              <small>Today</small>
              <b>{todayDone.length}/{todayDue.length}</b>
              <span>
                {todayDue.length && todayDone.length === todayDue.length
                  ? 'All done 🎉'
                  : todayDue.length
                  ? `${todayDue.length - todayDone.length} to go`
                  : 'Rest day'}
              </span>
            </div>

            <div className="hb-stat">
              <small>Perfect days</small>
              <b>{perfect}</b>
              <span>this week</span>
            </div>

            <div className="hb-stat">
              <small>Best streak</small>
              <b>{best.s ? `🔥${best.s}` : '0'}</b>
              <span>{best.h ? best.h.name : 'days in a row'}</span>
            </div>
          </div>

          <div className="hb-table" role="table" aria-label="Habits this week" ref={hbTableRef}>
            <div className="hb-tr hb-th">
              <span className="hb-foot-l">Habit</span>
              {st.days.map((d, i) => (
                <span key={ymd(d)} className={`hb-dh ${ymd(d) === tk ? 'today' : ''}`}>
                  <small>{HB_DAYS[i]}</small>
                  <b>{d.getDate()}</b>
                </span>
              ))}
              <span className="hb-foot-l hb-pct-h">Week</span>
            </div>

            {habits.map((h) => {
              let due = 0;
              let done = 0;
              const cells = st.days.map((d) => {
                const k = ymd(d);
                const future = d > t;
                const on = hbDone(habitsData, h, k);
                const sched = h.days.includes(hbDow(d));
                const before = k < h.created;
                if (!future && hbDue(h, d)) {
                  due++;
                  if (on) done++;
                }
                const dayLabel = `${h.name}, ${d.toLocaleDateString(undefined, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'short'
                })}`;
                return (
                  <span key={k} className={`hb-cell ${k === tk ? 'today' : ''}`}>
                    <button
                      type="button"
                      className={`hb-chk ${on ? 'on' : ''} ${!sched || before ? 'na' : ''}`}
                      disabled={future}
                      aria-pressed={on}
                      aria-label={`${dayLabel}${on ? ', done' : ''}`}
                      title={future ? 'Not yet' : !sched ? 'Not scheduled — tick anyway' : ''}
                      onClick={() => toggleHabitTick(h.id, k)}
                    >
                      <CheckIcon size={20} />
                    </button>
                  </span>
                );
              });
              const p = due ? Math.round((done / due) * 100) : 0;

              return (
                <div className="hb-tr hb-data" key={h.id} data-id={h.id}>
                  <button
                    type="button"
                    className="hb-name"
                    title="Edit habit"
                    onClick={(e) => {
                      if (e.target.closest('.hb-grip')) return;
                      setHabitEditId(h.id);
                    }}
                  >
                    <span className="grip hb-grip" aria-hidden="true" title="Drag to reorder">
                      <GripIcon />
                    </span>
                    <span className="hb-em">{h.emoji}</span>
                    <span className="hb-nm">
                      <b>{h.name}</b>
                      <small>
                        {h.days.length === 7 ? 'Every day' : h.days.map(i => HB_DAYS[i]).join(' · ')}
                      </small>
                    </span>
                    <span className="hb-mob-pct">
                      <b>{done}/{due}</b> · {p}%
                    </span>
                  </button>
                  {cells}
                  <span className="hb-row-pct">
                    <span><b>{done}/{due}</b> · {p}%</span>
                    <span className="hb-bar"><i style={{ width: `${p}%` }} /></span>
                  </span>
                </div>
              );
            })}

            <div className="hb-tr hb-foot">
              <span className="hb-foot-l">Daily</span>
              {st.perDay.map((x, i) => (
                <span
                  key={ymd(st.days[i])}
                  className={`hb-cell ${x && x.done === x.due ? 'full' : ''} ${ymd(st.days[i]) === tk ? 'today' : ''}`}
                >
                  {x ? `${Math.round((x.done / x.due) * 100)}%` : ''}
                </span>
              ))}
              <span className="hb-foot-r"></span>
            </div>

            <form
              className="hb-add-row"
              id="hbNewMain"
              onSubmit={handleAddHabit}
              autoComplete="off"
            >
              <input
                ref={mainInputRef}
                className="input"
                id="hbNewMainName"
                placeholder="Add a habit"
                maxLength={60}
                aria-label="New habit name"
                value={newHabitName}
                onChange={(e) => setNewHabitName(e.target.value)}
              />
              <button className="send" type="submit" aria-label="Add habit">
                <PlusIcon />
              </button>
            </form>
          </div>
          </div>
        </div>
      )}
    </>
  );
};
