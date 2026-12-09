const API_BASE = '/api';
// const API_BASE = 'http://localhost:5000/api';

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

// Start background detection on load
if (typeof window !== 'undefined') {
  getClientPublicIp().catch(() => {});
}

export const getToken = () => {
  try {
    return localStorage.getItem('listbook:token') || null;
  } catch {
    return null;
  }
};

export const setToken = (token) => {
  try {
    if (token) localStorage.setItem('listbook:token', token);
    else localStorage.removeItem('listbook:token');
  } catch {}
};

async function request(endpoint, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(cachedClientIp ? { 'x-client-public-ip': cachedClientIp } : {}),
    ...(options.headers || {})
  };

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers
  });

  let data;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    if (response.status === 401 && !endpoint.includes('/auth/pin-login') && !endpoint.includes('/auth/team-login')) {
      window.dispatchEvent(new CustomEvent('auth:unauthorized', { detail: data?.message }));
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
  submitResetRequest: (data) => request('/auth/reset-request', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  getPresence: () => request('/auth/presence'),
  requestEmailOtp: (newEmail) => request('/auth/email/request-otp', {
    method: 'POST',
    body: JSON.stringify({ newEmail })
  }),
  verifyEmailOtp: (newEmail, otp) => request('/auth/email/verify-otp', {
    method: 'POST',
    body: JSON.stringify({ newEmail, otp })
  }),
  changePassword: (data) => request('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  getSessions: async () => {
    const ip = await getClientPublicIp().catch(() => null);
    return request('/auth/sessions', {
      headers: ip ? { 'x-client-public-ip': ip } : {}
    });
  },
  terminateSession: (sessionId) => request(`/auth/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE'
  }),
  terminateOtherSessions: () => request('/auth/sessions/terminate-others', {
    method: 'POST'
  })
};

export const boardAPI = {
  getBoard: () => request('/board'),
  getList: (id) => request('/board/lists/' + encodeURIComponent(id)),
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
  toggleUserStatus: (username) => request('/admin/users/' + username + '/status', {
    method: 'PUT'
  }),
  resetPassword: (username, password) => request('/admin/users/' + username + '/reset-password', {
    method: 'PUT',
    body: JSON.stringify({ password })
  }),
  deleteUser: (username) => request('/admin/users/' + username, {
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
    const qs = params ? new URLSearchParams(Object.entries(params).filter(([_, v]) => v !== undefined && v !== null && v !== '')).toString() : '';
    return request('/admin/logs' + (qs ? `?${qs}` : ''));
  },
  undoLog: (id) => request('/admin/logs/' + encodeURIComponent(id) + '/undo', {
    method: 'POST'
  }),
  clearLogs: () => request('/admin/logs', {
    method: 'DELETE'
  }),
  getResetRequests: () => request('/admin/reset-requests'),
  acceptResetRequest: (id, newCred, adminNote) => request('/admin/reset-requests/' + encodeURIComponent(id) + '/accept', {
    method: 'PUT',
    body: JSON.stringify({ newCred, adminNote })
  }),
  declineResetRequest: (id, adminNote) => request('/admin/reset-requests/' + encodeURIComponent(id) + '/decline', {
    method: 'PUT',
    body: JSON.stringify({ adminNote })
  }),
  deleteResetRequest: (id) => request('/admin/reset-requests/' + encodeURIComponent(id), {
    method: 'DELETE'
  }),
  getSmtpConfig: () => request('/admin/smtp'),
  updateSmtpConfig: (smtpData) => request('/admin/smtp', {
    method: 'PUT',
    body: JSON.stringify(smtpData)
  }),
  testSmtp: (data) => request('/admin/smtp/test', {
    method: 'POST',
    body: JSON.stringify(data)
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

export const chatAPI = {
  sendMessage: (message, history = []) => request('/chat/message', {
    method: 'POST',
    body: JSON.stringify({ message, history })
  }),
  streamMessage: async (message, history = [], { onStart, onStatus, onDelta, onDone, onError, signal } = {}) => {
    const token = getToken();
    const response = await fetch(`${API_BASE}/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(cachedClientIp ? { 'x-client-public-ip': cachedClientIp } : {})
      },
      body: JSON.stringify({ message, history }),
      signal
    });

    if (!response.ok) {
      let errMsg = 'Failed to connect to chat stream';
      try {
        const errJson = await response.json();
        errMsg = errJson.message || errMsg;
      } catch {}
      throw new Error(errMsg);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split('\n\n');
      buffer = parts.pop() || '';

      for (const part of parts) {
        const lines = part.split('\n');
        let event = 'message';
        let data = '';

        for (const line of lines) {
          if (line.startsWith('event:')) {
            event = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            data = line.slice(5).trim();
          }
        }

        if (data) {
          try {
            const parsed = JSON.parse(data);
            if (event === 'start') onStart?.(parsed);
            else if (event === 'status') onStatus?.(parsed.status);
            else if (event === 'delta') onDelta?.(parsed.text);
            else if (event === 'done') onDone?.(parsed);
            else if (event === 'error') onError?.(parsed.error);
          } catch {
            if (event === 'delta') onDelta?.(data);
          }
        }
      }
    }
  },
  getStatus: () => request('/chat/status'),
  getFaqs: () => request('/chat/faqs'),
  getSuggestions: () => request('/chat/suggestions')
};

export const notificationAPI = {
  getNotifications: (limit = 50) => request(`/notifications?limit=${limit}`),
  markAsRead: (id) => request(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllAsRead: () => request('/notifications/read-all', { method: 'POST' }),
  deleteNotification: (id) => request(`/notifications/${id}`, { method: 'DELETE' }),
  clearAll: () => request('/notifications', { method: 'DELETE' }),
  saveFcmToken: (token, platform = 'web') => request('/notifications/fcm-token', {
    method: 'POST',
    body: JSON.stringify({ token, platform })
  }),
  removeFcmToken: (token) => request('/notifications/fcm-token', {
    method: 'DELETE',
    body: JSON.stringify({ token })
  }),
  getConfig: () => request('/notifications/config'),
  getPreferences: () => request('/notifications/preferences'),
  updatePreferences: (data) => request('/notifications/preferences', {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  sendTestNotification: () => request('/notifications/test', { method: 'POST' }),
  updateFirebaseConfig: (config) => request('/notifications/admin/config', {
    method: 'POST',
    body: JSON.stringify(config)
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

export const commentsAPI = {
  getListComments: (listId) => request(`/lists/${encodeURIComponent(listId)}/comments`),
  addListComment: (listId, text) => request(`/lists/${encodeURIComponent(listId)}/comments`, {
    method: 'POST',
    body: JSON.stringify({ text })
  }),
  deleteListComment: (listId, commentId) => request(`/lists/${encodeURIComponent(listId)}/comments/${encodeURIComponent(commentId)}`, {
    method: 'DELETE'
  }),
  markCommentsAsRead: (listId) => request(`/lists/${encodeURIComponent(listId)}/comments/read`, {
    method: 'POST'
  }),
  getCommentCounts: () => request('/lists/comments/counts')
};

export const habitsAPI = {
  getHabits: () => request('/habits'),
  saveHabits: (data) => request('/habits', {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  toggleHabit: (habitId, day) => request('/habits/toggle', {
    method: 'POST',
    body: JSON.stringify({ habitId, day })
  })
};


