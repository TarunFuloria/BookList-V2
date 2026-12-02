export class McpAuthManager {
  constructor() {
    this.currentUser = null;
  }

  logout() {
    const prev = this.currentUser?.username;
    this.currentUser = null;
    return { success: true, message: prev ? `Logged out user ${prev}.` : 'No active session.' };
  }

  getUser() {
    return this.currentUser;
  }

  isAuthenticated() {
    return !!this.currentUser;
  }

  isAdmin() {
    return this.currentUser?.role === 'admin';
  }

  requireAuth() {
    if (!this.currentUser) {
      throw new Error(
        'Not signed in. Reconnect the Listbook MCP URL in your AI app to sign in again.'
      );
    }
    return this.currentUser;
  }

  requireAdmin() {
    const user = this.requireAuth();
    if (user.role !== 'admin') {
      throw new Error(`Admin privileges required. User "${user.username}" is not an admin.`);
    }
    return user;
  }
}

