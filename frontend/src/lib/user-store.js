/**
 * user-store.js — API-based user authentication
 * Calls the FastAPI backend for registration and login.
 * Stores JWT token in sessionStorage.
 */

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';

// ── Token Management ─────────────────────────────────────────

export function getToken() {
  return sessionStorage.getItem('jwt_token');
}

export function setToken(token) {
  if (token) {
    sessionStorage.setItem('jwt_token', token);
  } else {
    sessionStorage.removeItem('jwt_token');
  }
}

export function clearAuth() {
  sessionStorage.removeItem('jwt_token');
  sessionStorage.removeItem('userData');
  sessionStorage.removeItem('isLoggedIn');
}

// ── API Helpers ──────────────────────────────────────────────

async function authFetch(path, body) {
  const url = `${API_BASE}${path}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = await response.json();

  if (!response.ok) {
    // FastAPI returns { detail: "..." } for errors
    const msg = data.detail || `Server error: ${response.status}`;
    throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }

  return data;
}

// ── Public API ────────────────────────────────────────────────

/**
 * Register a new user via backend API.
 * @param {{ email: string, password: string, first_name: string, last_name: string, branch: string }} data
 * @returns {Promise<object>} { success, token, user }
 */
export async function registerUser({ email, password, name_prefix, first_name, last_name, branch }) {
  const data = await authFetch('/auth/register', {
    email,
    password,
    name_prefix,
    first_name,
    last_name,
    branch,
    role: 'student',
  });

  // Store token
  setToken(data.token);

  return data.user;
}

/**
 * Login with email + password via backend API.
 * @param {string} email
 * @param {string} password
 * @returns {Promise<object>} user object
 */
export async function loginUser(email, password) {
  const data = await authFetch('/auth/login', { email, password });

  // Store token
  setToken(data.token);

  return data.user;
}

/**
 * Get all registered users (no longer available in API-based auth).
 */
export function getAllUsers() {
  return [];
}
