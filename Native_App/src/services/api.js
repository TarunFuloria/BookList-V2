import AsyncStorage from '@react-native-async-storage/async-storage';

export const API_BASE = 'https://mydeepwork.in/api';

const TOKEN_KEY = 'listbook:token';
const SESSION_KEY = 'listbook:session';

let cachedClientIp = null;
let ipFetchPromise = null;

export const getClientPublicIp = async () => {
  if (cachedClientIp) return cachedClientIp;
  if (ipFetchPromise) return ipFetchPromise;

  ipFetchPromise = (async () => {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const res = await fetch('https://api64.ipify.org?format=json', { signal: controller.signal });
      clearTimeout(timeout);
      if (res.ok) {
        const data = await res.json();
        if (data?.ip) {
          cachedClientIp = String(data.ip).trim();
          return cachedClientIp;
        }
      }
    } catch {}
    return null;
  })();

  return ipFetchPromise;
};

// Start background detection
getClientPublicIp().catch(() => {});

export const getToken = async () => {
  try {
    return await AsyncStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export const setToken = async (token) => {
  try {
    if (token) {
      await AsyncStorage.setItem(TOKEN_KEY, token);
    } else {
      await AsyncStorage.removeItem(TOKEN_KEY);
    }
  } catch {}
};

export const getStoredSession = async () => {
  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const setStoredSession = async (session) => {
  try {
    if (session) {
      await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } else {
      await AsyncStorage.removeItem(SESSION_KEY);
    }
  } catch {}
};

let unauthorizedListener = null;
export const setUnauthorizedListener = (fn) => {
  unauthorizedListener = fn;
};

async function request(endpoint, options = {}) {
  const token = await getToken();
  const ip = await getClientPublicIp().catch(() => null);

  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(ip ? { 'x-client-public-ip': ip } : {}),
    ...(options.headers || {})
  };

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    if (response.status === 401 && !endpoint.includes('/auth/pin-login') && !endpoint.includes('/auth/team-login')) {
      if (unauthorizedListener) {
        unauthorizedListener(data?.message || 'Unauthorized session');
      }
    }
    const errorMsg = (data && data.message) || `Request failed with status ${response.status}`;
    const err = new Error(errorMsg);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const authAPI = {
  pinLogin: async (name, pin) => {
    const ip = await getClientPublicIp().catch(() => null);
    return request('/auth/pin-login', {
      method: 'POST',
      headers: ip ? { 'x-client-public-ip': ip } : {},
      body: JSON.stringify({ name, pin, clientPublicIp: ip })
    });
  },
  teamLogin: async (username, password) => {
    const ip = await getClientPublicIp().catch(() => null);
    return request('/auth/team-login', {
      method: 'POST',
      headers: ip ? { 'x-client-public-ip': ip } : {},
      body: JSON.stringify({ username, password, clientPublicIp: ip })
    });
  },
  getMe: () => request('/auth/me'),
  updateProfile: (profileData) => request('/auth/profile', {
    method: 'PUT',
    body: JSON.stringify(profileData)
  }),
  acceptPrivacyPolicy: (version = '2023-dpdp-v1') => request('/auth/accept-privacy', {
    method: 'POST',
    body: JSON.stringify({ version })
  }),
  requestPasswordResetOtp: (identifier) => request('/auth/forgot-password/request-otp', {
    method: 'POST',
    body: JSON.stringify({ identifier })
  }),
  verifyPasswordResetOtp: (username, otp, newPassword, newPin) => request('/auth/forgot-password/verify-otp', {
    method: 'POST',
    body: JSON.stringify({ username, otp, newPassword, newPin })
  }),
  changePassword: (data) => request('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  requestEmailOtp: (newEmail) => request('/auth/email/request-otp', {
    method: 'POST',
    body: JSON.stringify({ newEmail })
  }),
  verifyEmailOtp: (newEmail, otp) => request('/auth/email/verify-otp', {
    method: 'POST',
    body: JSON.stringify({ newEmail, otp })
  }),
  getSessions: async () => {
    const ip = await getClientPublicIp().catch(() => null);
    return request('/auth/sessions', {
      headers: ip ? { 'x-client-public-ip': ip } : {}
    });
  },
  getPresence: () => request('/auth/presence'),
  terminateSession: (sessionId) => request(`/auth/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE'
  }),
  terminateOtherSessions: () => request('/auth/sessions/terminate-others', {
    method: 'POST'
  })
};

export const boardAPI = {
  getBoard: () => request('/board'),
  syncBoard: (boardData) => request('/board', {
    method: 'PUT',
    body: JSON.stringify(boardData)
  }),
  createList: (listData) => request('/board/lists', {
    method: 'POST',
    body: JSON.stringify(listData)
  }),
  updateList: (id, listData) => request('/board/lists/' + id, {
    method: 'PUT',
    body: JSON.stringify(listData)
  }),
  deleteList: (id) => request('/board/lists/' + id, {
    method: 'DELETE'
  })
};

export const notesAPI = {
  getNote: (id) => request('/notes/' + id),
  createNote: (noteData) => request('/notes', {
    method: 'POST',
    body: JSON.stringify(noteData)
  }),
  updateNote: (id, noteData) => request('/notes/' + id, {
    method: 'PUT',
    body: JSON.stringify(noteData)
  }),
  deleteNote: (id) => request('/notes/' + id, {
    method: 'DELETE'
  })
};

export const journalAPI = {
  getYears: (years = []) => {
    const q = years.length ? `?years=${years.join(',')}` : '';
    return request(`/journal/years${q}`);
  },
  getYear: (year) => request(`/journal/${year}`),
  patchEntry: (year, dateKey, entryData) => request(`/journal/${year}/${dateKey}`, {
    method: 'PUT',
    body: JSON.stringify(entryData)
  }),
  uploadPhoto: (dataUrlOrBase64, name = 'photo.jpg') => request('/journal/photo', {
    method: 'POST',
    body: JSON.stringify({ data: dataUrlOrBase64, name, type: 'image/jpeg' })
  }),
  deletePhoto: (id) => request(`/journal/photo/${id}`, {
    method: 'DELETE'
  })
};

export const crmAPI = {
  getMembers: () => request('/crm/members'),
  getMember: (id) => request('/crm/members/' + encodeURIComponent(id)),
  createMember: (memberData) => request('/crm/members', {
    method: 'POST',
    body: JSON.stringify(memberData)
  }),
  updateMember: (id, memberData) => request('/crm/members/' + encodeURIComponent(id), {
    method: 'PUT',
    body: JSON.stringify(memberData)
  }),
  deleteMember: (id) => request('/crm/members/' + encodeURIComponent(id), {
    method: 'DELETE'
  }),
  getSessions: (memberId) => request('/crm/members/' + encodeURIComponent(memberId) + '/sessions'),
  addSession: (memberId, sessionData) => request('/crm/members/' + encodeURIComponent(memberId) + '/sessions', {
    method: 'POST',
    body: JSON.stringify(sessionData)
  }),
  updateSession: (memberId, sessionId, sessionData) => request('/crm/members/' + encodeURIComponent(memberId) + '/sessions/' + encodeURIComponent(sessionId), {
    method: 'PUT',
    body: JSON.stringify(sessionData)
  }),
  deleteSession: (memberId, sessionId) => request('/crm/members/' + encodeURIComponent(memberId) + '/sessions/' + encodeURIComponent(sessionId), {
    method: 'DELETE'
  })
};

export const sharesAPI = {
  createShare: (shareData) => request('/shares', {
    method: 'POST',
    body: JSON.stringify(shareData)
  }),
  getShare: (sid) => request('/shares/' + sid),
  joinShare: (sid) => request('/shares/' + sid + '/join', {
    method: 'POST'
  }),
  getShareMembers: (sid) => request('/shares/' + sid + '/members'),
  updateShare: (sid, shareData) => request('/shares/' + sid, {
    method: 'PUT',
    body: JSON.stringify(shareData)
  }),
  deleteShare: (sid) => request('/shares/' + sid, {
    method: 'DELETE'
  })
};

export const bookmarksAPI = {
  getBookmarks: () => request('/bookmarks'),
  saveBookmarks: (data) => request('/bookmarks', {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  sharePage: (pageData) => request('/bookmarks/share', {
    method: 'POST',
    body: JSON.stringify(pageData)
  }),
  getSharedPage: (sid) => request(`/bookmarks/share/${encodeURIComponent(sid)}`),
  updateSharedPage: (sid, data) => request(`/bookmarks/share/${encodeURIComponent(sid)}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  deleteSharedPage: (sid) => request(`/bookmarks/share/${encodeURIComponent(sid)}`, {
    method: 'DELETE'
  }),
  getDirectory: () => request('/bookmarks/directory')
};

export const audioAPI = {
  uploadAudio: (audioData) => request('/audio/upload', {
    method: 'POST',
    body: JSON.stringify(audioData)
  }),
  getAudioUrl: (id) => `${API_BASE}/audio/${encodeURIComponent(id)}`
};

export const notificationAPI = {
  getNotifications: (limit = 50) => request(`/notifications?limit=${limit}`),
  markAsRead: (id) => request(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllAsRead: () => request('/notifications/read-all', { method: 'POST' }),
  deleteNotification: (id) => request(`/notifications/${id}`, { method: 'DELETE' }),
  clearAll: () => request('/notifications', { method: 'DELETE' }),
  saveFcmToken: (data) => request('/notifications/fcm-token', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  removeFcmToken: (token) => request('/notifications/fcm-token', {
    method: 'DELETE',
    body: JSON.stringify({ token })
  })
};

export const adminAPI = {
  getConfig: () => request('/admin/config'),
  updateConfig: (configData) => request('/admin/config', {
    method: 'PUT',
    body: JSON.stringify(configData)
  }),
  getUsers: () => request('/admin/users'),
  createUser: (userData) => request('/admin/users', {
    method: 'POST',
    body: JSON.stringify(userData)
  }),
  renameUser: (username, data) => request('/admin/users/' + encodeURIComponent(username) + '/rename', {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  toggleUserStatus: (username) => request('/admin/users/' + encodeURIComponent(username) + '/status', {
    method: 'PUT'
  }),
  resetPassword: (username, password) => request('/admin/users/' + encodeURIComponent(username) + '/reset-password', {
    method: 'PUT',
    body: JSON.stringify({ password })
  }),
  deleteUser: (username) => request('/admin/users/' + encodeURIComponent(username), {
    method: 'DELETE'
  }),
  toggleUserCrm: (username) => request('/admin/users/' + encodeURIComponent(username) + '/crm', {
    method: 'PUT'
  }),
  getBackups: () => request('/admin/backups'),
  createBackup: (label) => request('/admin/backups', {
    method: 'POST',
    body: JSON.stringify({ label })
  }),
  restoreBackup: (id) => request('/admin/backups/' + encodeURIComponent(id) + '/restore', {
    method: 'POST'
  }),
  deleteBackup: (id) => request('/admin/backups/' + encodeURIComponent(id), {
    method: 'DELETE'
  }),
  downloadBackupUrl: (id) => `${API_BASE}/admin/backups/${encodeURIComponent(id)}/download`,
  getBackupConfig: () => request('/admin/backup-config'),
  updateBackupConfig: (configData) => request('/admin/backup-config', {
    method: 'PUT',
    body: JSON.stringify(configData)
  }),
  getLogs: (params) => {
    const q = params ? '?' + new URLSearchParams(params).toString() : '';
    return request('/admin/logs' + q);
  },
  undoLog: (logId) => request('/admin/logs/' + encodeURIComponent(logId) + '/undo', {
    method: 'POST'
  }),
  clearLogs: () => request('/admin/logs', {
    method: 'DELETE'
  }),
  getResetRequests: () => request('/admin/reset-requests'),
  acceptResetRequest: (id, creds, adminNote) => request('/admin/reset-requests/' + encodeURIComponent(id) + '/accept', {
    method: 'POST',
    body: JSON.stringify({ creds, adminNote })
  }),
  declineResetRequest: (id, adminNote) => request('/admin/reset-requests/' + encodeURIComponent(id) + '/decline', {
    method: 'POST',
    body: JSON.stringify({ adminNote })
  }),
  deleteResetRequest: (id) => request('/admin/reset-requests/' + encodeURIComponent(id), {
    method: 'DELETE'
  })
};

export const commentsAPI = {
  getListComments: (listId) => request('/lists/' + encodeURIComponent(listId) + '/comments'),
  addListComment: (listId, text) => request('/lists/' + encodeURIComponent(listId) + '/comments', {
    method: 'POST',
    body: JSON.stringify({ text })
  }),
  deleteListComment: (listId, commentId) => request('/lists/' + encodeURIComponent(listId) + '/comments/' + encodeURIComponent(commentId), {
    method: 'DELETE'
  }),
  markCommentsAsRead: (listId) => request('/lists/' + encodeURIComponent(listId) + '/comments/read', {
    method: 'POST'
  }),
  getCommentCounts: () => request('/lists/comments/counts')
};

export const chatAPI = {
  getSuggestions: () => request('/chat/suggestions'),
  sendMessage: (message, history = []) => request('/chat/message', {
    method: 'POST',
    body: JSON.stringify({ message, history })
  }),
  getStatus: () => request('/chat/status')
};

