import { Share } from '../models/Share.js';
import { List } from '../models/List.js';
import { Note } from '../models/Note.js';
import { notifyDataChange } from '../services/firebaseService.js';
import { broadcastToAll } from '../services/websocketService.js';

// Connected SSE clients for live updates across all users
const sseClients = new Set();

// Cache to prevent duplicate join notifications within 60 seconds
const recentJoins = new Map();

export const addSseClient = (res) => {
  sseClients.add(res);
  res.on('close', () => {
    sseClients.delete(res);
  });
};

export const broadcastShareEvent = (event) => {
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }

  // Also broadcast live to all connected WebSocket clients (mobile app & web)
  try {
    broadcastToAll({
      type: 'share:update',
      event
    });
  } catch (err) {
    console.error('[WS] broadcastShareEvent error:', err);
  }
};

/**
 * Propagate shared changes to all users who have this share in their board,
 * update the Share document, update the owner's original list/note,
 * update all collaborator copies in MongoDB, and broadcast to open browser sessions.
 * 
 * IMPORTANT: Exclude the actor who made the change from receiving notifications!
 * All OTHER collaborators and the owner receive notifications.
 */
export const syncShareAcrossAllUsers = async ({
  sid,
  itemId,
  ownerId,
  kind,
  content,
  mode,
  updatedBy,
  actorId,
  skipBroadcast = false
}) => {
  try {
    let share = null;
    if (sid) {
      share = await Share.findOne({ sid });
    } else if (itemId && ownerId) {
      share = await Share.findOne({ ownerId, itemId });
    }

    if (!share) return null;

    let hasModeChanged = false;
    let hasContentChanged = false;

    if (mode && mode !== share.mode) {
      share.mode = mode;
      hasModeChanged = true;
    }

    if (content) {
      const prev = share.content || {};
      if (share.kind === 'list') {
        const nameChanged = content.name !== undefined && content.name !== prev.name;
        const todosChanged = Array.isArray(content.todos) && JSON.stringify(content.todos) !== JSON.stringify(prev.todos);
        if (nameChanged || todosChanged) {
          hasContentChanged = true;
        }
      } else if (share.kind === 'note') {
        const titleChanged = content.title !== undefined && content.title !== prev.title;
        const htmlChanged = content.html !== undefined && content.html !== prev.html;
        if (titleChanged || htmlChanged) {
          hasContentChanged = true;
        }
      } else {
        hasContentChanged = JSON.stringify(content) !== JSON.stringify(prev);
      }

      if (hasContentChanged) {
        share.content = {
          ...prev,
          ...content
        };
        if (updatedBy) {
          share.updatedBy = updatedBy;
        }
      }
    }

    // If neither mode nor content changed, do not trigger DB rewrites, broadcasts or notifications
    if (!hasModeChanged && !hasContentChanged) {
      return share;
    }

    await share.save();

    // 1. Sync for Lists
    if (share.kind === 'list') {
      const listUpdate = {};
      if (share.content?.name !== undefined) listUpdate.name = share.content.name;
      if (share.content?.todos !== undefined) listUpdate.todos = share.content.todos;

      if (Object.keys(listUpdate).length > 0) {
        // Update owner's original list
        await List.findOneAndUpdate(
          { userId: share.ownerId, id: share.itemId },
          { $set: listUpdate }
        );

        // Update all collaborator lists in DB
        await List.updateMany(
          { 'shared.sid': share.sid },
          { $set: listUpdate }
        );
      }
    }

    // 2. Sync for Notes
    if (share.kind === 'note') {
      const noteUpdate = {};
      if (share.content?.title !== undefined) noteUpdate.title = share.content.title;
      if (share.content?.html !== undefined) noteUpdate.html = share.content.html;

      if (Object.keys(noteUpdate).length > 0) {
        // Update owner's original note
        await Note.findOneAndUpdate(
          { userId: share.ownerId, id: share.itemId },
          { $set: noteUpdate }
        );

        // Update all collaborator notes in DB
        await Note.updateMany(
          { 'shared.sid': share.sid },
          { $set: noteUpdate }
        );
      }
    }

    const event = {
      type: 'share_updated',
      sid: share.sid,
      itemId: share.itemId,
      kind: share.kind,
      mode: share.mode,
      ownerName: share.ownerName,
      content: share.content,
      updatedBy: share.updatedBy,
      actorId: actorId ? String(actorId) : undefined,
      updatedAt: share.updatedAt
    };

    if (!skipBroadcast) {
      broadcastShareEvent(event);
    }

    // Collect all recipients: owner + all collaborators, EXCLUDING the actor who made the change
    const recipientIds = new Set();
    if (share.ownerId) {
      recipientIds.add(String(share.ownerId));
    }

    if (share.kind === 'list') {
      const collabs = await List.find({ 'shared.sid': share.sid }).select('userId').lean();
      for (const c of collabs) {
        if (c.userId) recipientIds.add(String(c.userId));
      }
    } else {
      const collabs = await Note.find({ 'shared.sid': share.sid }).select('userId').lean();
      for (const c of collabs) {
        if (c.userId) recipientIds.add(String(c.userId));
      }
    }

    // CRITICAL: Never notify the user who made the change!
    if (actorId) {
      recipientIds.delete(String(actorId));
    }

    const actorName = updatedBy || 'A collaborator';
    const itemTitle = share.content?.name || share.content?.title || (share.kind === 'list' ? 'Shared List' : 'Shared Document');
    const itemLabel = share.kind === 'list' ? 'shared list' : 'shared document';
    const details = `${actorName} updated ${itemLabel}: "${itemTitle}"`;

    for (const recipientId of recipientIds) {
      notifyDataChange(recipientId, {
        entity: 'shared',
        action: 'updated',
        name: itemTitle,
        details,
        metadata: {
          sid: share.sid,
          kind: share.kind,
          actorId: actorId ? String(actorId) : undefined,
          actorName
        }
      }).catch(() => {});
    }

    return share;
  } catch (err) {
    console.error('Error in syncShareAcrossAllUsers:', err);
    return null;
  }
};

/**
 * Notify owner and existing collaborators when a new user joins a shared list or document.
 * The joining user is excluded from receiving the notification.
 */
export const notifyCollaboratorJoined = async ({ sid, joinerUser }) => {
  if (!sid || !joinerUser) return;
  try {
    const share = await Share.findOne({ sid });
    if (!share) return;

    const joinerId = String(joinerUser._id || joinerUser.id);
    const joinerName = joinerUser.name || joinerUser.username || 'A collaborator';

    // Deduplicate within 60s
    const cacheKey = `${sid}:${joinerId}`;
    const now = Date.now();
    if (recentJoins.has(cacheKey) && now - recentJoins.get(cacheKey) < 60000) {
      return;
    }
    recentJoins.set(cacheKey, now);
    if (recentJoins.size > 200) {
      for (const [k, ts] of recentJoins.entries()) {
        if (now - ts > 60000) recentJoins.delete(k);
      }
    }

    // Collect all recipients: owner + existing collaborators
    const recipientIds = new Set();
    if (share.ownerId) {
      recipientIds.add(String(share.ownerId));
    }

    if (share.kind === 'list') {
      const collabs = await List.find({ 'shared.sid': sid }).select('userId').lean();
      for (const c of collabs) {
        if (c.userId) recipientIds.add(String(c.userId));
      }
    } else {
      const collabs = await Note.find({ 'shared.sid': sid }).select('userId').lean();
      for (const c of collabs) {
        if (c.userId) recipientIds.add(String(c.userId));
      }
    }

    // CRITICAL: Exclude the joiner themselves
    recipientIds.delete(joinerId);

    const itemTitle = share.content?.name || share.content?.title || (share.kind === 'list' ? 'Shared List' : 'Shared Document');
    const itemLabel = share.kind === 'list' ? 'shared list' : 'shared document';
    const details = `${joinerName} joined ${itemLabel}: "${itemTitle}"`;

    for (const recipientId of recipientIds) {
      notifyDataChange(recipientId, {
        entity: 'shared',
        action: 'joined',
        name: itemTitle,
        details,
        metadata: {
          sid: share.sid,
          kind: share.kind,
          actorId: joinerId,
          actorName: joinerName
        }
      }).catch(() => {});
    }

    // Broadcast SSE event for live member badge updates across open client windows
    broadcastShareEvent({
      type: 'share_member_joined',
      sid: share.sid,
      kind: share.kind,
      member: {
        id: joinerId,
        name: joinerName,
        username: joinerUser.username || '',
        photo: joinerUser.photo || null,
        role: share.mode === 'edit' ? 'editor' : 'viewer',
        isOwner: false
      }
    });
  } catch (err) {
    console.error('Error in notifyCollaboratorJoined:', err);
  }
};

export const broadcastShareRevoked = (sid) => {
  broadcastShareEvent({
    type: 'share_revoked',
    sid
  });
};

