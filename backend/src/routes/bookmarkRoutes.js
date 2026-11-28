import express from 'express';
import crypto from 'crypto';
import { protect } from '../middleware/auth.js';
import { Bookmark } from '../models/Bookmark.js';
import { BookmarkShare } from '../models/BookmarkShare.js';
import { User } from '../models/User.js';
import { recordLog } from '../services/auditLogService.js';
import { notifyDataChange } from '../services/firebaseService.js';

const router = express.Router();

function createStarterBookmarks() {
  const pageId = 'p_' + crypto.randomBytes(6).toString('hex');
  const widgetId = 'w_' + crypto.randomBytes(6).toString('hex');
  return {
    pages: [{
      id: pageId,
      name: 'Start page',
      ref: null,
      widgets: [{
        id: widgetId,
        title: 'Quick links',
        color: '',
        collapsed: false,
        links: []
      }]
    }],
    active: pageId
  };
}

// All bookmark routes require authentication
router.use(protect);

// GET /api/bookmarks - Get current user bookmarks and relevant shared bookmark pages
router.get('/', async (req, res) => {
  try {
    let bm = await Bookmark.findOne({ userId: req.user._id });
    if (!bm) {
      const starter = createStarterBookmarks();
      bm = await Bookmark.create({
        userId: req.user._id,
        pages: starter.pages,
        active: starter.active
      });
    }

    const userIdStr = req.user._id.toString();
    const username = req.user.username || '';
    const userKeys = [userIdStr, username, `u:${username}`].filter(Boolean);

    // Find any shared bookmark pages the user owns or is a member of
    const sharedDocs = await BookmarkShare.find({
      $or: [
        { ownerId: req.user._id },
        { access: { $in: userKeys } },
        { link: { $in: ['view', 'edit'] } }
      ]
    }).lean();

    const sharedMap = {};
    for (const sh of sharedDocs) {
      sharedMap[sh.sid] = {
        sid: sh.sid,
        ownerId: sh.ownerId?.toString(),
        ownerName: sh.ownerName || '',
        ownerUsername: sh.ownerUsername || '',
        name: sh.name || 'Shared page',
        widgets: sh.widgets || [],
        members: sh.members || {},
        access: sh.access || [],
        link: sh.link || 'off',
        updatedBy: sh.updatedBy || '',
        createdAt: sh.createdAt,
        updatedAt: sh.updatedAt
      };
    }

    res.json({
      success: true,
      data: {
        pages: bm.pages || [],
        active: bm.active || (bm.pages[0] ? bm.pages[0].id : ''),
        shared: sharedMap
      }
    });
  } catch (err) {
    console.error('Failed to get bookmarks:', err);
    res.status(500).json({ message: 'Failed to load bookmarks.' });
  }
});

// PUT /api/bookmarks - Save user bookmark pages & active page
router.put('/', async (req, res) => {
  try {
    const { pages, active } = req.body;
    if (!Array.isArray(pages)) {
      return res.status(400).json({ message: 'Pages must be an array.' });
    }

    const updated = await Bookmark.findOneAndUpdate(
      { userId: req.user._id },
      {
        pages: pages.slice(0, 100),
        active: String(active || '').trim()
      },
      { upsert: true, new: true }
    );

    recordLog({
      action: 'update_bookmarks',
      category: 'bookmarks',
      actor: req.user,
      details: `Saved bookmarks (${pages.length} pages)`,
      targetId: 'bookmarks',
      targetType: 'bookmark',
      canUndo: false
    }).catch(() => {});

    res.json({
      success: true,
      data: {
        pages: updated.pages,
        active: updated.active
      }
    });
  } catch (err) {
    console.error('Failed to save bookmarks:', err);
    res.status(500).json({ message: 'Failed to save bookmarks.' });
  }
});

// POST /api/bookmarks/share - Create a shared bookmark page
router.post('/share', async (req, res) => {
  try {
    const { pageId, name, widgets } = req.body;
    const sid = crypto.randomBytes(12).toString('hex');
    const userIdStr = req.user._id.toString();
    const userKey = `u:${req.user.username || userIdStr}`;

    const shareDoc = await BookmarkShare.create({
      sid,
      ownerId: req.user._id,
      ownerName: req.user.name || 'User',
      ownerUsername: req.user.username || '',
      name: String(name || 'Shared page').trim().slice(0, 80),
      widgets: Array.isArray(widgets) ? widgets.slice(0, 100) : [],
      members: {},
      access: [userIdStr, userKey],
      link: 'off',
      updatedBy: req.user.name || 'User'
    });

    // Update user's local page to have ref: sid
    if (pageId) {
      await Bookmark.updateOne(
        { userId: req.user._id, 'pages.id': pageId },
        { $set: { 'pages.$.ref': sid, 'pages.$.name': shareDoc.name } }
      );
    }

    recordLog({
      action: 'create_bookmark_share',
      category: 'bookmarks',
      actor: req.user,
      details: `Created shared bookmark page "${shareDoc.name}"`,
      targetId: sid,
      targetType: 'bookmark_share',
      canUndo: false
    }).catch(() => {});

    res.json({
      success: true,
      sid,
      share: shareDoc
    });
  } catch (err) {
    console.error('Failed to share bookmark page:', err);
    res.status(500).json({ message: 'Failed to share bookmark page.' });
  }
});

// GET /api/bookmarks/share/:sid - Get details of a shared bookmark page
router.get('/share/:sid', async (req, res) => {
  try {
    const share = await BookmarkShare.findOne({ sid: req.params.sid }).lean();
    if (!share) {
      return res.status(404).json({ message: 'Shared page not found.' });
    }

    const userIdStr = req.user._id.toString();
    const userKey = `u:${req.user.username || userIdStr}`;
    const isOwner = share.ownerId?.toString() === userIdStr;
    const isMember = share.access && (share.access.includes(userIdStr) || share.access.includes(userKey));
    const isPublic = share.link === 'view' || share.link === 'edit';

    if (!isOwner && !isMember && !isPublic) {
      return res.status(403).json({ message: 'You do not have permission to view this shared page.' });
    }

    // Auto-add to access list if opened via public link
    if (!isOwner && !isMember && isPublic) {
      await BookmarkShare.updateOne(
        { sid: req.params.sid },
        {
          $addToSet: { access: userKey },
          $set: { [`members.${userKey}`]: { role: share.link, name: req.user.name || '' } }
        }
      );

      // Notify owner that collaborator joined
      if (share.ownerId && share.ownerId.toString() !== userIdStr) {
        notifyDataChange(share.ownerId.toString(), {
          entity: 'bookmarks',
          action: 'joined',
          name: share.name,
          details: `${req.user.name || req.user.username} joined shared bookmark page: "${share.name}"`,
          metadata: { sid: share.sid, kind: 'bookmarks', actorId: req.user._id, actorName: req.user.name || req.user.username }
        }).catch(() => {});
      }
    }

    res.json({
      success: true,
      share
    });
  } catch (err) {
    console.error('Failed to load shared bookmark page:', err);
    res.status(500).json({ message: 'Failed to load shared page.' });
  }
});

// PUT /api/bookmarks/share/:sid - Update a shared bookmark page
router.put('/share/:sid', async (req, res) => {
  try {
    const share = await BookmarkShare.findOne({ sid: req.params.sid });
    if (!share) {
      return res.status(404).json({ message: 'Shared page not found.' });
    }

    const userIdStr = req.user._id.toString();
    const userKey = `u:${req.user.username || userIdStr}`;
    const isOwner = share.ownerId?.toString() === userIdStr;
    const memberRole = share.members?.[userKey]?.role || (share.access?.includes(userKey) ? share.link : 'none');
    const canEdit = isOwner || memberRole === 'edit' || share.link === 'edit';

    if (!canEdit) {
      return res.status(403).json({ message: 'You only have view access to this shared page.' });
    }

    const updates = {};
    if (req.body.name !== undefined) updates.name = String(req.body.name).trim().slice(0, 80);
    if (Array.isArray(req.body.widgets)) updates.widgets = req.body.widgets.slice(0, 100);
    if (isOwner) {
      if (req.body.members !== undefined) updates.members = req.body.members;
      if (Array.isArray(req.body.access)) updates.access = req.body.access;
      if (req.body.link && ['off', 'view', 'edit'].includes(req.body.link)) updates.link = req.body.link;
    }
    updates.updatedBy = req.user.name || 'User';

    const updated = await BookmarkShare.findOneAndUpdate(
      { sid: req.params.sid },
      { $set: updates },
      { new: true }
    );

    // Notify all collaborators and owner of updates
    try {
      const recipientIds = new Set();
      if (share.ownerId && share.ownerId.toString() !== userIdStr) {
        recipientIds.add(share.ownerId.toString());
      }
      if (Array.isArray(share.access)) {
        for (const acc of share.access) {
          if (acc && acc !== userIdStr && !acc.startsWith('u:')) {
            recipientIds.add(acc);
          }
        }
      }

      const usernamesToResolve = [];
      if (Array.isArray(share.access)) {
        for (const acc of share.access) {
          if (acc && acc.startsWith('u:') && acc.slice(2).toLowerCase() !== req.user.username?.toLowerCase()) {
            usernamesToResolve.push(acc.slice(2).toLowerCase());
          }
        }
      }
      if (share.members && typeof share.members === 'object') {
        for (const key of Object.keys(share.members)) {
          if (key.startsWith('u:') && key.slice(2).toLowerCase() !== req.user.username?.toLowerCase()) {
            usernamesToResolve.push(key.slice(2).toLowerCase());
          }
        }
      }

      if (usernamesToResolve.length > 0) {
        const resolvedUsers = await User.find({ username: { $in: usernamesToResolve } }).select('_id').lean();
        for (const u of resolvedUsers) {
          if (u._id.toString() !== userIdStr) {
            recipientIds.add(u._id.toString());
          }
        }
      }

      const actorName = req.user.name || req.user.username || 'A collaborator';
      const pageTitle = updated.name || 'Shared page';
      const details = `${actorName} updated shared bookmarks: "${pageTitle}"`;

      for (const recipientId of recipientIds) {
        notifyDataChange(recipientId, {
          entity: 'bookmarks',
          action: 'updated',
          name: pageTitle,
          details,
          metadata: {
            sid: share.sid,
            kind: 'bookmarks',
            actorId: req.user._id,
            actorName
          }
        }).catch(() => {});
      }
    } catch (notifErr) {
      console.warn('Failed to notify bookmark collaborators:', notifErr.message);
    }

    recordLog({
      action: 'update_bookmark_share',
      category: 'bookmarks',
      actor: req.user,
      details: `Updated shared bookmark page "${updated.name}"`,
      targetId: req.params.sid,
      targetType: 'bookmark_share',
      canUndo: false
    }).catch(() => {});

    res.json({
      success: true,
      share: updated
    });
  } catch (err) {
    console.error('Failed to update shared page:', err);
    res.status(500).json({ message: 'Failed to update shared page.' });
  }
});

// DELETE /api/bookmarks/share/:sid - Stop sharing bookmark page (owner only)
router.delete('/share/:sid', async (req, res) => {
  try {
    const share = await BookmarkShare.findOne({ sid: req.params.sid });
    if (!share) {
      return res.status(404).json({ message: 'Shared page not found.' });
    }

    if (share.ownerId?.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only the owner can delete or stop sharing this page.' });
    }

    await BookmarkShare.deleteOne({ sid: req.params.sid });

    // Remove ref from user's bookmark page
    await Bookmark.updateOne(
      { userId: req.user._id, 'pages.ref': req.params.sid },
      { $set: { 'pages.$.ref': null } }
    );

    recordLog({
      action: 'delete_bookmark_share',
      category: 'bookmarks',
      actor: req.user,
      details: `Stopped sharing bookmark page "${share.name}"`,
      targetId: req.params.sid,
      targetType: 'bookmark_share',
      canUndo: false
    }).catch(() => {});

    res.json({ success: true });
  } catch (err) {
    console.error('Failed to stop sharing:', err);
    res.status(500).json({ message: 'Failed to stop sharing.' });
  }
});

// GET /api/bookmarks/directory - Get team member directory for bookmark sharing
router.get('/directory', async (req, res) => {
  try {
    const users = await User.find({ status: { $ne: 'disabled' } })
      .select('_id username name email role')
      .lean();

    const currentUserId = req.user._id.toString();
    const directory = users
      .filter(u => u._id.toString() !== currentUserId)
      .map(u => ({
        key: `u:${u.username}`,
        id: u._id.toString(),
        user: u.username,
        name: u.name || u.username,
        email: u.email || ''
      }));

    res.json({ success: true, directory });
  } catch (err) {
    console.error('Failed to get bookmark directory:', err);
    res.status(500).json({ message: 'Failed to get team directory' });
  }
});

export default router;
