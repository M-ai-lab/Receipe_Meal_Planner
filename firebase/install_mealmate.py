"""Run beside app.js with py install_mealmate.py. Requires Python 3.8+."""
from pathlib import Path
import os, tempfile
root = Path(__file__).resolve().parent
path = root/'app.js'
backup = root/'app.before-firebase.js'
if not path.exists(): raise SystemExit('Put this script in the same folder as app.js.')
raw = path.read_bytes()
s = raw.decode('utf-8-sig').replace('\r\n','\n')
if backup.exists() or 'startMealMateAuth' in s: raise SystemExit('Existing backup or Firebase installation detected. No changes made.')
def replace(a,b):
    global s
    if s.count(a)!=1: raise SystemExit('Different app.js version. No changes made. Check section '+a[:50])
    s=s.replace(a,b)
def section(a,b,c):
    i=s.find(a)
    j=s.find(b,i+len(a))
    if i<0 or j<0 or j-i>1200: raise SystemExit('Different app.js version. No changes made. Check section '+a)
    replace(s[i:j],c+'\n\n')
section('let state;', 'function save() {',"""let state = clone(defaults);
let firebaseReady = false, account = null, sdk, session, working = false;
function loadAccount(user) {
    state = clone(defaults);
    if (!user) return;
    try {
        const saved = JSON.parse(localStorage.getItem('mealmate-v1:' + user.uid) || '{}');
        Object.assign(state, saved);
    } catch {}
    state.profile.email = user.email || '';
    state.profile.name ||= user.displayName || '';
}""")
replace("localStorage.setItem('mealmate-v1', JSON.stringify(state));","if (account) localStorage.setItem('mealmate-v1:' + account.uid, JSON.stringify(state));")
replace('function render() {',"""function render() {
    if (!firebaseReady) {
        app.textContent = 'Connecting to Firebase…';
        return;
    }
    if (!account && route() !== 'login') return go('login');
    if (account && route() === 'login') return go('discover');""")
replace('''<a href="#/login"
                        data-action="close-modal">''','''<a href="#/login"
                        data-action="logout">''')
section("case 'forgot':","case 'menu':","""case 'forgot':
        case 'google':
        case 'logout':
            ev.preventDefault();
            runMealMateAuth(a);
            break;""")
section("if (f.id === 'auth-form') {","// Recipe filters","""if (f.id === 'auth-form') {
        runMealMateAuth('submit', data);
        return;
    }""")
replace('// Demo authentication','// Firebase authentication')
replace("['name', 'email', 'goal']", "['name', 'goal']")
replace('name="${e(name)}"\n        type="${type}"','name="${e(name)}"\n        ${name === "email" && account ? "readonly" : ""}\n        type="${type}"')
s+="""

async function startMealMateAuth() {
    const cdn = 'https://www.gstatic.com/firebasejs/13.5.1/';
    try {
        const core = await import(cdn + 'firebase-app.js');
        sdk = await import(cdn + 'firebase-auth.js');
        session = sdk.getAuth(core.initializeApp({
            apiKey: 'AIzaSyArPuZOBynS8aFcw7L6Rl8mWGwMmOkV1qQ',
            authDomain: 'mealmate-6c16f.firebaseapp.com',
            projectId: 'mealmate-6c16f',
            storageBucket: 'mealmate-6c16f.firebasestorage.app',
            messagingSenderId: '997173143756',
            appId: '1:997173143756:web:b5ec4654e86b086c243a69'
        }));
        sdk.onAuthStateChanged(session, user => {
            if (dialog.open) dialog.close();
            if (account && account.uid !== user?.uid) {
                location.replace(location.pathname + location.search + '#/login');
                location.reload();
                return;
            }
            firebaseReady = true;
            account = user;
            loadAccount(user);
            render();
        });
    } catch (error) {
        console.error(error);
        app.textContent = 'Firebase could not load. Check your connection and refresh.';
    }
}
async function runMealMateAuth(kind, data) {
    if (working || !firebaseReady) return;
    working = true;
    const form = document.getElementById('auth-form');
    try {
        if (kind === 'logout') return await sdk.signOut(session);
        if (kind === 'google') return await sdk.signInWithPopup(session, new sdk.GoogleAuthProvider());
        const email = form.elements.email.value.trim();
        if (!form.elements.email.reportValidity()) return;
        if (kind === 'forgot') {
            await sdk.sendPasswordResetEmail(session, email);
            return toast('If the account exists, check your inbox for a reset link.');
        }
        const password = data.get('password');
        if (!data.has('name')) return await sdk.signInWithEmailAndPassword(session, email, password);
        const name = data.get('name').trim();
        if (!name) return toast('Enter your full name.');
        const {user} = await sdk.createUserWithEmailAndPassword(session, email, password);
        if (account?.uid === user.uid) {
            state.profile.name = name;
            save();
            render();
        }
        try { await sdk.updateProfile(user, {displayName: name}); }
        catch { toast('Account created. Update your name in Profile.'); }
    } catch (error) {
        toast(({
            'auth/invalid-credential': 'Check your email and password.',
            'auth/email-already-in-use': 'Email already registered. Try logging in.',
            'auth/weak-password': 'Choose a stronger password with at least 6 characters.',
            'auth/operation-not-allowed': 'Enable this provider in Firebase Authentication.',
            'auth/unauthorized-domain': 'Add this domain in Firebase Authentication settings.',
            'auth/popup-blocked': 'Allow popups for Google sign-in.',
            'auth/network-request-failed': 'Check your internet connection and retry.'
        })[error.code] || ('Authentication failed. ' + (error.code || 'Try again.')));
    } finally { working = false; }
}
startMealMateAuth();
"""
with tempfile.NamedTemporaryFile(dir=root,delete=False) as out:
    out.write(s.encode('utf-8'))
try:
    with backup.open('xb') as f: f.write(raw)
    os.replace(out.name,path)
finally:
    Path(out.name).unlink(missing_ok=True)
print('Firebase installed. Original saved as app.before-firebase.js. Refresh MealMate.')
