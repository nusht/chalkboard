/* ==========================================
   CHALKBOARD — Firebase Configuration
   ========================================== */

const firebaseConfig = {
    apiKey: "AIzaSyAthCphXSj3lmet_5KjVYlRvbe4BVH2MVo",
    authDomain: "chalkboard-app-a30ac.firebaseapp.com",
    databaseURL: "https://chalkboard-app-a30ac-default-rtdb.firebaseio.com",
    projectId: "chalkboard-app-a30ac",
    storageBucket: "chalkboard-app-a30ac.firebasestorage.app",
    messagingSenderId: "472696135030",
    appId: "1:472696135030:web:1c0ee8f16d15a6a129ee57",
    measurementId: "G-YX2RFPEPNB"
};

// Initialize Firebase
const app = firebase.initializeApp(firebaseConfig);
const database = firebase.database();
const auth = firebase.auth();

// Secondary app for admin creating users (prevents auto-sign-out)
const secondaryApp = firebase.initializeApp(firebaseConfig, "Secondary");
const secondaryAuth = secondaryApp.auth();

const EMAIL_DOMAIN = "chalkboard.app";

function idToEmail(id) {
    const sanitized = id.trim().toLowerCase().replace(/\s+/g, '');
    return `${sanitized}@${EMAIL_DOMAIN}`;
}

// ===== ASYNC DATA LAYER (Firebase Realtime DB) =====
const DB = {
    async get(key) {
        try {
            const snapshot = await database.ref(`chalkboard/${key}`).once('value');
            const data = snapshot.val();
            if (!data) return [];
            if (Array.isArray(data)) return data.filter(Boolean);
            return Object.values(data).filter(Boolean);
        } catch (err) {
            console.error(`DB.get(${key}) error:`, err);
            return [];
        }
    },

    async set(key, data) {
        try {
            await database.ref(`chalkboard/${key}`).set(data);
        } catch (err) {
            console.error(`DB.set(${key}) error:`, err);
        }
    },

    async getOne(key) {
        try {
            const snapshot = await database.ref(`chalkboard/${key}`).once('value');
            return snapshot.val();
        } catch (err) {
            console.error(`DB.getOne(${key}) error:`, err);
            return null;
        }
    },

    async setOne(key, data) {
        try {
            await database.ref(`chalkboard/${key}`).set(data);
        } catch (err) {
            console.error(`DB.setOne(${key}) error:`, err);
        }
    },

    async push(key, item) {
        try {
            const ref = await database.ref(`chalkboard/${key}`).push(item);
            return ref.key;
        } catch (err) {
            console.error(`DB.push(${key}) error:`, err);
            return null;
        }
    },

    async updateItem(key, matchField, matchValue, updates) {
        try {
            const snapshot = await database.ref(`chalkboard/${key}`).once('value');
            const data = snapshot.val();
            if (!data) return false;
            const entries = Object.entries(data);
            for (const [fbKey, item] of entries) {
                if (item && item[matchField] === matchValue) {
                    await database.ref(`chalkboard/${key}/${fbKey}`).update(updates);
                    return true;
                }
            }
            return false;
        } catch (err) {
            console.error(`DB.updateItem error:`, err);
            return false;
        }
    },

    onValue(key, callback) {
        database.ref(`chalkboard/${key}`).on('value', (snapshot) => {
            const data = snapshot.val();
            if (!data) { callback([]); return; }
            if (Array.isArray(data)) {
                callback(data.filter(Boolean));
            } else {
                callback(Object.values(data).filter(Boolean));
            }
        });
    },

    offValue(key) {
        database.ref(`chalkboard/${key}`).off('value');
    }
};

// ===== AUTH HELPER =====
const Auth = {
    // Register a new user (used by admin)
    async registerUser(userId, password, profile) {
        try {
            const email = idToEmail(userId);
            const userCredential = await secondaryAuth.createUserWithEmailAndPassword(email, password);
            const uid = userCredential.user.uid;

            await database.ref(`chalkboard/users/${uid}`).set({
                uid,
                userId: userId.trim(),
                name: profile.name,
                role: profile.role,
                email,
                contactEmail: profile.contactEmail || '',
                department: profile.department || '',
                classSection: profile.classSection || '',
                createdAt: Date.now(),
                updatedAt: Date.now()
            });

            await secondaryAuth.signOut();
            return { success: true, uid };
        } catch (err) {
            console.error('Auth.registerUser error:', err);
            return { success: false, error: err.message, code: err.code };
        }
    },

    // Login user
    async login(userId, password) {
        try {
            const email = idToEmail(userId);
            const userCredential = await auth.signInWithEmailAndPassword(email, password);
            const uid = userCredential.user.uid;

            const profile = await DB.getOne(`users/${uid}`);
            if (!profile) {
                await auth.signOut();
                return { success: false, error: 'User profile not found. Contact admin.' };
            }

            return { success: true, user: profile };
        } catch (err) {
            console.error('Auth.login error:', err);
            let errorMsg = 'Login failed. Please check your credentials.';
            if (err.code === 'auth/user-not-found') errorMsg = 'Account not found. Contact your admin for registration.';
            if (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') errorMsg = 'Invalid password. Please try again.';
            if (err.code === 'auth/too-many-requests') errorMsg = 'Too many failed attempts. Please try later.';
            return { success: false, error: errorMsg };
        }
    },

    // Logout
    async logout() {
        try {
            await auth.signOut();
            return { success: true };
        } catch (err) {
            console.error('Auth.logout error:', err);
            return { success: false, error: err.message };
        }
    },

    // Get current user profile
    async getCurrentUserProfile() {
        const user = auth.currentUser;
        if (!user) return null;
        return await DB.getOne(`users/${user.uid}`);
    },

    // Listen for auth state changes
    onAuthStateChanged(callback) {
        auth.onAuthStateChanged(callback);
    },

    // Get all registered users
    async getAllUsers() {
        try {
            const snapshot = await database.ref('chalkboard/users').once('value');
            const data = snapshot.val();
            if (!data) return [];
            return Object.values(data);
        } catch (err) {
            console.error('Auth.getAllUsers error:', err);
            return [];
        }
    },

    // Update user profile in RTDB (admin)
    async updateUserProfile(uid, updates) {
        try {
            updates.updatedAt = Date.now();
            await database.ref(`chalkboard/users/${uid}`).update(updates);
            return { success: true };
        } catch (err) {
            console.error('Auth.updateUserProfile error:', err);
            return { success: false, error: err.message };
        }
    },

    // Delete user profile from RTDB (effectively disables login)
    async deleteUserProfile(uid) {
        try {
            await database.ref(`chalkboard/users/${uid}`).remove();
            return { success: true };
        } catch (err) {
            console.error('Auth.deleteUserProfile error:', err);
            return { success: false, error: err.message };
        }
    },

    // Admin reset password: sign in with secondary, update password, sign out
    async adminResetPassword(userId, currentPassword, newPassword) {
        try {
            const email = idToEmail(userId);
            const userCredential = await secondaryAuth.signInWithEmailAndPassword(email, currentPassword);
            await userCredential.user.updatePassword(newPassword);
            await secondaryAuth.signOut();
            return { success: true };
        } catch (err) {
            console.error('Auth.adminResetPassword error:', err);
            let errorMsg = err.message;
            if (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') errorMsg = 'Current password is incorrect.';
            if (err.code === 'auth/weak-password') errorMsg = 'New password is too weak. Use at least 6 characters.';
            return { success: false, error: errorMsg };
        }
    },

    // Change own password (logged-in user)
    async changeOwnPassword(currentPassword, newPassword) {
        try {
            const user = auth.currentUser;
            if (!user) return { success: false, error: 'Not logged in.' };

            // Re-authenticate first
            const credential = firebase.auth.EmailAuthProvider.credential(user.email, currentPassword);
            await user.reauthenticateWithCredential(credential);
            await user.updatePassword(newPassword);
            return { success: true };
        } catch (err) {
            console.error('Auth.changeOwnPassword error:', err);
            let errorMsg = err.message;
            if (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') errorMsg = 'Current password is incorrect.';
            if (err.code === 'auth/weak-password') errorMsg = 'New password is too weak. Use at least 6 characters.';
            return { success: false, error: errorMsg };
        }
    }
};
