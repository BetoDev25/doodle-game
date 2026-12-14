// ===== Taskbar =====
window.currentUser = null;
let currentUserPromise = null;
let notificationsCache = [];
let taskbarSocket = null;
let taskbarReconnectTimer = null;
let unreadCount = 0;

let userCache = JSON.parse(localStorage.getItem('userCache')) || {};

function renderTaskbar() {
    const isGuest = window.currentUser?.isGuest ?? true;
    const username = window.currentUser?.username || '';
    const userId = window.currentUser?.id || '';

    document.getElementById('taskbar').innerHTML = `
        <div class="taskbar-left">
            <a href="/" class="taskbar-logo">Sketch Switch</a>
        </div>
        <div class="taskbar-right">
            <a href="/play/" class="taskbar-logo">Play</a>
            <a href="/drawing/" class="taskbar-logo">Sandbox</a>
            ${isGuest ? `
                <div style="display:flex; align-items:center; gap:10px;">
                    <a href="/login.html" class="taskbar-btn taskbar-btn-login">Login</a>
                    <a href="/signup/" class="taskbar-btn taskbar-btn-signup">Sign Up</a>
                </div>
            ` : `
                <div style="display:flex; align-items:center; gap:10px;">
                    <!-- Avatar -->
                    <div id="taskbar-avatar" style="width:32px; height:32px; overflow:hidden; border:2px solid #ddd; background:#4A90D9; display:flex; align-items:center; justify-content:center; color:white; font-weight:bold; font-size:14px;">
                        <img id="taskbar-avatar-img" width="32" height="32" alt="Avatar" style="object-fit:cover;">
                    </div>
                    <!-- Username link -->
                    <a href="/profile/${window.currentUser.username}/matches/1" id="taskbarUsername" style="color:white; text-decoration:none; font-size:14px;">
                        ${username ? `${username}` : ''}
                    </a>
                    <!-- Notification Bell-->
                    <div class="notif-wrapper">
                        <button id="notifBell" class="notif-bell" title="Notifications">
                            🔔<span id="notifCount" class="notif-count" style="display:none;">0</span>
                        </button>
                        <div id="notifDropdown" class="notif-dropdown" style="display:none;">
                            <div id="notifList" class="notif-list">
                                <p class="notif-empty">No notifications for now</p>
                            </div>
                        </div>
                    </div>

                    <button id="authBtn" class="taskbar-btn taskbar-btn-logout">
                        Logout
                    </button>
                </div>
            `}
        </div>
    `;

    // Render avatar for logged-in users
    if (!isGuest) {
        wireNotificationBell();
        const avatarImg = document.getElementById('taskbar-avatar-img');
        if (userCache.avatar_path) {
            avatarImg.src = userCache.avatar_path + '?t=' + Date.now();
        } else {
            avatarImg.style.display = 'none';
            const canvas = document.getElementById('taskbar-avatar-canvas');
            if (canvas) {
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#4A90D9';
                ctx.fillRect(0, 0, 32, 32);
                ctx.fillStyle = 'white';
                ctx.font = '14px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(username ? username[0].toUpperCase() : '?', 16, 16);
            }
        }

        document.getElementById('authBtn').addEventListener('click', () => {
            handleLogout();
        });
    }
}

async function handleLogout() {
    try {
        const response = await fetch('/api/logout', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            }
        });
        
        if (response.ok) {
            localStorage.removeItem('guestUsername');
            window.currentUser = null;
            window.location.reload();
        } else {
            alert('Logout failed');
        }
    } catch (error) {
        alert('Error connecting to server');
    }
}

let hasFetchedUser = false;

async function getCurrentUser() {
    // If we already revalidated with the server this page load, return cached user
    if (hasFetchedUser && window.currentUser) {
        return window.currentUser;
    }

    // If there's already a promise in progress, return it
    if (currentUserPromise) {
        return currentUserPromise;
    }

    currentUserPromise = (async () => {
        try {
            const response = await fetch('/api/me');

            if (response.ok) {
                const user = await response.json();
                const normalized = {
                    id: user.id,
                    username: user.username,
                    isGuest: user.is_guest,
                    created_at: user.created_at,
                    bio: user.bio,
                    avatar_path: user.avatar_path || '/avatars/default.png'
                };
                window.currentUser = normalized;
                Object.assign(userCache, normalized);
                // Store the actual username from the server
                localStorage.setItem('guestUsername', user.username);
                // Survives page refreshes
                localStorage.setItem('userCache', JSON.stringify(userCache));
                hasFetchedUser = true;
                return window.currentUser;
            }

            // Not logged in — clear any stale cache so guest state renders correctly
            localStorage.removeItem('userCache');
            userCache = {};

            let guestUsername = localStorage.getItem('guestUsername');

            // If we have a guest username stored, use it
            // But also check if this guest already exists by trying to get it
            if (!guestUsername) {
                guestUsername = `Guest${Math.floor(Math.random() * 10000)}`;
                localStorage.setItem('guestUsername', guestUsername);
            }

            // Create guest in database
            const guestRes = await fetch(`/api/guests`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ username: guestUsername })
            });

            if (guestRes.ok) {
                const guest = await guestRes.json();
                console.log('Guest response:', guest);
                // Store the exact username from the server
                localStorage.setItem('guestUsername', guest.username);
                window.currentUser = {
                    id: guest.ID,
                    username: guest.username,
                    isGuest: true,
                    avatar_path: guest.avatar_path || '/avatars/default.png',
                };
                hasFetchedUser = true;
                return window.currentUser;
            }

            window.currentUser = {
                username: guestUsername,
                isGuest: true,
                id: null,
            };
            hasFetchedUser = true;
            return window.currentUser;
        } finally {
            currentUserPromise = null;
        }
    })();

    return currentUserPromise;
}

function wireNotificationBell() {
    const bell = document.getElementById('notifBell');
    const dropdown = document.getElementById('notifDropdown');
    if (!bell || !dropdown) return;

    bell.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = dropdown.style.display === 'block';
        dropdown.style.display = isOpen ? 'none' : 'block';
        if (!isOpen) {
            renderNotifications();
            markNotificationsRead();
        }
    });

    document.addEventListener('click', (e) => {
        if (!dropdown.contains(e.target) && !bell.contains(e.target)) {
            dropdown.style.display = 'none';
        }
    });
}

function renderNotifications() {
    const list = document.getElementById('notifList');
    if (!list) return;

    if (notificationsCache.length === 0) {
        list.innerHTML = `<p class="notif-empty">No notifications for now</p>`;
        return;
    }

    list.innerHTML = notificationsCache.map(n => `
        <a class="notif-item ${n.is_read ? 'read' : 'unread'}"
        href="${n.drawing_id ? '/sketch/' + n.drawing_id : '#'}"
        ${n.drawing_id ? 'target="_blank" rel="noopener noreferrer"' : ''}>
            <div class="notif-body">${n.body}</div>
            <div class="notif-time">${formatNotifTime(n.created_at)}</div>
        </a>
    `).join('');
}

function formatNotifTime(ts) {
    const d = new Date(ts);
    const diffMs = Date.now() - d.getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
}

async function fetchNotifications() {
    try {
        const res = await fetch('/api/notifications', { credentials: 'same-origin' });
        if (!res.ok) return;                      // 401 for guests — just skip
        const data = await res.json();
        notificationsCache = data.notifications || [];
        unreadCount = data.unread_count || 0;
        updateNotifCount();
        if (document.getElementById('notifDropdown')?.style.display === 'block') {
            renderNotifications();
        }
    } catch (_) { /* network failure — leave cache as-is */ }
}

function updateNotifCount() {
    const el = document.getElementById('notifCount');
    if (!el) return;
    el.textContent = unreadCount;
    el.style.display = unreadCount > 0 ? '' : 'none';
}

async function markNotificationsRead() {
    if (unreadCount === 0) return;   // nothing to persist — skip the DB call

    notificationsCache = notificationsCache.map(n => ({ ...n, is_read: true }));
    unreadCount = 0;
    updateNotifCount();
    if (document.getElementById('notifDropdown')?.style.display === 'block') {
        renderNotifications();
    }

    try {
        await fetch('/api/notifications', {
            method: 'PATCH',
            credentials: 'same-origin',
        });
    } catch (_) { }
}

function connectTaskbarSocket() {
    if (!window.currentUser || window.currentUser.isGuest) return;
    if (taskbarSocket && taskbarSocket.readyState === WebSocket.OPEN) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    taskbarSocket = new WebSocket(`${protocol}//${window.location.host}/ws`);

    taskbarSocket.onopen = () => {
        // Reconcile on every (re)connect — catches pushes missed while disconnected
        fetchNotifications();
    };

    taskbarSocket.onmessage = (event) => {
        let msg;
        try { msg = JSON.parse(event.data); } catch { return; }
        if (msg.type === 'notification') handleIncomingNotification(msg.data);
    };

    taskbarSocket.onclose = () => {
        taskbarSocket = null;
        // Reconnect with a small backoff (only if still logged in)
        if (window.currentUser && !window.currentUser.isGuest) {
            clearTimeout(taskbarReconnectTimer);
            taskbarReconnectTimer = setTimeout(connectTaskbarSocket, 3000);
        }
    };

    taskbarSocket.onerror = () => {
        // onclose will fire too; nothing extra needed
    };
}

function handleIncomingNotification(n) {
    if (!n || !n.id) return;
    if (notificationsCache.some(x => x.id === n.id)) return;   // dedupe (fetch+push race)

    notificationsCache.unshift(n);
    if (!n.is_read) unreadCount++;
    updateNotifCount();
    if (document.getElementById('notifDropdown')?.style.display === 'block') {
        renderNotifications();
    }
}

// Call on page load
document.addEventListener('DOMContentLoaded', async () => {
    // Instant paint from cache if we have it
    if (Object.keys(userCache).length > 0) {
        window.currentUser = { ...userCache };
        renderTaskbar();
    }

    // Always reconcile with the server to confirm the session is valid
    await getCurrentUser();
    renderTaskbar();

    if (window.currentUser && !window.currentUser.isGuest) {
        await fetchNotifications();
        connectTaskbarSocket();
    }
});