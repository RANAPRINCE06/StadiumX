# StadiumX Firebase Authentication Stabilization & Verification

**Document Version:** 1.0.0  
**Date:** 2026-11-28  
**Scope:** Verification Guide & Runbook for Firebase Authentication & Spring Boot Security Integration  

---

## 1. Summary of Completed Improvements

1. **Frontend Firebase Client (`src/shared/lib/firebase.ts`):**
   - Eliminated hardcoded API keys and JSON file fallbacks.
   - Enforced environment variable validation with descriptive warnings.
   - Guarded singleton initialization (`getApps().length > 0 ? getApp() : initializeApp(...)`).
   - Removed unauthenticated connection test side effects at module load.
   - Added user-facing error translation (`getAuthErrorMessage`).
   - Added standard methods: `signInWithGoogle`, `loginWithEmail`, `registerWithEmail`, `resetPassword`, `signOut`, `getFirebaseIdToken`.

2. **Login Screen (`src/screens/Login.tsx`):**
   - Removed all silent fallbacks to `signInAnonymously`.
   - Clear error banners for popup closures, popup blocking, network failures, and wrong credentials.
   - Added mode switcher (Sign In, Create Account, Reset Password).
   - Confined demo credential quick-fill strictly to development mode (`import.meta.env.DEV`).

3. **Application State & Role Management (`src/App.tsx`):**
   - Established single source of truth via `onAuthStateChange`.
   - Prevented insecure client-side role escalation (no indiscriminate email substring matching in production).
   - Asynchronous background synchronization to Firestore user profile.

4. **Spring Boot Security & Token Verification (`backend-java`):**
   - Added fail-fast validation in `ProductionFirebaseTokenVerifier` when in production profile.
   - Strictly prohibited `MockFirebaseTokenVerifier` in production environments.
   - Integrated Bearer token extraction and verification with PostgreSQL user JIT provisioning.

---

## 2. Configuration & Environment Reference

### Frontend Configuration (`.env`)
```env
VITE_FIREBASE_API_KEY="AIzaSy..."
VITE_FIREBASE_AUTH_DOMAIN="your-app.firebaseapp.com"
VITE_FIREBASE_PROJECT_ID="your-app"
VITE_FIREBASE_STORAGE_BUCKET="your-app.firebasestorage.app"
VITE_FIREBASE_MESSAGING_SENDER_ID="your-sender-id"
VITE_FIREBASE_APP_ID="your-app-id"
VITE_FIREBASE_FIRESTORE_DATABASE_ID="(default)"

VITE_API_URL="http://localhost:3001/api"
VITE_SPRING_API_URL="http://localhost:8080/api/v1"
```

### Backend Configuration (`backend-java/src/main/resources/application.yml` & `application-local.yml`)
```yaml
stadiumx:
  firebase:
    project-id: ${FIREBASE_PROJECT_ID:areana-493706}
    service-account-path: ${FIREBASE_CREDENTIALS_PATH:}
    mock-verifier-enabled: ${MOCK_FIREBASE_VERIFIER:false}
```

#### Local Development with Real Firebase Browser JWTs
By default, `SPRING_PROFILES_ACTIVE=local` loads `application-local.yml`, which sets `mock-verifier-enabled: ${MOCK_FIREBASE_VERIFIER:true}` (`MockFirebaseTokenVerifier` only accepts `mock-token:<uid>` strings, NOT real browser Firebase JWTs).

To authenticate real React frontend browser sessions against Spring Boot locally:
1. Ensure `MOCK_FIREBASE_VERIFIER=false` in the backend environment (do not modify production defaults).
2. Ensure `FIREBASE_PROJECT_ID` matches the frontend `VITE_FIREBASE_PROJECT_ID` (e.g., `areana-493706`).
3. Provide Google credentials via `FIREBASE_CREDENTIALS_PATH` (a local service account JSON outside version control) or Application Default Credentials (`gcloud auth application-default login`).
4. Never place service account keys or admin credentials in frontend `VITE_*` variables.

---

## 3. Verification Checklist

| Test Scenario | Verification Method | Expected Result |
| :--- | :--- | :--- |
| **Google Popup Closure** | Cancel Google sign-in popup | Displays: "Google sign-in popup was closed before completing authentication." |
| **Invalid Email/Password** | Submit wrong password | Displays: "Invalid email or password. Please verify your credentials." |
| **Weak Password** | Register with 3-char password | Displays: "Password must be at least 6 characters long." |
| **Valid Bearer Token** | `curl -H "Authorization: Bearer <token>" http://localhost:8080/api/v1/users/me` | HTTP 200 with UserProfile JSON envelope |
| **Missing Bearer Token** | `curl http://localhost:8080/api/v1/users/me` | HTTP 401 with standard ApiError envelope |
| **Production Mock Attempt** | Start Spring Boot with `-Dspring.profiles.active=prod -DMOCK_FIREBASE_VERIFIER=true` | Fails fast with `IllegalStateException` on startup |
