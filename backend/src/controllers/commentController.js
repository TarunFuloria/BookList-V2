import { Comment } from '../models/Comment.js';
import { List } from '../models/List.js';
import { Share } from '../models/Share.js';
import { broadcastToUsers } from '../services/websocketService.js';
import { notifyDataChange } from '../services/firebaseService.js';

/**
 * Helper to resolve the user's list and associated share
 */
const resolveUserList = async (userId, listId) => {
  let list = await List.findOne({ userId, id: listId });
  if (!list) {
    list = await List.findOne({ userId, _id: listId }).catch(() => null);
  }
  return list;
};

/**
 * Get all comments for a specific list.
 * Scoped strictly to the list (and its share sid if shared).
 */
export const getListComments = async (req, res) => {
  try {
    const { listId } = req.params;
    const userId = req.user._id;

    const list = await resolveUserList(userId, listId);
    if (!list) {
      return res.status(404).json({ message: 'List not found.' });
    }

    let filter = {};
    if (list.shared?.sid) {
      filter = {
        $or: [
          { sid: list.shared.sid },
          { listId: list.id }
        ]
      };
    } else {
      filter = {
        listId: list.id,
        userId
      };
    }

    const rawComments = await Comment.find(filter).sort({ createdAt: 1 }).lean();

    // Automatically mark all comments in this list as read by current user
    Comment.updateMany(
      { ...filter, readBy: { $ne: userId } },
      { $addToSet: { readBy: userId } }
    ).catch(err => console.error('Auto-mark comments read error:', err));

    const comments = rawComments.map(c => ({
      _id: c._id.toString(),
      id: c._id.toString(),
      listId: c.listId,
      sid: c.sid,
      userId: c.userId.toString(),
      authorName: c.authorName,
      authorUsername: c.authorUsername,
      authorPhoto: c.authorPhoto || null,
      text: c.text,
      createdAt: c.createdAt,
      isSelf: c.userId.toString() === userId.toString()
    }));

    res.json({ comments });
  } catch (err) {
    console.error('getListComments error:', err);
    res.status(500).json({ message: 'Error retrieving list comments.' });
  }
};

/**
 * Post a new live comment to a specific list.
 * Live-updates all associated members in real time via WebSocket.
 */
export const addListComment = async (req, res) => {
  try {
    const { listId } = req.params;
    const { text } = req.body;
    const user = req.user;

    const cleanText = (text || '').trim();
    if (!cleanText) {
      return res.status(400).json({ message: 'Comment text cannot be empty.' });
    }
    if (cleanText.length > 2000) {
      return res.status(400).json({ message: 'Comment exceeds 2000 character limit.' });
    }

    const list = await resolveUserList(user._id, listId);
    if (!list) {
      return res.status(404).json({ message: 'List not found.' });
    }

    const commentDoc = await Comment.create({
      listId: list.id,
      sid: list.shared?.sid || null,
      userId: user._id,
      authorName: user.name || user.username,
      authorUsername: user.username,
      authorPhoto: user.photo || null,
      text: cleanText,
      readBy: [user._id]
    });

    const formattedComment = {
      _id: commentDoc._id.toString(),
      id: commentDoc._id.toString(),
      listId: list.id,
      sid: list.shared?.sid || null,
      userId: user._id.toString(),
      authorName: user.name || user.username,
      authorUsername: user.username,
      authorPhoto: user.photo || null,
      text: cleanText,
      createdAt: commentDoc.createdAt,
      isSelf: false
    };

    // Determine all associated member recipient user IDs
    const recipientIds = new Set();
    recipientIds.add(user._id.toString());

    if (list.shared?.sid) {
      const share = await Share.findOne({ sid: list.shared.sid }).lean();
      if (share?.ownerId) {
        recipientIds.add(share.ownerId.toString());
      }
      const collaborators = await List.find({ 'shared.sid': list.shared.sid }).select('userId').lean();
      for (const c of collaborators) {
        if (c.userId) recipientIds.add(c.userId.toString());
      }
    }

    const recipientArr = Array.from(recipientIds);

    // 1. Instant WebSocket broadcast to all associated members
    try {
      broadcastToUsers(recipientArr, {
        type: 'list:comment:new',
        listId: list.id,
        sid: list.shared?.sid || null,
        comment: formattedComment
      });
    } catch (wsErr) {
      console.error('[WS] broadcast comment error:', wsErr);
    }

    // 2. In-app notification to all OTHER associated members
    const otherRecipients = recipientArr.filter(id => id !== user._id.toString());
    const snippet = cleanText.length > 60 ? cleanText.slice(0, 57) + '…' : cleanText;
    for (const recId of otherRecipients) {
      notifyDataChange(recId, {
        entity: 'lists',
        action: 'comment',
        name: list.name,
        details: `${user.name || user.username} commented on "${list.name}": "${snippet}"`,
        metadata: {
          listId: list.id,
          sid: list.shared?.sid || null,
          commentId: commentDoc._id.toString()
        }
      }).catch(() => {});
    }

    res.status(201).json({
      success: true,
      comment: {
        ...formattedComment,
        isSelf: true
      }
    });
  } catch (err) {
    console.error('addListComment error:', err);
    res.status(500).json({ message: 'Error posting comment.' });
  }
};

/**
 * Delete a comment from a list
 */
export const deleteListComment = async (req, res) => {
  try {
    const { listId, commentId } = req.params;
    const userId = req.user._id;

    const comment = await Comment.findById(commentId);
    if (!comment) {
      return res.status(404).json({ message: 'Comment not found.' });
    }

    const isAuthor = comment.userId.equals(userId);
    const isAdmin = req.user.role === 'admin';

    if (!isAuthor && !isAdmin) {
      return res.status(403).json({ message: 'You can only delete your own comments.' });
    }

    await Comment.findByIdAndDelete(commentId);

    // Notify all associated members of deletion
    const recipientIds = new Set();
    recipientIds.add(userId.toString());
    if (comment.sid) {
      const share = await Share.findOne({ sid: comment.sid }).lean();
      if (share?.ownerId) recipientIds.add(share.ownerId.toString());
      const collabs = await List.find({ 'shared.sid': comment.sid }).select('userId').lean();
      for (const c of collabs) {
        if (c.userId) recipientIds.add(c.userId.toString());
      }
    }

    try {
      broadcastToUsers(Array.from(recipientIds), {
        type: 'list:comment:delete',
        listId: comment.listId,
        sid: comment.sid,
        commentId: comment._id.toString()
      });
    } catch {}

    res.json({ success: true, message: 'Comment removed.' });
  } catch (err) {
    console.error('deleteListComment error:', err);
    res.status(500).json({ message: 'Error deleting comment.' });
  }
};

/**
 * Mark all comments for a specific list as read by current user
 */
export const markCommentsAsRead = async (req, res) => {
  try {
    const { listId } = req.params;
    const userId = req.user._id;

    const list = await resolveUserList(userId, listId);
    if (!list) {
      return res.status(404).json({ message: 'List not found.' });
    }

    let filter = {};
    if (list.shared?.sid) {
      filter = {
        $or: [
          { sid: list.shared.sid },
          { listId: list.id }
        ]
      };
    } else {
      filter = {
        listId: list.id,
        userId
      };
    }

    await Comment.updateMany(
      {
        ...filter,
        readBy: { $ne: userId }
      },
      {
        $addToSet: { readBy: userId }
      }
    );

    res.json({ success: true, listId: list.id });
  } catch (err) {
    console.error('markCommentsAsRead error:', err);
    res.status(500).json({ message: 'Error marking comments as read.' });
  }
};

/**
 * Get comment counts for all user lists (both total counts and unseen counts)
 */
export const getCommentCounts = async (req, res) => {
  try {
    const userId = req.user._id;
    const userLists = await List.find({ userId }).select('id shared').lean();

    const counts = {};
    const unseenCounts = {};

    for (const l of userLists) {
      let filter = {};
      if (l.shared?.sid) {
        filter = {
          $or: [{ sid: l.shared.sid }, { listId: l.id }]
        };
      } else {
        filter = { listId: l.id, userId };
      }
      const totalCount = await Comment.countDocuments(filter);
      counts[l.id] = totalCount;

      // Count only comments from other users not yet in readBy
      const unseen = await Comment.countDocuments({
        ...filter,
        userId: { $ne: userId },
        readBy: { $ne: userId }
      });
      unseenCounts[l.id] = unseen;
    }

    res.json({ counts, unseenCounts });
  } catch (err) {
    console.error('getCommentCounts error:', err);
    res.status(500).json({ message: 'Error fetching comment counts.' });
  }
};
