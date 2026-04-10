/* ==========================================
   CHALKBOARD — Lecture Feedback System
   Application Logic (Firebase Auth Edition)
   ========================================== */

// ===== UTILITY =====
function generateId() {
    return 'LEC-' + Math.random().toString(36).substring(2, 6).toUpperCase();
}

function formatDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatTime(timeStr) {
    if (!timeStr) return '';
    const [h, m] = timeStr.split(':');
    const hour = parseInt(h);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const h12 = hour % 12 || 12;
    return `${h12}:${m} ${ampm}`;
}

function timeAgo(timestamp) {
    const now = Date.now();
    const diff = now - timestamp;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
}

function escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

// ===== TOAST NOTIFICATION =====
function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const icons = {
        success: 'fa-check-circle',
        error: 'fa-times-circle',
        warning: 'fa-exclamation-circle',
        info: 'fa-info-circle'
    };
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
        <span class="toast-icon"><i class="fas ${icons[type]}"></i></span>
        <span>${escapeHtml(message)}</span>
    `;
    container.appendChild(toast);
    setTimeout(() => {
        toast.classList.add('toast-exit');
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

// ===== SUCCESS OVERLAY =====
function showSuccess(title, message) {
    const overlay = document.getElementById('success-overlay');
    document.getElementById('success-title').textContent = title;
    document.getElementById('success-message').textContent = message;
    overlay.classList.remove('hidden');
    setTimeout(() => overlay.classList.add('hidden'), 2200);
}

// ===== MODAL =====
function showModal(html) {
    document.getElementById('modal-body').innerHTML = html;
    document.getElementById('modal-overlay').classList.remove('hidden');
}

function closeModal() {
    document.getElementById('modal-overlay').classList.add('hidden');
}

// ===== LOADING INDICATOR =====
function showLoading(container) {
    if (typeof container === 'string') container = document.getElementById(container);
    if (container) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-spinner fa-spin"></i> Loading...</div>`;
    }
}

// ===== SCREEN / TAB MANAGEMENT =====
let currentUser = null; // Firebase user profile from RTDB

function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(screenId).classList.add('active');
}

function switchTab(tabBtn) {
    const screen = tabBtn.closest('.screen');
    screen.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
    screen.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    tabBtn.classList.add('active');
    const tabName = tabBtn.dataset.tab;
    const content = screen.querySelector(`#content-${tabName}`);
    if (content) content.classList.add('active');
}

// ================================================
//  FIREBASE AUTH — LOGIN / LOGOUT (Separate Page)
// ================================================

let selectedRole = null;

// Enter Dashboard based on role
function enterDashboard() {
    if (!currentUser) return;

    if (currentUser.role === 'teacher') {
        showScreen('teacher-screen');
        document.getElementById('teacher-name-badge').innerHTML = `<i class="fas fa-user"></i> ${escapeHtml(currentUser.name)}`;
        setTodayDate();
        renderMyLectures();
    } else if (currentUser.role === 'student') {
        showScreen('student-screen');
        document.getElementById('student-name-badge').innerHTML = `<i class="fas fa-user-graduate"></i> ${escapeHtml(currentUser.name)}`;
        renderFeedbackHistory();
    } else if (currentUser.role === 'admin') {
        showScreen('admin-screen');
        document.getElementById('admin-name-badge').innerHTML = `<i class="fas fa-user-tie"></i> ${escapeHtml(currentUser.name)}`;
        renderAdminDashboard();
    }
}

// Firebase Auth State Listener — redirect to login.html if not authenticated
Auth.onAuthStateChanged(async (firebaseUser) => {
    if (firebaseUser) {
        // User is signed in — fetch profile
        const profile = await Auth.getCurrentUserProfile();
        if (profile) {
            currentUser = profile;
            enterDashboard();
            // Check for pending QR code
            checkPendingCodeAfterLogin();
        } else {
            // Profile missing — sign out and redirect
            await Auth.logout();
            window.location.href = 'login.html';
        }
    } else {
        // Not signed in — redirect to login page
        currentUser = null;
        // Check if there's a QR code in the URL before redirecting
        const urlParams = new URLSearchParams(window.location.search);
        const codeFromUrl = urlParams.get('code');
        if (codeFromUrl) {
            // Save the code so login page can pass it back
            sessionStorage.setItem('pendingFeedbackCode', codeFromUrl);
        }
        window.location.href = 'login.html';
    }
});

// Logout — redirect to login.html after signing out
document.getElementById('btn-logout-teacher').addEventListener('click', doLogout);
document.getElementById('btn-logout-student').addEventListener('click', doLogout);
document.getElementById('btn-logout-admin').addEventListener('click', doLogout);

async function doLogout() {
    await Auth.logout();
    currentUser = null;
    selectedRole = null;
    window.location.href = 'login.html';
}

// ===== TAB CLICKS =====
document.querySelectorAll('.nav-tab').forEach(tab => {
    tab.addEventListener('click', () => {
        switchTab(tab);
        const tabName = tab.dataset.tab;
        if (tabName === 'my-lectures') renderMyLectures();
        if (tabName === 'my-feedback') renderFeedbackHistory();
        if (tabName === 'overview') renderAdminDashboard();
        if (tabName === 'complaints') renderComplaints();
        if (tabName === 'all-feedback') renderAllFeedback();
        if (tabName === 'teachers-report') renderTeachersReport();
        if (tabName === 'register-users') { /* form is static */ }
        if (tabName === 'manage-users') renderUsersList();
    });
});

// ===== MODAL CLOSE =====
document.getElementById('modal-close').addEventListener('click', closeModal);
document.getElementById('modal-overlay').addEventListener('click', (e) => {
    if (e.target === document.getElementById('modal-overlay')) closeModal();
});

// ================================================
//  ADMIN — USER REGISTRATION
// ================================================

let registerRole = 'teacher';

document.querySelectorAll('.register-role-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.register-role-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        registerRole = btn.dataset.registerRole;

        const idLabel = document.getElementById('reg-id-label');
        const idInput = document.getElementById('reg-id');
        const deptGroup = document.getElementById('reg-department-group');
        const classGroup = document.getElementById('reg-class-group');

        if (registerRole === 'teacher') {
            idLabel.textContent = 'Employee ID';
            idInput.placeholder = 'e.g. T-1001';
            deptGroup.classList.remove('hidden');
            classGroup.classList.add('hidden');
        } else {
            idLabel.textContent = 'Roll Number';
            idInput.placeholder = 'e.g. 2023CS001';
            deptGroup.classList.add('hidden');
            classGroup.classList.remove('hidden');
        }
    });
});

document.getElementById('btn-register-user').addEventListener('click', async () => {
    const name = document.getElementById('reg-name').value.trim();
    const id = document.getElementById('reg-id').value.trim();
    const password = document.getElementById('reg-password').value;
    const confirmPassword = document.getElementById('reg-confirm-password').value;
    const department = document.getElementById('reg-department').value.trim();
    const classSection = document.getElementById('reg-class').value.trim();
    const statusEl = document.getElementById('register-status');

    // Validation
    if (!name) return showToast('Please enter the full name', 'error');
    if (!id) return showToast('Please enter the ID', 'error');
    if (!password || password.length < 6) return showToast('Password must be at least 6 characters', 'error');
    if (password !== confirmPassword) return showToast('Passwords do not match', 'error');

    const btn = document.getElementById('btn-register-user');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating Account...';
    statusEl.classList.add('hidden');

    const profile = {
        name,
        role: registerRole,
        department: registerRole === 'teacher' ? department : '',
        classSection: registerRole === 'student' ? classSection : ''
    };

    const result = await Auth.registerUser(id, password, profile);

    if (result.success) {
        showSuccess('Account Created!', `${name} (${id}) has been registered as ${registerRole}`);
        showToast(`${registerRole === 'teacher' ? 'Teacher' : 'Student'} "${name}" registered successfully!`, 'success');

        // Clear form
        document.getElementById('reg-name').value = '';
        document.getElementById('reg-id').value = '';
        document.getElementById('reg-password').value = '';
        document.getElementById('reg-confirm-password').value = '';
        document.getElementById('reg-department').value = '';
        document.getElementById('reg-class').value = '';

        statusEl.innerHTML = `<i class="fas fa-check-circle"></i> Account created for <strong>${escapeHtml(name)}</strong> (${escapeHtml(id)})`;
        statusEl.className = 'form-status form-status-success';
        statusEl.classList.remove('hidden');
    } else {
        let errorMsg = result.error;
        if (result.code === 'auth/email-already-in-use') {
            errorMsg = `An account with ID "${id}" already exists.`;
        }
        statusEl.innerHTML = `<i class="fas fa-times-circle"></i> ${escapeHtml(errorMsg)}`;
        statusEl.className = 'form-status form-status-error';
        statusEl.classList.remove('hidden');
        showToast(errorMsg, 'error');
    }

    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-user-plus"></i> Create Account';
});

// ================================================
//  ADMIN — USER MANAGEMENT (FULL CRUD)
// ================================================

async function renderUsersList() {
    const container = document.getElementById('users-list');
    showLoading(container);

    const users = await Auth.getAllUsers();

    // Apply filters
    const roleFilter = document.getElementById('user-filter-role').value;
    const searchQuery = document.getElementById('user-search').value.toLowerCase();

    let filteredUsers = users;
    if (roleFilter !== 'all') filteredUsers = filteredUsers.filter(u => u.role === roleFilter);
    if (searchQuery) filteredUsers = filteredUsers.filter(u =>
        (u.name && u.name.toLowerCase().includes(searchQuery)) ||
        (u.userId && u.userId.toLowerCase().includes(searchQuery)) ||
        (u.contactEmail && u.contactEmail.toLowerCase().includes(searchQuery))
    );

    const roleOrder = { admin: 0, teacher: 1, student: 2 };
    filteredUsers.sort((a, b) => (roleOrder[a.role] || 3) - (roleOrder[b.role] || 3));

    if (filteredUsers.length === 0) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-users-slash"></i> No users found</div>`;
        return;
    }

    container.innerHTML = filteredUsers.map(u => {
        const roleIcon = u.role === 'admin' ? 'fa-user-tie' : u.role === 'teacher' ? 'fa-chalkboard-teacher' : 'fa-user-graduate';
        const roleColor = u.role === 'admin' ? 'var(--danger)' : u.role === 'teacher' ? 'var(--primary)' : 'var(--success)';
        const initials = (u.name || 'U').split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase();
        const uid = u.uid || '';

        return `
            <div class="user-card" id="user-card-${uid}">
                <div class="user-card-avatar" style="background:${roleColor}20; color:${roleColor};">${initials}</div>
                <div class="user-card-info">
                    <strong>${escapeHtml(u.name)}</strong>
                    <div class="user-card-meta">
                        <span><i class="fas fa-id-badge"></i> ${escapeHtml(u.userId)}</span>
                        <span class="user-role-badge" style="background:${roleColor}20; color:${roleColor};"><i class="fas ${roleIcon}"></i> ${u.role}</span>
                        ${u.contactEmail ? `<span><i class="fas fa-envelope"></i> ${escapeHtml(u.contactEmail)}</span>` : ''}
                        ${u.department ? `<span><i class="fas fa-building"></i> ${escapeHtml(u.department)}</span>` : ''}
                        ${u.classSection ? `<span><i class="fas fa-users"></i> ${escapeHtml(u.classSection)}</span>` : ''}
                    </div>
                </div>
                <div class="user-card-actions">
                    <button class="btn-action btn-action-edit" onclick="openEditUserModal('${uid}')" title="Edit">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn-action btn-action-key" onclick="openChangePasswordModal('${uid}')" title="Change Password">
                        <i class="fas fa-key"></i>
                    </button>
                    <button class="btn-action btn-action-delete" onclick="confirmDeleteUser('${uid}', '${escapeHtml(u.name)}')" title="Delete">
                        <i class="fas fa-trash-alt"></i>
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

document.getElementById('user-filter-role').addEventListener('change', renderUsersList);
document.getElementById('user-search').addEventListener('input', renderUsersList);

// ---- EDIT USER MODAL ----
async function openEditUserModal(uid) {
    const users = await Auth.getAllUsers();
    const user = users.find(u => u.uid === uid);
    if (!user) return showToast('User not found', 'error');

    const isTeacher = user.role === 'teacher';
    const isStudent = user.role === 'student';

    const html = `
        <div class="crud-modal">
            <h3><i class="fas fa-user-edit" style="color:var(--primary-light)"></i> Edit User</h3>
            <p style="color:var(--text-secondary); margin-bottom:20px;">Editing: <strong>${escapeHtml(user.name)}</strong> (${escapeHtml(user.userId)})</p>
            
            <div class="crud-form">
                <div class="form-group">
                    <label><i class="fas fa-user"></i> Full Name</label>
                    <input type="text" id="edit-name" value="${escapeHtml(user.name || '')}" placeholder="Full name">
                </div>
                <div class="form-group">
                    <label><i class="fas fa-envelope"></i> Contact Email</label>
                    <input type="email" id="edit-email" value="${escapeHtml(user.contactEmail || '')}" placeholder="e.g. john@example.com">
                </div>
                ${isTeacher ? `
                <div class="form-group">
                    <label><i class="fas fa-building"></i> Department</label>
                    <input type="text" id="edit-department" value="${escapeHtml(user.department || '')}" placeholder="e.g. Computer Science">
                </div>
                ` : ''}
                ${isStudent ? `
                <div class="form-group">
                    <label><i class="fas fa-users"></i> Class / Section</label>
                    <input type="text" id="edit-class" value="${escapeHtml(user.classSection || '')}" placeholder="e.g. CS-3A">
                </div>
                ` : ''}
                <div class="form-group">
                    <label><i class="fas fa-user-tag"></i> Role</label>
                    <select id="edit-role">
                        <option value="admin" ${user.role === 'admin' ? 'selected' : ''}>Principal / Admin</option>
                        <option value="teacher" ${user.role === 'teacher' ? 'selected' : ''}>Teacher</option>
                        <option value="student" ${user.role === 'student' ? 'selected' : ''}>Student</option>
                    </select>
                </div>

                <div class="crud-modal-actions">
                    <button class="btn-primary" id="btn-save-edit" onclick="saveUserEdit('${uid}')">
                        <i class="fas fa-save"></i> Save Changes
                    </button>
                    <button class="btn-secondary" onclick="closeModal()">
                        <i class="fas fa-times"></i> Cancel
                    </button>
                </div>
                <div id="edit-status" class="form-status hidden"></div>
            </div>
        </div>
    `;
    showModal(html);
}

async function saveUserEdit(uid) {
    const name = document.getElementById('edit-name').value.trim();
    const contactEmail = document.getElementById('edit-email').value.trim();
    const role = document.getElementById('edit-role').value;
    const departmentEl = document.getElementById('edit-department');
    const classEl = document.getElementById('edit-class');
    const statusEl = document.getElementById('edit-status');
    const btn = document.getElementById('btn-save-edit');

    if (!name) return showToast('Name is required', 'error');

    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';

    const updates = { name, contactEmail, role };
    if (departmentEl) updates.department = departmentEl.value.trim();
    if (classEl) updates.classSection = classEl.value.trim();

    const result = await Auth.updateUserProfile(uid, updates);

    if (result.success) {
        statusEl.innerHTML = '<i class="fas fa-check-circle"></i> Changes saved successfully!';
        statusEl.className = 'form-status form-status-success';
        statusEl.classList.remove('hidden');
        showToast('User updated successfully!', 'success');
        renderUsersList();
        setTimeout(() => closeModal(), 1200);
    } else {
        statusEl.innerHTML = `<i class="fas fa-times-circle"></i> ${escapeHtml(result.error)}`;
        statusEl.className = 'form-status form-status-error';
        statusEl.classList.remove('hidden');
        showToast('Failed to update user', 'error');
    }

    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-save"></i> Save Changes';
}

// ---- CHANGE PASSWORD MODAL ----
async function openChangePasswordModal(uid) {
    const users = await Auth.getAllUsers();
    const user = users.find(u => u.uid === uid);
    if (!user) return showToast('User not found', 'error');

    const html = `
        <div class="crud-modal">
            <h3><i class="fas fa-key" style="color:var(--warning)"></i> Change Password</h3>
            <p style="color:var(--text-secondary); margin-bottom:20px;">Changing password for: <strong>${escapeHtml(user.name)}</strong> (${escapeHtml(user.userId)})</p>
            
            <div class="crud-form">
                <div class="form-group">
                    <label><i class="fas fa-lock"></i> Current Password</label>
                    <input type="password" id="pwd-current" placeholder="Enter current password">
                </div>
                <div class="form-group">
                    <label><i class="fas fa-lock"></i> New Password</label>
                    <input type="password" id="pwd-new" placeholder="Min 6 characters">
                </div>
                <div class="form-group">
                    <label><i class="fas fa-lock"></i> Confirm New Password</label>
                    <input type="password" id="pwd-confirm" placeholder="Re-enter new password">
                </div>

                <div class="crud-modal-actions">
                    <button class="btn-primary btn-warning-action" id="btn-save-password" onclick="savePasswordChange('${escapeHtml(user.userId)}')">
                        <i class="fas fa-key"></i> Update Password
                    </button>
                    <button class="btn-secondary" onclick="closeModal()">
                        <i class="fas fa-times"></i> Cancel
                    </button>
                </div>
                <div id="pwd-status" class="form-status hidden"></div>
            </div>
        </div>
    `;
    showModal(html);
}

async function savePasswordChange(userId) {
    const currentPwd = document.getElementById('pwd-current').value;
    const newPwd = document.getElementById('pwd-new').value;
    const confirmPwd = document.getElementById('pwd-confirm').value;
    const statusEl = document.getElementById('pwd-status');
    const btn = document.getElementById('btn-save-password');

    if (!currentPwd) return showToast('Enter the current password', 'error');
    if (!newPwd || newPwd.length < 6) return showToast('New password must be at least 6 characters', 'error');
    if (newPwd !== confirmPwd) return showToast('New passwords do not match', 'error');

    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Updating...';

    const result = await Auth.adminResetPassword(userId, currentPwd, newPwd);

    if (result.success) {
        statusEl.innerHTML = '<i class="fas fa-check-circle"></i> Password changed successfully!';
        statusEl.className = 'form-status form-status-success';
        statusEl.classList.remove('hidden');
        showToast('Password updated!', 'success');
        setTimeout(() => closeModal(), 1500);
    } else {
        statusEl.innerHTML = `<i class="fas fa-times-circle"></i> ${escapeHtml(result.error)}`;
        statusEl.className = 'form-status form-status-error';
        statusEl.classList.remove('hidden');
    }

    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-key"></i> Update Password';
}

// ---- DELETE USER CONFIRMATION ----
function confirmDeleteUser(uid, name) {
    const html = `
        <div class="crud-modal">
            <div style="text-align:center; margin-bottom:24px;">
                <div style="width:72px; height:72px; border-radius:50%; background:var(--danger-light); display:inline-flex; align-items:center; justify-content:center; margin-bottom:16px;">
                    <i class="fas fa-exclamation-triangle" style="font-size:32px; color:var(--danger);"></i>
                </div>
                <h3>Delete User</h3>
                <p style="color:var(--text-secondary); margin-top:8px;">Are you sure you want to delete <strong>${name}</strong>?</p>
                <p style="color:var(--danger); font-size:13px; margin-top:8px;"><i class="fas fa-info-circle"></i> This will remove their profile. They won't be able to log in anymore.</p>
            </div>
            <div class="crud-modal-actions" style="justify-content:center;">
                <button class="btn-primary btn-danger-action" id="btn-confirm-delete" onclick="executeDeleteUser('${uid}')">
                    <i class="fas fa-trash-alt"></i> Yes, Delete
                </button>
                <button class="btn-secondary" onclick="closeModal()">
                    <i class="fas fa-times"></i> Cancel
                </button>
            </div>
            <div id="delete-status" class="form-status hidden"></div>
        </div>
    `;
    showModal(html);
}

async function executeDeleteUser(uid) {
    const btn = document.getElementById('btn-confirm-delete');
    const statusEl = document.getElementById('delete-status');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Deleting...';

    const result = await Auth.deleteUserProfile(uid);

    if (result.success) {
        showToast('User deleted successfully', 'success');
        closeModal();
        renderUsersList();
    } else {
        statusEl.innerHTML = `<i class="fas fa-times-circle"></i> ${escapeHtml(result.error)}`;
        statusEl.className = 'form-status form-status-error';
        statusEl.classList.remove('hidden');
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-trash-alt"></i> Yes, Delete';
    }
}

// ---- CHANGE OWN PASSWORD (for any logged-in user) ----
function openMyPasswordModal() {
    const html = `
        <div class="crud-modal">
            <h3><i class="fas fa-shield-alt" style="color:var(--accent)"></i> Change My Password</h3>
            <p style="color:var(--text-secondary); margin-bottom:20px;">Update your account password</p>
            
            <div class="crud-form">
                <div class="form-group">
                    <label><i class="fas fa-lock"></i> Current Password</label>
                    <input type="password" id="my-pwd-current" placeholder="Enter current password">
                </div>
                <div class="form-group">
                    <label><i class="fas fa-lock"></i> New Password</label>
                    <input type="password" id="my-pwd-new" placeholder="Min 6 characters">
                </div>
                <div class="form-group">
                    <label><i class="fas fa-lock"></i> Confirm New Password</label>
                    <input type="password" id="my-pwd-confirm" placeholder="Re-enter new password">
                </div>

                <div class="crud-modal-actions">
                    <button class="btn-primary" onclick="saveMyPassword()">
                        <i class="fas fa-save"></i> Update Password
                    </button>
                    <button class="btn-secondary" onclick="closeModal()">
                        <i class="fas fa-times"></i> Cancel
                    </button>
                </div>
                <div id="my-pwd-status" class="form-status hidden"></div>
            </div>
        </div>
    `;
    showModal(html);
}

async function saveMyPassword() {
    const currentPwd = document.getElementById('my-pwd-current').value;
    const newPwd = document.getElementById('my-pwd-new').value;
    const confirmPwd = document.getElementById('my-pwd-confirm').value;
    const statusEl = document.getElementById('my-pwd-status');

    if (!currentPwd) return showToast('Enter your current password', 'error');
    if (!newPwd || newPwd.length < 6) return showToast('New password must be at least 6 characters', 'error');
    if (newPwd !== confirmPwd) return showToast('Passwords do not match', 'error');

    const result = await Auth.changeOwnPassword(currentPwd, newPwd);

    if (result.success) {
        statusEl.innerHTML = '<i class="fas fa-check-circle"></i> Password changed successfully!';
        statusEl.className = 'form-status form-status-success';
        statusEl.classList.remove('hidden');
        showToast('Your password has been updated!', 'success');
        setTimeout(() => closeModal(), 1500);
    } else {
        statusEl.innerHTML = `<i class="fas fa-times-circle"></i> ${escapeHtml(result.error)}`;
        statusEl.className = 'form-status form-status-error';
        statusEl.classList.remove('hidden');
    }
}

// ================================================
//  TEACHER FEATURES
// ================================================
function setTodayDate() {
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('lecture-date').value = today;
    const now = new Date();
    document.getElementById('lecture-time').value = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

// Schedule Lecture
document.getElementById('btn-schedule-lecture').addEventListener('click', async () => {
    const subject = document.getElementById('lecture-subject').value.trim();
    const topic = document.getElementById('lecture-topic').value.trim();
    const classSection = document.getElementById('lecture-class').value.trim();
    const date = document.getElementById('lecture-date').value;
    const time = document.getElementById('lecture-time').value;
    const room = document.getElementById('lecture-room').value.trim();

    if (!subject || !topic || !classSection || !date || !time || !room) {
        return showToast('Please fill in all fields', 'error');
    }

    const lecture = {
        id: generateId(),
        subject,
        topic,
        classSection,
        date,
        time,
        room,
        teacherName: currentUser.name,
        teacherId: currentUser.userId,
        status: 'scheduled',
        createdAt: Date.now()
    };

    try {
        await DB.push('lectures', lecture);
        document.getElementById('lecture-subject').value = '';
        document.getElementById('lecture-topic').value = '';
        document.getElementById('lecture-class').value = '';
        document.getElementById('lecture-room').value = '';
        setTodayDate();
        showSuccess('Lecture Scheduled!', `${subject} — ${topic}`);
        showToast(`Lecture "${subject}" scheduled with code: ${lecture.id}`, 'success');
    } catch (err) {
        console.error('Error scheduling lecture:', err);
        showToast('Failed to schedule lecture. Please try again.', 'error');
    }
});

// Render My Lectures
async function renderMyLectures() {
    const container = document.getElementById('lectures-list');
    showLoading(container);

    const allLectures = await DB.get('lectures');
    const lectures = allLectures.filter(l => l.teacherId === currentUser.userId);

    if (lectures.length === 0) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-calendar-times"></i> No lectures scheduled yet</div>`;
        return;
    }

    const allFeedback = await DB.get('feedback');
    lectures.sort((a, b) => b.createdAt - a.createdAt);

    container.innerHTML = lectures.map(l => {
        const feedbacks = allFeedback.filter(f => f.lectureId === l.id);
        const statusClass = l.status === 'completed' ? 'status-completed' : 'status-scheduled';
        const statusText = l.status === 'completed' ? 'Completed' : 'Scheduled';

        return `
            <div class="lecture-card">
                <div class="lecture-card-header">
                    <span class="lecture-subject">${escapeHtml(l.subject)}</span>
                    <span class="lecture-status ${statusClass}">${statusText}</span>
                </div>
                <div class="lecture-topic"><i class="fas fa-lightbulb"></i> ${escapeHtml(l.topic)}</div>
                <div class="lecture-meta">
                    <span><i class="fas fa-calendar"></i> ${formatDate(l.date)}</span>
                    <span><i class="fas fa-clock"></i> ${formatTime(l.time)}</span>
                    <span><i class="fas fa-users"></i> ${escapeHtml(l.classSection)}</span>
                    <span><i class="fas fa-door-open"></i> ${escapeHtml(l.room)}</span>
                </div>
                <div class="lecture-feedback-code"><i class="fas fa-key"></i> ${l.id}</div>
                <div style="font-size:13px; color:var(--text-secondary); margin-bottom:16px;">
                    <i class="fas fa-comments" style="color:var(--accent)"></i> ${feedbacks.length} feedback${feedbacks.length !== 1 ? 's' : ''} received
                </div>
                <div class="lecture-actions">
                    ${l.status === 'scheduled' ? `<button class="btn-secondary" onclick="completeLecture('${l.id}')"><i class="fas fa-check"></i> Mark Complete</button>` : ''}
                    <button class="btn-secondary" onclick="showQRForLecture('${l.id}')"><i class="fas fa-qrcode"></i> Show QR</button>
                    ${feedbacks.length > 0 ? `<button class="btn-secondary" onclick="viewLectureFeedback('${l.id}')"><i class="fas fa-eye"></i> View Feedback</button>` : ''}
                </div>
            </div>
        `;
    }).join('');
}

async function completeLecture(lectureId) {
    const updated = await DB.updateItem('lectures', 'id', lectureId, { status: 'completed' });
    if (updated) {
        renderMyLectures();
        showToast('Lecture marked as completed! QR Code is ready.', 'success');
    }
}

async function showQRForLecture(lectureId) {
    const lectures = await DB.get('lectures');
    const lecture = lectures.find(l => l.id === lectureId);
    if (!lecture) return;

    const qrTab = document.getElementById('tab-qr-view');
    switchTab(qrTab);

    const area = document.getElementById('qr-display-area');
    const feedbackUrl = `${window.location.origin}${window.location.pathname}?code=${lecture.id}`;

    area.innerHTML = `
        <div class="qr-active-display">
            <div class="qr-lecture-info">
                <h3>${escapeHtml(lecture.subject)}</h3>
                <p>${escapeHtml(lecture.topic)} — ${escapeHtml(lecture.classSection)}</p>
                <p style="font-size:13px; color:var(--text-muted)">${formatDate(lecture.date)} at ${formatTime(lecture.time)}</p>
            </div>
            <div class="qr-code-container" id="qr-code-render"></div>
            <div class="qr-feedback-code">${lecture.id}</div>
            <p class="qr-instructions">Students can scan this QR code or enter the code <strong>${lecture.id}</strong> to submit feedback</p>
        </div>
    `;

    const qrContainer = document.getElementById('qr-code-render');
    new QRCode(qrContainer, {
        text: feedbackUrl,
        width: 220,
        height: 220,
        colorDark: '#1a1a2e',
        colorLight: '#ffffff',
        correctLevel: QRCode.CorrectLevel.H
    });
}

async function viewLectureFeedback(lectureId) {
    const allFeedback = await DB.get('feedback');
    const feedbacks = allFeedback.filter(f => f.lectureId === lectureId);
    const allLectures = await DB.get('lectures');
    const lecture = allLectures.find(l => l.id === lectureId);
    if (!lecture) return;

    const avgRatings = calcAvgRatings(feedbacks);

    let html = `
        <h3 style="font-family:'Outfit'; margin-bottom:16px;">
            <i class="fas fa-comments" style="color:var(--accent)"></i> Feedback for ${escapeHtml(lecture.subject)}
        </h3>
        <p style="color:var(--text-secondary); margin-bottom:20px;">${escapeHtml(lecture.topic)} — ${feedbacks.length} response${feedbacks.length !== 1 ? 's' : ''}</p>
        <div style="display:flex; flex-wrap:wrap; gap:10px; margin-bottom:20px;">
            <span class="rating-pill"><span class="rating-stars">★</span> Clarity: ${avgRatings.clarity.toFixed(1)}</span>
            <span class="rating-pill"><span class="rating-stars">★</span> Knowledge: ${avgRatings.knowledge.toFixed(1)}</span>
            <span class="rating-pill"><span class="rating-stars">★</span> Engagement: ${avgRatings.engagement.toFixed(1)}</span>
            <span class="rating-pill"><span class="rating-stars">★</span> Punctuality: ${avgRatings.punctuality.toFixed(1)}</span>
            <span class="rating-pill"><span class="rating-stars">★</span> Overall: ${avgRatings.overall.toFixed(1)}</span>
        </div>
    `;

    feedbacks.forEach(f => {
        html += `
            <div style="background:var(--bg-input); border-radius:var(--radius-sm); padding:14px; margin-bottom:10px; border-left:3px solid ${f.type === 'complaint' ? 'var(--danger)' : f.type === 'appreciation' ? 'var(--success)' : 'var(--primary)'};">
                <div style="display:flex; justify-content:space-between; margin-bottom:6px; flex-wrap:wrap; gap:6px;">
                    <strong style="font-size:13px;">${f.anonymous ? 'Anonymous' : escapeHtml(f.studentName)}</strong>
                    <span class="type-badge type-${f.type}">${f.type}</span>
                </div>
                ${f.comment ? `<p style="color:var(--text-secondary); font-size:13px; font-style:italic; margin-bottom:6px;">"${escapeHtml(f.comment)}"</p>` : ''}
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <span class="rating-pill"><span class="rating-stars">★</span> ${f.ratings.overall}/5</span>
                </div>
                <div style="font-size:11px; color:var(--text-muted); margin-top:6px;">${timeAgo(f.timestamp)}</div>
            </div>
        `;
    });

    showModal(html);
}

// ================================================
//  STUDENT FEATURES
// ================================================

function checkUrlForCode() {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    if (code) {
        if (currentUser && currentUser.role === 'student') {
            document.getElementById('feedback-code').value = code;
            loadFeedbackForm(code);
        } else {
            // Auto-select student role
            document.querySelectorAll('.role-btn').forEach(b => b.classList.remove('selected'));
            const studentBtn = document.querySelector('[data-role="student"]');
            if (studentBtn) {
                studentBtn.classList.add('selected');
                selectedRole = 'student';
                document.getElementById('login-form').classList.remove('hidden');
                document.getElementById('login-id-label').textContent = 'Roll Number';
                document.getElementById('login-id').placeholder = 'e.g. 2023CS001';
            }
            sessionStorage.setItem('pendingCode', code);
        }
    }
}

function checkPendingCodeAfterLogin() {
    const code = sessionStorage.getItem('pendingCode');
    if (code && currentUser && currentUser.role === 'student') {
        sessionStorage.removeItem('pendingCode');
        document.getElementById('feedback-code').value = code;
        loadFeedbackForm(code);
    }
}

document.getElementById('btn-load-feedback').addEventListener('click', () => {
    const code = document.getElementById('feedback-code').value.trim().toUpperCase();
    if (!code) return showToast('Please enter a feedback code', 'error');
    loadFeedbackForm(code);
});

let currentFeedbackLecture = null;

async function loadFeedbackForm(code) {
    showToast('Loading lecture info...', 'info');

    const lectures = await DB.get('lectures');
    const lecture = lectures.find(l => l.id === code.toUpperCase());

    if (!lecture) {
        return showToast('Invalid feedback code. Please check and try again.', 'error');
    }

    const feedbacks = await DB.get('feedback');
    const alreadySubmitted = feedbacks.find(f => f.lectureId === lecture.id && f.studentId === currentUser.userId);
    if (alreadySubmitted) {
        return showToast('You have already submitted feedback for this lecture.', 'warning');
    }

    currentFeedbackLecture = lecture;

    document.getElementById('feedback-lecture-info').innerHTML = `
        <div class="banner-icon"><i class="fas fa-book-open"></i></div>
        <div class="banner-text">
            <h4>${escapeHtml(lecture.subject)} — ${escapeHtml(lecture.topic)}</h4>
            <p>By ${escapeHtml(lecture.teacherName)} | ${escapeHtml(lecture.classSection)} | ${formatDate(lecture.date)} at ${formatTime(lecture.time)}</p>
        </div>
    `;

    document.querySelectorAll('.star-rating i').forEach(star => star.classList.remove('active'));
    document.querySelectorAll('.rating-value').forEach(v => v.textContent = '0/5');
    document.getElementById('feedback-comment').value = '';
    document.getElementById('feedback-type').value = 'feedback';
    document.getElementById('feedback-anonymous').checked = false;

    document.getElementById('feedback-form-area').classList.remove('hidden');
    document.getElementById('feedback-form-area').scrollIntoView({ behavior: 'smooth' });
}

// Star rating interaction
const ratings = { clarity: 0, knowledge: 0, engagement: 0, punctuality: 0, overall: 0 };

document.querySelectorAll('.star-rating').forEach(container => {
    const category = container.dataset.category;
    container.querySelectorAll('i').forEach(star => {
        star.addEventListener('click', () => {
            const value = parseInt(star.dataset.value);
            ratings[category] = value;
            container.querySelectorAll('i').forEach(s => {
                s.classList.toggle('active', parseInt(s.dataset.value) <= value);
            });
            document.getElementById(`val-${category}`).textContent = `${value}/5`;
        });

        star.addEventListener('mouseenter', () => {
            const value = parseInt(star.dataset.value);
            container.querySelectorAll('i').forEach(s => {
                s.style.color = parseInt(s.dataset.value) <= value ? '#fdcb6e' : '';
            });
        });

        star.addEventListener('mouseleave', () => {
            container.querySelectorAll('i').forEach(s => {
                s.style.color = '';
            });
        });
    });
});

// Submit Feedback
document.getElementById('btn-submit-feedback').addEventListener('click', async () => {
    if (!currentFeedbackLecture) return showToast('No lecture selected', 'error');
    if (ratings.overall === 0) return showToast('Please rate at least the Overall Satisfaction', 'error');

    const feedback = {
        id: 'FB-' + Math.random().toString(36).substring(2, 8).toUpperCase(),
        lectureId: currentFeedbackLecture.id,
        teacherName: currentFeedbackLecture.teacherName,
        teacherId: currentFeedbackLecture.teacherId,
        subject: currentFeedbackLecture.subject,
        topic: currentFeedbackLecture.topic,
        studentName: currentUser.name,
        studentId: currentUser.userId,
        anonymous: document.getElementById('feedback-anonymous').checked,
        type: document.getElementById('feedback-type').value,
        comment: document.getElementById('feedback-comment').value.trim(),
        ratings: { ...ratings },
        status: 'pending',
        timestamp: Date.now()
    };

    try {
        await DB.push('feedback', feedback);
        currentFeedbackLecture = null;
        Object.keys(ratings).forEach(k => ratings[k] = 0);
        document.getElementById('feedback-form-area').classList.add('hidden');
        document.getElementById('feedback-code').value = '';
        showSuccess('Feedback Submitted!', 'Thank you for your response.');
        showToast('Your feedback has been recorded', 'success');
        renderFeedbackHistory();
    } catch (err) {
        console.error('Error submitting feedback:', err);
        showToast('Failed to submit feedback. Please try again.', 'error');
    }
});

// Feedback History (Student)
async function renderFeedbackHistory() {
    if (!currentUser) return;
    const container = document.getElementById('feedback-history-list');
    showLoading(container);

    const allFeedback = await DB.get('feedback');
    const feedbacks = allFeedback.filter(f => f.studentId === currentUser.userId);

    if (feedbacks.length === 0) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-comment-slash"></i> No feedback submitted yet</div>`;
        return;
    }

    feedbacks.sort((a, b) => b.timestamp - a.timestamp);

    container.innerHTML = feedbacks.map(f => `
        <div class="history-card">
            <div class="history-card-header">
                <strong>${escapeHtml(f.subject)} — ${escapeHtml(f.topic)}</strong>
                <span class="type-badge type-${f.type}">${f.type}</span>
            </div>
            <div style="font-size:13px; color:var(--text-secondary); margin-bottom:10px;">
                Teacher: ${escapeHtml(f.teacherName)} | Code: ${f.lectureId}
            </div>
            <div class="history-ratings">
                <span class="rating-pill"><span class="rating-stars">★</span> Clarity: ${f.ratings.clarity}</span>
                <span class="rating-pill"><span class="rating-stars">★</span> Knowledge: ${f.ratings.knowledge}</span>
                <span class="rating-pill"><span class="rating-stars">★</span> Engagement: ${f.ratings.engagement}</span>
                <span class="rating-pill"><span class="rating-stars">★</span> Punctuality: ${f.ratings.punctuality}</span>
                <span class="rating-pill"><span class="rating-stars">★</span> Overall: ${f.ratings.overall}</span>
            </div>
            ${f.comment ? `<div class="history-comment">"${escapeHtml(f.comment)}"</div>` : ''}
            <div class="history-footer">
                <i class="fas fa-clock"></i> ${timeAgo(f.timestamp)}
                ${f.anonymous ? ' · <i class="fas fa-user-secret"></i> Submitted anonymously' : ''}
            </div>
        </div>
    `).join('');
}

// ================================================
//  ADMIN / PRINCIPAL FEATURES
// ================================================

function calcAvgRatings(feedbacks) {
    if (feedbacks.length === 0) return { clarity: 0, knowledge: 0, engagement: 0, punctuality: 0, overall: 0 };
    const sum = { clarity: 0, knowledge: 0, engagement: 0, punctuality: 0, overall: 0 };
    feedbacks.forEach(f => {
        Object.keys(sum).forEach(k => sum[k] += (f.ratings[k] || 0));
    });
    Object.keys(sum).forEach(k => sum[k] /= feedbacks.length);
    return sum;
}

async function renderAdminDashboard() {
    const lectures = await DB.get('lectures');
    const feedbacks = await DB.get('feedback');
    const complaints = feedbacks.filter(f => f.type === 'complaint');

    document.querySelector('#stat-total-lectures .stat-number').textContent = lectures.length;
    document.querySelector('#stat-total-feedback .stat-number').textContent = feedbacks.length;
    document.querySelector('#stat-complaints .stat-number').textContent = complaints.length;

    const avgRatings = calcAvgRatings(feedbacks);
    document.querySelector('#stat-avg-rating .stat-number').textContent = avgRatings.overall.toFixed(1);

    const recentComplaints = complaints.sort((a, b) => b.timestamp - a.timestamp).slice(0, 5);
    const rcContainer = document.getElementById('recent-complaints-list');
    if (recentComplaints.length === 0) {
        rcContainer.innerHTML = `<div class="empty-state"><i class="fas fa-check-circle"></i> No complaints yet</div>`;
    } else {
        rcContainer.innerHTML = recentComplaints.map(c => {
            const severity = c.ratings.overall <= 2 ? 'high' : c.ratings.overall <= 3 ? 'medium' : 'low';
            return `
                <div class="complaint-item">
                    <div class="complaint-severity severity-${severity}"></div>
                    <div class="complaint-content">
                        <strong>${escapeHtml(c.teacherName)} — ${escapeHtml(c.subject)}</strong>
                        <p>${c.comment ? escapeHtml(c.comment).substring(0, 100) + (c.comment.length > 100 ? '...' : '') : 'No comment'}</p>
                        <div class="complaint-meta">
                            <i class="fas fa-star" style="color:var(--warning)"></i> ${c.ratings.overall}/5 · 
                            ${c.anonymous ? 'Anonymous' : escapeHtml(c.studentName)} · 
                            ${timeAgo(c.timestamp)}
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    const teacherMap = {};
    feedbacks.forEach(f => {
        if (!teacherMap[f.teacherId]) {
            teacherMap[f.teacherId] = { name: f.teacherName, id: f.teacherId, feedbacks: [] };
        }
        teacherMap[f.teacherId].feedbacks.push(f);
    });

    const teacherList = Object.values(teacherMap).map(t => ({
        ...t,
        avgOverall: t.feedbacks.reduce((s, f) => s + f.ratings.overall, 0) / t.feedbacks.length
    })).sort((a, b) => b.avgOverall - a.avgOverall);

    const lbContainer = document.getElementById('teacher-leaderboard');
    if (teacherList.length === 0) {
        lbContainer.innerHTML = `<div class="empty-state"><i class="fas fa-medal"></i> No ratings yet</div>`;
    } else {
        lbContainer.innerHTML = teacherList.map((t, i) => {
            const rankClass = i === 0 ? 'gold' : i === 1 ? 'silver' : i === 2 ? 'bronze' : '';
            return `
                <div class="leader-item">
                    <div class="leader-rank ${rankClass}">${i + 1}</div>
                    <div class="leader-info">
                        <strong>${escapeHtml(t.name)}</strong>
                        <small>${t.feedbacks.length} feedback${t.feedbacks.length !== 1 ? 's' : ''}</small>
                    </div>
                    <div class="leader-rating">${t.avgOverall.toFixed(1)} <i class="fas fa-star"></i></div>
                </div>
            `;
        }).join('');
    }

    populateTeacherFilters(teacherList);
}

function populateTeacherFilters(teacherList) {
    ['complaint-filter-teacher', 'feedback-filter-teacher'].forEach(id => {
        const sel = document.getElementById(id);
        if (!sel) return;
        const current = sel.value;
        sel.innerHTML = '<option value="all">All Teachers</option>';
        teacherList.forEach(t => {
            sel.innerHTML += `<option value="${t.id}">${escapeHtml(t.name)}</option>`;
        });
        sel.value = current || 'all';
    });
}

// Complaints Management
async function renderComplaints() {
    const container = document.getElementById('complaints-list');
    showLoading(container);

    const feedbacks = await DB.get('feedback');
    let complaints = feedbacks.filter(f => f.type === 'complaint');

    const statusFilter = document.getElementById('complaint-filter-status').value;
    const teacherFilter = document.getElementById('complaint-filter-teacher').value;
    const searchQuery = document.getElementById('complaint-search').value.toLowerCase();

    if (statusFilter !== 'all') complaints = complaints.filter(c => c.status === statusFilter);
    if (teacherFilter !== 'all') complaints = complaints.filter(c => c.teacherId === teacherFilter);
    if (searchQuery) complaints = complaints.filter(c =>
        (c.comment && c.comment.toLowerCase().includes(searchQuery)) ||
        c.teacherName.toLowerCase().includes(searchQuery) ||
        c.subject.toLowerCase().includes(searchQuery)
    );

    complaints.sort((a, b) => b.timestamp - a.timestamp);

    if (complaints.length === 0) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-check-circle"></i> No complaints found</div>`;
        return;
    }

    container.innerHTML = complaints.map(c => `
        <div class="complaint-card">
            <div class="complaint-card-header">
                <span class="teacher-name"><i class="fas fa-chalkboard-teacher"></i> ${escapeHtml(c.teacherName)}</span>
                <div style="display:flex; gap:8px; align-items:center;">
                    <span class="type-badge type-complaint">Complaint</span>
                    <span class="status-badge status-${c.status}">${c.status}</span>
                </div>
            </div>
            ${c.comment ? `<div class="complaint-body">${escapeHtml(c.comment)}</div>` : '<div class="complaint-body" style="color:var(--text-muted); font-style:italic;">No comment provided</div>'}
            <div class="complaint-ratings">
                <span class="rating-pill"><span class="rating-stars">★</span> Clarity: ${c.ratings.clarity}</span>
                <span class="rating-pill"><span class="rating-stars">★</span> Knowledge: ${c.ratings.knowledge}</span>
                <span class="rating-pill"><span class="rating-stars">★</span> Engagement: ${c.ratings.engagement}</span>
                <span class="rating-pill"><span class="rating-stars">★</span> Punctuality: ${c.ratings.punctuality}</span>
                <span class="rating-pill"><span class="rating-stars">★</span> Overall: ${c.ratings.overall}</span>
            </div>
            <div class="complaint-footer">
                <div class="meta-info">
                    <span><i class="fas fa-user"></i> ${c.anonymous ? 'Anonymous' : escapeHtml(c.studentName)}</span>
                    <span><i class="fas fa-book"></i> ${escapeHtml(c.subject)}</span>
                    <span><i class="fas fa-clock"></i> ${timeAgo(c.timestamp)}</span>
                </div>
                <div class="complaint-actions">
                    ${c.status === 'pending' ? `<button class="btn-sm btn-review" onclick="updateComplaintStatus('${c.id}', 'reviewed')"><i class="fas fa-eye"></i> Mark Reviewed</button>` : ''}
                    ${c.status !== 'resolved' ? `<button class="btn-sm btn-resolve" onclick="updateComplaintStatus('${c.id}', 'resolved')"><i class="fas fa-check"></i> Resolve</button>` : ''}
                </div>
            </div>
        </div>
    `).join('');
}

async function updateComplaintStatus(feedbackId, newStatus) {
    const updated = await DB.updateItem('feedback', 'id', feedbackId, { status: newStatus });
    if (updated) {
        renderComplaints();
        renderAdminDashboard();
        showToast(`Complaint ${newStatus}`, 'success');
    }
}

document.getElementById('complaint-filter-status').addEventListener('change', renderComplaints);
document.getElementById('complaint-filter-teacher').addEventListener('change', renderComplaints);
document.getElementById('complaint-search').addEventListener('input', renderComplaints);

// All Feedback
async function renderAllFeedback() {
    const container = document.getElementById('all-feedback-list');
    showLoading(container);

    let feedbacks = await DB.get('feedback');

    const typeFilter = document.getElementById('feedback-filter-type').value;
    const teacherFilter = document.getElementById('feedback-filter-teacher').value;

    if (typeFilter !== 'all') feedbacks = feedbacks.filter(f => f.type === typeFilter);
    if (teacherFilter !== 'all') feedbacks = feedbacks.filter(f => f.teacherId === teacherFilter);

    feedbacks.sort((a, b) => b.timestamp - a.timestamp);

    if (feedbacks.length === 0) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-comment-slash"></i> No feedback found</div>`;
        return;
    }

    container.innerHTML = feedbacks.map(f => `
        <div class="feedback-card type-${f.type}-card">
            <div class="feedback-card-header">
                <div class="teacher-info">
                    <strong><i class="fas fa-chalkboard-teacher" style="color:var(--primary-light);margin-right:6px;"></i>${escapeHtml(f.teacherName)}</strong>
                    <span style="color:var(--text-muted); font-size:13px;">— ${escapeHtml(f.subject)}</span>
                </div>
                <span class="type-badge type-${f.type}">${f.type}</span>
            </div>
            <div class="feedback-ratings">
                <span class="rating-pill"><span class="rating-stars">★</span> Clarity: ${f.ratings.clarity}</span>
                <span class="rating-pill"><span class="rating-stars">★</span> Knowledge: ${f.ratings.knowledge}</span>
                <span class="rating-pill"><span class="rating-stars">★</span> Engagement: ${f.ratings.engagement}</span>
                <span class="rating-pill"><span class="rating-stars">★</span> Punctuality: ${f.ratings.punctuality}</span>
                <span class="rating-pill"><span class="rating-stars">★</span> Overall: ${f.ratings.overall}</span>
            </div>
            ${f.comment ? `<div class="feedback-comment">"${escapeHtml(f.comment)}"</div>` : ''}
            <div class="feedback-footer">
                <span><i class="fas fa-user"></i> ${f.anonymous ? 'Anonymous' : escapeHtml(f.studentName)}</span>
                <span><i class="fas fa-book"></i> ${escapeHtml(f.topic)}</span>
                <span><i class="fas fa-clock"></i> ${timeAgo(f.timestamp)}</span>
                ${f.type === 'complaint' ? `<span class="status-badge status-${f.status}" style="margin-left:4px;">${f.status}</span>` : ''}
            </div>
        </div>
    `).join('');
}

document.getElementById('feedback-filter-type').addEventListener('change', renderAllFeedback);
document.getElementById('feedback-filter-teacher').addEventListener('change', renderAllFeedback);

// Teachers Report
async function renderTeachersReport() {
    const container = document.getElementById('teachers-report-list');
    showLoading(container);

    const feedbacks = await DB.get('feedback');
    const lectures = await DB.get('lectures');

    const teacherMap = {};
    lectures.forEach(l => {
        if (!teacherMap[l.teacherId]) {
            teacherMap[l.teacherId] = { name: l.teacherName, id: l.teacherId, lectures: 0, feedbacks: [] };
        }
        teacherMap[l.teacherId].lectures++;
    });

    feedbacks.forEach(f => {
        if (!teacherMap[f.teacherId]) {
            teacherMap[f.teacherId] = { name: f.teacherName, id: f.teacherId, lectures: 0, feedbacks: [] };
        }
        teacherMap[f.teacherId].feedbacks.push(f);
    });

    const teachers = Object.values(teacherMap);

    if (teachers.length === 0) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-users-slash"></i> No teacher data yet</div>`;
        return;
    }

    container.innerHTML = teachers.map(t => {
        const avg = calcAvgRatings(t.feedbacks);
        const complaints = t.feedbacks.filter(f => f.type === 'complaint').length;
        const initials = t.name.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase();

        return `
            <div class="teacher-report-card">
                <div class="teacher-report-header">
                    <div class="teacher-avatar">${initials}</div>
                    <div class="teacher-info">
                        <h4>${escapeHtml(t.name)}</h4>
                        <p>ID: ${escapeHtml(t.id)} · ${t.lectures} lecture${t.lectures !== 1 ? 's' : ''}</p>
                    </div>
                </div>
                <div class="teacher-ratings-breakdown">
                    <div class="rating-bar-row">
                        <span class="rating-bar-label">Clarity</span>
                        <div class="rating-bar-track"><div class="rating-bar-fill" style="width:${avg.clarity * 20}%"></div></div>
                        <span class="rating-bar-value">${avg.clarity.toFixed(1)}</span>
                    </div>
                    <div class="rating-bar-row">
                        <span class="rating-bar-label">Knowledge</span>
                        <div class="rating-bar-track"><div class="rating-bar-fill" style="width:${avg.knowledge * 20}%"></div></div>
                        <span class="rating-bar-value">${avg.knowledge.toFixed(1)}</span>
                    </div>
                    <div class="rating-bar-row">
                        <span class="rating-bar-label">Engagement</span>
                        <div class="rating-bar-track"><div class="rating-bar-fill" style="width:${avg.engagement * 20}%"></div></div>
                        <span class="rating-bar-value">${avg.engagement.toFixed(1)}</span>
                    </div>
                    <div class="rating-bar-row">
                        <span class="rating-bar-label">Punctuality</span>
                        <div class="rating-bar-track"><div class="rating-bar-fill" style="width:${avg.punctuality * 20}%"></div></div>
                        <span class="rating-bar-value">${avg.punctuality.toFixed(1)}</span>
                    </div>
                    <div class="rating-bar-row">
                        <span class="rating-bar-label">Overall</span>
                        <div class="rating-bar-track"><div class="rating-bar-fill" style="width:${avg.overall * 20}%"></div></div>
                        <span class="rating-bar-value">${avg.overall.toFixed(1)}</span>
                    </div>
                </div>
                <div class="teacher-report-stats">
                    <div class="mini-stat">
                        <span class="mini-stat-value rating-color">${avg.overall.toFixed(1)}</span>
                        <span class="mini-stat-label">Avg Rating</span>
                    </div>
                    <div class="mini-stat">
                        <span class="mini-stat-value feedback-color">${t.feedbacks.length}</span>
                        <span class="mini-stat-label">Feedbacks</span>
                    </div>
                    <div class="mini-stat">
                        <span class="mini-stat-value complaint-color">${complaints}</span>
                        <span class="mini-stat-label">Complaints</span>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

// ===== SEED DEFAULT ADMIN ACCOUNT =====
async function seedDefaultAdmin() {
    const adminExists = await DB.getOne('adminSeeded');
    if (adminExists) return;

    console.log('🔧 Creating default admin account...');
    const result = await Auth.registerUser('admin', 'admin123', {
        name: 'Principal Admin',
        role: 'admin',
        department: 'Administration'
    });

    if (result.success) {
        await DB.setOne('adminSeeded', true);
        console.log('✅ Default admin account created');
        console.log('   ID: admin');
        console.log('   Password: admin123');
    } else {
        if (result.code === 'auth/email-already-in-use') {
            await DB.setOne('adminSeeded', true);
            console.log('ℹ️ Admin account already exists');
        } else {
            console.error('❌ Failed to create admin:', result.error);
        }
    }
}

seedDefaultAdmin();
