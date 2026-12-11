const FIREBASE_CONFIG = {"apiKey":"AIzaSyD2YqsXlDdyWAt0R9zXWs8QHN1GTsVZRWA","authDomain":"tcg-art-atlas.firebaseapp.com","projectId":"tcg-art-atlas","appId":"1:1042950505907:web:2a6d337f35480b152ef7c6"};
const FIREBASE_SDK = '13.4.0';

function authErrorMessage(error) {
  const messages = {
    'auth/popup-closed-by-user': '',
    'auth/cancelled-popup-request': '',
    'auth/popup-blocked': 'Consenti la finestra di accesso e riprova.',
    'auth/network-request-failed': 'Connessione non disponibile. Riprova tra poco.',
    'auth/unauthorized-domain': 'Per accedere con Google usa la versione online del sito.',
    'auth/operation-not-supported-in-this-environment': 'Per accedere con Google usa la versione online del sito.',
    'auth/operation-not-allowed': 'Accesso Google momentaneamente non disponibile.',
  };
  return messages[error?.code] ?? 'Accesso non riuscito. Riprova.';
}

async function loadGoogleAuth() {
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK}`;
  const [app, sdk] = await Promise.all([
    import(`${base}/firebase-app.js`),
    import(`${base}/firebase-auth.js`),
  ]);
  const config = FIREBASE_CONFIG;
  const auth = sdk.getAuth(app.getApps()[0] || app.initializeApp(config));
  const provider = new sdk.GoogleAuthProvider();
  provider.setCustomParameters({prompt:'select_account'});
  let anonymousSignIn;
  return {
    observe: callback => sdk.onAuthStateChanged(auth, callback),
    signIn: () => sdk.signInWithPopup(auth, provider),
    signOut: () => sdk.signOut(auth),
    async favorites(uid, validate) {
      const store = await import(`${base}/firebase-firestore.js`);
      return globalThis.TCG_LIBRARIES.firestoreLibraryAdapter(store,store.getFirestore(auth.app),uid,validate);
    },
    async submitObservation(entry) {
      await auth.authStateReady();
      if (!auth.currentUser) {
        anonymousSignIn ||= sdk.signInAnonymously(auth).finally(() => { anonymousSignIn=null; });
        await anonymousSignIn;
      }
      const store = await import(`${base}/firebase-firestore.js`);
      return globalThis.TCG_REVIEW_NOTES.saveObservation(store,store.getFirestore(auth.app),auth,entry);
    },
  };
}

function bindGoogleAccount({menu, login, logout, name, status, onUser = () => {}}, load = loadGoogleAuth) {
  let client, preparation;
  const document = logout.ownerDocument;
  const confirmation = document?.getElementById('logout-confirm');
  const showConfirmation = open => {
    if (!confirmation) return;
    confirmation.hidden = !open;
    logout.setAttribute('aria-expanded', String(open));
    if (!open) return;
    const anchor = logout.getBoundingClientRect();
    const width = confirmation.offsetWidth;
    const center = anchor.left + anchor.width / 2;
    const bounded = Math.min(document.documentElement.clientWidth - width / 2 - 8, Math.max(width / 2 + 8, center));
    confirmation.style.setProperty('--logout-offset', `${bounded - center}px`);
  };
  const message = text => { status.textContent = text; status.hidden = !text; };
  const prepare = () => {
    if (preparation) return preparation;
    login.disabled = true;
    message('Caricamento account…');
    preparation = load().then(api => {
      client = api;
      client.observe(user => {
        // Anonymous submissions must preserve the guest favorites and login menu.
        if (user?.isAnonymous) user=null;
        name.textContent = user?.displayName || user?.email || '';
        name.hidden = !user;
        login.hidden = !!user;
        logout.hidden = !user;
        if (!user) showConfirmation(false);
        onUser(user, uid => client.favorites(uid, globalThis.TCG_LIBRARIES.validate));
      });
      login.disabled = false;
      message('');
    }).catch(error => {
      preparation = null;
      console.warn('Firebase Auth:', error.code || error.name, error.message);
      login.disabled = false;
      message(authErrorMessage(error));
    });
    return preparation;
  };
  menu.addEventListener('toggle', () => {
    if (menu.open) prepare();
    else showConfirmation(false);
  });
  prepare();
  login.addEventListener('click', async () => {
    if (login.disabled) return;
    if (!client) { await prepare(); return; }
    login.disabled = true;
    message('');
    try { await client.signIn(); }
    catch (error) { message(authErrorMessage(error)); }
    finally { login.disabled = false; }
  });
  if (confirmation) {
    const cancel = () => { showConfirmation(false); logout.focus({preventScroll:true}); };
    logout.addEventListener('click', () => showConfirmation(confirmation.hidden));
    confirmation.querySelector('#logout-no').addEventListener('click', cancel);
    document.addEventListener('click', event => {
      if (!confirmation.hidden && !confirmation.contains(event.target) && !logout.contains(event.target)) showConfirmation(false);
    }, true);
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !confirmation.hidden) {
        event.preventDefault();
        event.stopPropagation();
        cancel();
      }
    }, true);
    document.defaultView.addEventListener('resize', () => {
      if (!confirmation.hidden) showConfirmation(true);
    });
  }
  (confirmation?.querySelector('#logout-yes')||logout).addEventListener('click', async () => {
    showConfirmation(false);
    if (!client) return;
    logout.disabled = true;
    try { await client.signOut(); message(''); }
    catch (error) { message(authErrorMessage(error)); }
    finally { logout.disabled = false; }
  });
  return {
    async submitObservation(entry) {
      await prepare();
      if (!client) throw new Error('Accesso non disponibile. Riprova tra poco. Il testo resta disponibile.');
      return client.submitObservation(entry);
    },
  };
}

if (typeof document !== 'undefined') {
  const byId = id => document.getElementById(id);
  globalThis.TCG_ACCOUNT=bindGoogleAccount({menu:byId('site-menu'),login:byId('google-login'),logout:byId('google-logout'),name:byId('account-name'),status:byId('auth-status'),onUser:(user,connect) => window.dispatchEvent(new CustomEvent('tcg-account-changed',{detail:{uid:user?.uid || null,connect}}))});
}
