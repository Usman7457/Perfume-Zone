import { createContext, useContext, useState, useEffect } from 'react';

const FALLBACK_USERS = [
  {
    id: 1,
    name: 'Perfume Zone Admin',
    email: 'admin@perfumezone.uk',
    role: 'admin',
    joinedDate: 'Jan 2026'
  }
];

async function syncUserToServer(userObj) {
  try {
    const res = await fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(userObj)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data.error || 'User sync failed.' };
    }
    return { ok: true, user: data.user };
  } catch {
    return { ok: true, offline: true };
  }
}

const AuthContext = createContext(null);

const SESSION_KEY = 'perfumezone_user';
const USERS_KEY = 'perfumezone_users_store';

const sanitizeUser = (u) => {
  if (!u) return null;
  const { password, password_hash, ...safe } = u;
  return safe;
};

function loadUsersStore() {
  try {
    const raw = JSON.parse(localStorage.getItem(USERS_KEY));
    if (Array.isArray(raw) && raw.length > 0) {
      return raw;
    }
  } catch {}
  return [...FALLBACK_USERS];
}

function persistUsersStore(list) {
  try {
    localStorage.setItem(USERS_KEY, JSON.stringify(list));
  } catch {}
}

export function AuthProvider({ children }) {
  const [usersStore, setUsersStore] = useState(loadUsersStore);

  useEffect(() => {
    let ignore = false;
    fetch('/api/users')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (ignore || !data || !Array.isArray(data.users)) return;
        const sanitized = data.users.map(sanitizeUser).filter((u) => u?.email);
        setUsersStore(sanitized);
        persistUsersStore(sanitized);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, []);
  const [user, setUser] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SESSION_KEY));
      if (saved && saved.email) {
        return saved;
      }
    } catch {}
    return null;
  });

  const persistSession = (safeUser) => {
    setUser(safeUser);
    try {
      if (safeUser) localStorage.setItem(SESSION_KEY, JSON.stringify(safeUser));
      else localStorage.removeItem(SESSION_KEY);
    } catch {}
  };

  const login = async (emailInput, passwordInput) => {
    const cleanEmail = String(emailInput || '').trim().toLowerCase();
    const pass = String(passwordInput || '');

    if (!cleanEmail || !pass) {
      return { ok: false, error: 'Please enter both your email address and password.' };
    }

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password: pass })
      });
      const data = await res.json();
      if (res.ok && data.user) {
        const safe = sanitizeUser(data.user);
        persistSession(safe);
        return { ok: true, user: safe };
      }
      if (data && data.error && res.status !== 500) {
        return { ok: false, error: data.error };
      }
    } catch {
      // Fallback to local store if offline
    }

    const latestUsers = loadUsersStore();
    const found = latestUsers.find(
      (u) => (u.email || '').trim().toLowerCase() === cleanEmail && u.password === pass
    );

    if (!found) {
      return { ok: false, error: 'Invalid email address or password. Please check your credentials.' };
    }

    const safe = sanitizeUser(found);
    persistSession(safe);
    return { ok: true, user: safe };
  };

  const register = async ({
    name,
    email,
    password,
    phone = '',
    address = '',
    apartment = '',
    city = '',
    postcode = '',
    country = 'United Kingdom'
  }) => {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanName = String(name || '').trim();
    const pass = String(password || '');

    if (!cleanName) return { ok: false, error: 'Full name is required.' };
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) return { ok: false, error: 'Please enter a valid email address.' };
    if (pass.length < 6) return { ok: false, error: 'Password must be at least 6 characters long.' };

    const newUser = {
      id: Date.now(),
      name: cleanName,
      email: cleanEmail,
      password: pass,
      role: 'customer',
      phone: phone.trim(),
      address: address.trim(),
      apartment: apartment.trim(),
      city: city.trim(),
      postcode: postcode.trim(),
      country: country || 'United Kingdom',
      joinedDate: new Date().toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
    };

    const serverRes = await syncUserToServer({ ...newUser, isRegistration: true });
    if (!serverRes.ok) {
      return { ok: false, error: serverRes.error || 'An account with this email already exists. Please sign in instead.' };
    }

    const saved = serverRes.user ? sanitizeUser(serverRes.user) : sanitizeUser(newUser);
    const latestUsers = loadUsersStore().filter((u) => (u.email || '').toLowerCase() !== cleanEmail);
    const next = [...latestUsers, saved];
    setUsersStore(next);
    persistUsersStore(next);
    persistSession(saved);
    return { ok: true, user: saved };
  };

  const updateProfile = async (updates) => {
    if (!user) return { ok: false, error: 'Not signed in' };
    const cleanEmail = user.email.toLowerCase();

    const payload = {
      ...user,
      ...updates,
      email: user.email,
      role: user.role
    };

    const serverRes = await syncUserToServer(payload);
    const updatedSafe = serverRes.user ? sanitizeUser(serverRes.user) : sanitizeUser(payload);

    const latestUsers = loadUsersStore();
    const idx = latestUsers.findIndex((u) => (u.email || '').toLowerCase() === cleanEmail);
    if (idx >= 0) {
      latestUsers[idx] = { ...latestUsers[idx], ...updatedSafe };
    } else {
      latestUsers.push(updatedSafe);
    }
    setUsersStore([...latestUsers]);
    persistUsersStore(latestUsers);
    persistSession(updatedSafe);
    return { ok: true, user: updatedSafe };
  };

  const logout = () => {
    persistSession(null);
  };

  // Admin account CRUD helpers
  const saveUserAdmin = async (payload) => {
    const cleanEmail = String(payload.email || '').trim().toLowerCase();
    if (!cleanEmail) return { ok: false, error: 'Email is required.' };

    const latestUsers = loadUsersStore();
    const idx = latestUsers.findIndex((u) => (u.email || '').toLowerCase() === cleanEmail);

    const recordToSave =
      idx >= 0
        ? {
          ...latestUsers[idx],
          ...payload,
          email: cleanEmail,
          ...(payload.password ? { password: payload.password } : {})
        }
        : {
          id: Date.now(),
          name: payload.name || cleanEmail.split('@')[0],
          email: cleanEmail,
          password: payload.password || 'Customer@123',
          role: payload.role === 'admin' ? 'admin' : 'customer',
          phone: payload.phone || '',
          address: payload.address || '',
          apartment: payload.apartment || '',
          city: payload.city || '',
          postcode: payload.postcode || '',
          country: payload.country || 'United Kingdom',
          joinedDate: new Date().toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
        };

    const serverRes = await syncUserToServer(recordToSave);
    if (!serverRes.ok) {
      return { ok: false, error: serverRes.error || 'Failed to save user account.' };
    }

    const savedRecord = serverRes.user ? sanitizeUser(serverRes.user) : sanitizeUser(recordToSave);
    if (idx >= 0) {
      latestUsers[idx] = savedRecord;
    } else {
      latestUsers.push(savedRecord);
    }

    setUsersStore([...latestUsers]);
    persistUsersStore(latestUsers);

    // Sync active session if editing current signed-in user
    if (user && user.email.toLowerCase() === cleanEmail) {
      persistSession(savedRecord);
    }
    return { ok: true };
  };

  const deleteUserAdmin = async (emailToDelete) => {
    const cleanEmail = String(emailToDelete || '').trim().toLowerCase();
    if (user && user.email.toLowerCase() === cleanEmail) {
      return { ok: false, error: 'You cannot delete your own active admin account.' };
    }
    try {
      await fetch('/api/users/' + encodeURIComponent(cleanEmail), { method: 'DELETE' });
    } catch {}
    const next = loadUsersStore().filter((u) => (u.email || '').toLowerCase() !== cleanEmail);
    setUsersStore(next);
    persistUsersStore(next);
    return { ok: true };
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAdmin: user?.role === 'admin',
        isAuthenticated: !!user,
        login,
        register,
        updateProfile,
        logout,
        allUsers: usersStore.map(sanitizeUser),
        saveUserAdmin,
        deleteUserAdmin
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

