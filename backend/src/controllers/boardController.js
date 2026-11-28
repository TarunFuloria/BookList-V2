import { List } from '../models/List.js';
import { Note } from '../models/Note.js';
import { User } from '../models/User.js';
import { Share } from '../models/Share.js';
import { syncShareAcrossAllUsers, notifyCollaboratorJoined } from '../utils/shareSync.js';
import { recordLog } from '../services/auditLogService.js';

const normalizeTodo = (t) => {
  if (!t) return null;
  return {
    id: String(t.id || ''),
    text: String(t.text || '').trim(),
    done: Boolean(t.done),
    starred: Boolean(t.starred)
  };
};

const areTodosIdentical = (prevTodos = [], nextTodos = []) => {
  if (prevTodos.length !== nextTodos.length) return false;
  const prevMap = new Map();
  for (const pt of prevTodos) {
    if (pt?.id) prevMap.set(String(pt.id), normalizeTodo(pt));
  }
  for (const nt of nextTodos) {
    if (!nt?.id) return false;
    const p = prevMap.get(String(nt.id));
    if (!p) return false;
    const n = normalizeTodo(nt);
    if (p.text !== n.text || p.done !== n.done || p.starred !== n.starred) {
      return false;
    }
  }
  return true;
};

export const getBoard = async (req, res) => {
  try {
    const userId = req.user._id;

    let lists = await List.find({ userId }).sort({ order: 1, createdAt: 1 });
    let notes = await Note.find({ userId }).sort({ order: 1, createdAt: -1 });

    const user = await User.findById(userId);

    // Fetch freshest shared content for any shared lists or notes
    const shareSids = [
      ...lists.map(l => l.shared?.sid).filter(Boolean),
      ...notes.map(n => n.shared?.sid).filter(Boolean)
    ];

    if (shareSids.length > 0) {
      const shares = await Share.find({ sid: { $in: shareSids } }).populate('ownerId', 'name username photo email');
      const shareMap = new Map(shares.map(s => [s.sid, s]));

      // Query all users who have these shares in their boards
      const allCollabLists = await List.find({
        'shared.sid': { $in: shareSids }
      }).populate('userId', 'name username photo email');

      const allCollabNotes = await Note.find({
        'shared.sid': { $in: shareSids }
      }).populate('userId', 'name username photo email');

      // Map sid -> list of associated members { id, name, username, photo, role, isOwner }
      const sidMembersMap = new Map();
      for (const sh of shares) {
        const sid = sh.sid;
        const membersList = [];
        const seenUserIds = new Set();

        // 1. Owner
        if (sh.ownerId) {
          seenUserIds.add(String(sh.ownerId._id));
          membersList.push({
            id: String(sh.ownerId._id),
            name: sh.ownerId.name || sh.ownerName || 'Owner',
            username: sh.ownerId.username || '',
            photo: sh.ownerId.photo || null,
            role: 'owner',
            isOwner: true
          });
        } else {
          membersList.push({
            id: 'owner',
            name: sh.ownerName || 'Owner',
            username: '',
            photo: null,
            role: 'owner',
            isOwner: true
          });
        }

        // 2. Collaborators from lists
        if (sh.kind === 'list') {
          const collabs = allCollabLists.filter(l => l.shared?.sid === sid);
          for (const item of collabs) {
            if (item.userId && !seenUserIds.has(String(item.userId._id))) {
              seenUserIds.add(String(item.userId._id));
              membersList.push({
                id: String(item.userId._id),
                name: item.userId.name || item.userId.username || 'Collaborator',
                username: item.userId.username || '',
                photo: item.userId.photo || null,
                role: sh.mode === 'edit' ? 'editor' : 'viewer',
                isOwner: false
              });
            }
          }
        } else {
          // Collaborators from notes
          const collabs = allCollabNotes.filter(n => n.shared?.sid === sid);
          for (const item of collabs) {
            if (item.userId && !seenUserIds.has(String(item.userId._id))) {
              seenUserIds.add(String(item.userId._id));
              membersList.push({
                id: String(item.userId._id),
                name: item.userId.name || item.userId.username || 'Collaborator',
                username: item.userId.username || '',
                photo: item.userId.photo || null,
                role: sh.mode === 'edit' ? 'editor' : 'viewer',
                isOwner: false
              });
            }
          }
        }

        sidMembersMap.set(sid, membersList);
      }

      lists = lists.map(l => {
        const sid = l.shared?.sid;
        if (sid && shareMap.has(sid)) {
          const sh = shareMap.get(sid);
          const members = sidMembersMap.get(sid) || [];
          return {
            id: l.id,
            name: sh.content?.name ?? l.name,
            starred: l.starred,
            todos: sh.content?.todos ?? l.todos,
            shared: {
              ...(l.shared || {}),
              mode: sh.mode,
              ownerName: sh.ownerName,
              ownerPhoto: sh.ownerId?.photo || null,
              members,
              memberCount: members.length
            }
          };
        }
        return {
          id: l.id,
          name: l.name,
          starred: l.starred,
          todos: l.todos,
          shared: l.shared || null
        };
      });

      notes = notes.map(n => {
        const sid = n.shared?.sid;
        if (sid && shareMap.has(sid)) {
          const sh = shareMap.get(sid);
          const members = sidMembersMap.get(sid) || [];
          return {
            id: n.id,
            title: sh.content?.title ?? n.title,
            starred: n.starred,
            shared: {
              ...(n.shared || {}),
              mode: sh.mode,
              ownerName: sh.ownerName,
              ownerPhoto: sh.ownerId?.photo || null,
              members,
              memberCount: members.length
            }
          };
        }
        return {
          id: n.id,
          title: n.title,
          starred: n.starred,
          shared: n.shared || null
        };
      });
    } else {
      lists = lists.map(l => ({
        id: l.id,
        name: l.name,
        starred: l.starred,
        todos: l.todos,
        shared: l.shared || null
      }));
      notes = notes.map(n => ({
        id: n.id,
        title: n.title,
        starred: n.starred,
        shared: n.shared || null
      }));
    }

    res.json({
      lists,
      notes,
      activeId: user.activeId || (lists[0] ? lists[0].id : null),
      activeNoteId: user.activeNoteId || (notes[0] ? notes[0].id : null),
      tab: user.tab || 'lists',
      prefs: user.prefs
    });
  } catch (err) {
    console.error('getBoard error:', err);
    res.status(500).json({ message: 'Error loading board.' });
  }
};

export const syncBoard = async (req, res) => {
  try {
    const userId = req.user._id;
    const { lists, notes, activeId, activeNoteId, tab } = req.body;

    // Sync lists
    if (Array.isArray(lists)) {
      const existingLists = await List.find({ userId });
      const currentIds = lists.map(l => l.id);
      const existingMap = new Map(existingLists.map(l => [l.id, l]));

      // Guard: do NOT wipe all existing lists if incoming lists array is suddenly empty
      if (existingLists.length > 0 && currentIds.length === 0) {
        console.warn(`[syncBoard] Prevented accidental wipe of ${existingLists.length} lists for user ${userId}`);
      } else {
        // Log deletions
        const deletedLists = existingLists.filter(el => !currentIds.includes(el.id));
        for (const del of deletedLists) {
          await recordLog({
            action: 'delete_list',
            category: 'lists',
            actor: req.user,
            details: `Deleted list '${del.name}' (${del.todos?.length || 0} items)`,
            targetId: del.id,
            targetType: 'list',
            previousState: del.toObject(),
            canUndo: true
          });
        }

        for (let i = 0; i < lists.length; i++) {
          const item = lists[i];
          const prev = existingMap.get(item.id);

          if (!prev) {
            // Log creation
            await recordLog({
              action: 'create_list',
              category: 'lists',
              actor: req.user,
              details: `Created list '${item.name || 'Untitled list'}'`,
              targetId: item.id,
              targetType: 'list',
              newState: item,
              canUndo: true
            });
          } else {
            // Log list rename
            if ((prev.name || '').trim() !== (item.name || '').trim()) {
              recordLog({
                action: 'rename_list',
                category: 'lists',
                actor: req.user,
                details: `Renamed list '${prev.name}' to '${item.name}'`,
                targetId: item.id,
                targetType: 'list',
                canUndo: true
              }).catch(() => {});
            }

            // Log task changes only if tasks actually changed
            const prevTodos = prev.todos || [];
            const nextTodos = item.todos || [];
            if (!areTodosIdentical(prevTodos, nextTodos)) {
              const addedTodo = nextTodos.find(nt => !prevTodos.some(pt => pt.id === nt.id));
              if (addedTodo) {
                recordLog({
                  action: 'add_todo',
                  category: 'lists',
                  actor: req.user,
                  details: `Added task "${addedTodo.text || 'Untitled'}" to '${item.name}'`,
                  targetId: addedTodo.id,
                  targetType: 'todo',
                  canUndo: true
                }).catch(() => {});
              } else {
                const removedTodo = prevTodos.find(pt => !nextTodos.some(nt => nt.id === pt.id));
                if (removedTodo) {
                  recordLog({
                    action: 'delete_todo',
                    category: 'lists',
                    actor: req.user,
                    details: `Deleted task "${removedTodo.text || 'Untitled'}" from '${item.name}'`,
                    targetId: removedTodo.id,
                    targetType: 'todo',
                    canUndo: true
                  }).catch(() => {});
                } else {
                  const toggledTodo = nextTodos.find(nt => {
                    const pt = prevTodos.find(p => p.id === nt.id);
                    return pt && Boolean(pt.done) !== Boolean(nt.done);
                  });
                  if (toggledTodo) {
                    recordLog({
                      action: toggledTodo.done ? 'complete_todo' : 'reopen_todo',
                      category: 'lists',
                      actor: req.user,
                      details: `${toggledTodo.done ? 'Completed' : 'Reopened'} task "${toggledTodo.text || 'Untitled'}" in '${item.name}'`,
                      targetId: toggledTodo.id,
                      targetType: 'todo',
                      canUndo: true
                    }).catch(() => {});
                  } else {
                    const editedTodo = nextTodos.find(nt => {
                      const pt = prevTodos.find(p => p.id === nt.id);
                      return pt && (pt.text || '').trim() !== (nt.text || '').trim();
                    });
                    if (editedTodo) {
                      recordLog({
                        action: 'update_todo',
                        category: 'lists',
                        actor: req.user,
                        details: `Updated task "${editedTodo.text || 'Untitled'}" in '${item.name}'`,
                        targetId: editedTodo.id,
                        targetType: 'todo',
                        canUndo: true
                      }).catch(() => {});
                    }
                  }
                }
              }
            }
          }

          await List.findOneAndUpdate(
            { userId, id: item.id },
            {
              userId,
              id: item.id,
              name: item.name || 'Untitled list',
              starred: !!item.starred,
              order: i,
              todos: item.todos || [],
              shared: item.shared || null
            },
            { upsert: true, new: true }
          );

          // Check if this user is joining an existing shared list
          if (item.shared?.sid && !item.shared.own) {
            if (!prev || prev.shared?.sid !== item.shared.sid) {
              notifyCollaboratorJoined({ sid: item.shared.sid, joinerUser: req.user }).catch(() => {});
            }
          }

          // If this list is shared, propagate changes to Share and all collaborators (excluding this actor)
          // Guard: Only sync if list name or todos actually changed compared to previous state
          if (item.shared?.sid) {
            const hasChanged = !prev || (prev.name || '').trim() !== (item.name || '').trim() || !areTodosIdentical(prev.todos, item.todos);
            if (hasChanged) {
              syncShareAcrossAllUsers({
                sid: item.shared.sid,
                kind: 'list',
                content: { name: item.name, todos: item.todos },
                updatedBy: req.user?.name || req.user?.username || 'Someone',
                actorId: userId
              }).catch(() => {});
            }
          }
        }
        // Remove any list not in incoming list array
        await List.deleteMany({ userId, id: { $nin: currentIds } });
      }
    }

    // Sync notes order / metadata
    if (Array.isArray(notes)) {
      const existingNotes = await Note.find({ userId });
      const currentNoteIds = notes.map(n => n.id);
      const existingNoteMap = new Map(existingNotes.map(n => [n.id, n]));

      // Guard: do NOT wipe all existing notes if incoming notes array is suddenly empty
      if (existingNotes.length > 0 && currentNoteIds.length === 0) {
        console.warn(`[syncBoard] Prevented accidental wipe of ${existingNotes.length} notes for user ${userId}`);
      } else {
        // Log deleted notes
        const deletedNotes = existingNotes.filter(en => !currentNoteIds.includes(en.id));
        for (const del of deletedNotes) {
          await recordLog({
            action: 'delete_note',
            category: 'notes',
            actor: req.user,
            details: `Deleted note '${del.title || 'Untitled note'}'`,
            targetId: del.id,
            targetType: 'note',
            previousState: del.toObject(),
            canUndo: true
          });
        }

        for (let i = 0; i < notes.length; i++) {
          const item = notes[i];
          const prev = existingNoteMap.get(item.id);

          if (!prev) {
            await recordLog({
              action: 'create_note',
              category: 'notes',
              actor: req.user,
              details: `Created note '${item.title || 'Untitled note'}'`,
              targetId: item.id,
              targetType: 'note',
              newState: item,
              canUndo: true
            });
          } else if (prev.title !== item.title) {
            recordLog({
              action: 'update_note',
              category: 'notes',
              actor: req.user,
              details: `Renamed note '${prev.title || 'Untitled note'}' to '${item.title || 'Untitled note'}'`,
              targetId: item.id,
              targetType: 'note',
              canUndo: true
            }).catch(() => {});
          }

          await Note.findOneAndUpdate(
            { userId, id: item.id },
            {
              $set: {
                title: item.title || '',
                starred: !!item.starred,
                order: i,
                shared: item.shared || null
              }
            },
            { upsert: true }
          );

          // Check if this user is joining an existing shared note
          if (item.shared?.sid && !item.shared.own) {
            if (!prev || prev.shared?.sid !== item.shared.sid) {
              notifyCollaboratorJoined({ sid: item.shared.sid, joinerUser: req.user }).catch(() => {});
            }
          }

          // If this note is shared, propagate title change (excluding this actor from notification)
          // Guard: Only sync if title actually changed compared to previous state
          if (item.shared?.sid && item.title) {
            const hasChanged = !prev || prev.title !== item.title;
            if (hasChanged) {
              syncShareAcrossAllUsers({
                sid: item.shared.sid,
                kind: 'note',
                content: { title: item.title },
                updatedBy: req.user?.name || req.user?.username || 'Someone',
                actorId: userId
              }).catch(() => {});
            }
          }
        }
        await Note.deleteMany({ userId, id: { $nin: currentNoteIds } });
      }
    }

    // Update user active state
    await User.findByIdAndUpdate(userId, {
      ...(activeId !== undefined && { activeId }),
      ...(activeNoteId !== undefined && { activeNoteId }),
      ...(tab && { tab })
    });

    res.json({ success: true, updatedAt: Date.now() });
  } catch (err) {
    console.error('syncBoard error:', err);
    res.status(500).json({ message: 'Error syncing board data.' });
  }
};

export const createList = async (req, res) => {
  try {
    const userId = req.user._id;
    const { id, name, starred = false, todos = [] } = req.body;

    const count = await List.countDocuments({ userId });
    const newList = await List.create({
      userId,
      id,
      name: name.trim() || 'Untitled list',
      starred,
      order: count,
      todos
    });

    await recordLog({
      action: 'create_list',
      category: 'lists',
      actor: req.user,
      details: `Created list '${newList.name}'`,
      targetId: newList.id,
      targetType: 'list',
      newState: newList.toObject(),
      canUndo: true
    });

    res.status(201).json({
      id: newList.id,
      name: newList.name,
      starred: newList.starred,
      todos: newList.todos
    });
  } catch (err) {
    console.error('createList error:', err);
    res.status(500).json({ message: 'Error creating list.' });
  }
};

export const updateList = async (req, res) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;
    const { name, starred, todos } = req.body;

    const list = await List.findOne({ userId, id });
    if (!list) return res.status(404).json({ message: 'List not found.' });

    const previousState = list.toObject();

    if (name !== undefined) list.name = name.trim();
    if (starred !== undefined) list.starred = starred;
    if (Array.isArray(todos)) list.todos = todos;

    await list.save();

    await recordLog({
      action: 'update_list',
      category: 'lists',
      actor: req.user,
      details: `Updated list '${list.name}'`,
      targetId: list.id,
      targetType: 'list',
      previousState,
      newState: list.toObject(),
      canUndo: true
    });

    // If this list is shared, notify other collaborators (actor excluded)
    if (list.shared?.sid) {
      syncShareAcrossAllUsers({
        sid: list.shared.sid,
        kind: 'list',
        content: { name: list.name, todos: list.todos },
        updatedBy: req.user?.name || req.user?.username || 'Someone',
        actorId: userId
      }).catch(() => {});
    }

    res.json({
      id: list.id,
      name: list.name,
      starred: list.starred,
      todos: list.todos
    });
  } catch (err) {
    console.error('updateList error:', err);
    res.status(500).json({ message: 'Error updating list.' });
  }
};

export const deleteList = async (req, res) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;

    const list = await List.findOne({ userId, id });
    if (!list) return res.status(404).json({ message: 'List not found.' });

    const previousState = list.toObject();
    await List.deleteOne({ userId, id });

    await recordLog({
      action: 'delete_list',
      category: 'lists',
      actor: req.user,
      details: `Deleted list '${list.name}' (${list.todos?.length || 0} items)`,
      targetId: list.id,
      targetType: 'list',
      previousState,
      canUndo: true
    });

    res.json({ message: 'List deleted successfully.' });
  } catch (err) {
    console.error('deleteList error:', err);
    res.status(500).json({ message: 'Error deleting list.' });
  }
};

export const getListById = async (req, res) => {
  try {
    const { id } = req.params;
    const list = await List.findOne({ id }).populate('userId', 'name username photo').lean();
    if (!list) {
      return res.status(404).json({ message: 'List not found.' });
    }

    const isOwner = String(list.userId?._id || list.userId) === String(req.user._id);
    const isAdminOrCrm = req.user.role === 'admin' || Boolean(req.user.crm);

    if (!isOwner && !isAdminOrCrm && !list.shared?.sid) {
      return res.status(403).json({ message: 'Access denied.' });
    }

    const ownerName = list.userId?.name || list.userId?.username || 'Owner';
    const formattedList = {
      ...list,
      ownerName,
      shared: list.shared
        ? { ...list.shared, own: isOwner, ownerName: list.shared.ownerName || ownerName }
        : (!isOwner ? { sid: null, mode: isAdminOrCrm ? 'edit' : 'view', ownerName, own: false } : null)
    };

    res.json({ list: formattedList });
  } catch (err) {
    console.error('getListById error:', err);
    res.status(500).json({ message: 'Error retrieving list.' });
  }
};
