const FIREBASE_CONFIG = {"apiKey":"AIzaSyD2YqsXlDdyWAt0R9zXWs8QHN1GTsVZRWA","authDomain":"tcg-art-atlas.firebaseapp.com","projectId":"tcg-art-atlas","appId":"1:1042950505907:web:2a6d337f35480b152ef7c6"};
const FIREBASE_SDK = '13.4.0';
const hostingDomains = ['tcg-art-atlas.web.app','tcg-art-atlas.firebaseapp.com'];

function googleAuthEnvironment(location, media, navigator) {
  const hosted = location.protocol === 'https:' && hostingDomains.includes(location.hostname);
  return {domain: hosted ? location.hostname : FIREBASE_CONFIG.authDomain,
    redirect: hosted && (media.matches || navigator.standalone === true)};
}

function authErrorMessage(error) {
  const messages = {
    'auth/popup-closed-by-user': '',
    'auth/cancelled-popup-request': '',
    'auth/popup-blocked': 'Consenti la finestra di accesso e riprova.',
    'auth/missing-initial-state': 'La sessione di accesso non è stata ritrovata. Riapri il sito in Safari o Chrome e riprova.',
    'auth/web-storage-unsupported': 'Il browser non consente di salvare la sessione. Riapri il sito in Safari o Chrome e riprova.',
    'auth/user-mismatch': 'Seleziona lo stesso account Google già connesso.',
    'auth/requires-recent-login': 'Conferma di nuovo la tua identità con Google.',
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
  const environment = googleAuthEnvironment(location, matchMedia('(display-mode: standalone)'), navigator);
  const config = {...FIREBASE_CONFIG,authDomain:environment.domain};
  const auth = sdk.getAuth(app.getApps()[0] || app.initializeApp(config));
  const provider = new sdk.GoogleAuthProvider();
  provider.setCustomParameters({prompt:'select_account'});
  let anonymousSignIn;
  return {
    observe: callback => sdk.onAuthStateChanged(auth, callback),
    redirectResult: () => sdk.getRedirectResult(auth),
    signIn: () => environment.redirect ? sdk.signInWithRedirect(auth, provider) : sdk.signInWithPopup(auth, provider),
    signOut: () => sdk.signOut(auth),
    async deleteAccount(purgeLibrary) {
      const user=auth.currentUser;
      if (!user || user.isAnonymous) throw new Error('Effettua il login per eliminare l’account.');
      const {authTime}=await sdk.getIdTokenResult(user);
      if (!(Date.now()-Date.parse(authTime)<4*60_000)) {
        if (environment.redirect) {
          await sdk.reauthenticateWithRedirect(user,provider);
          return false;
        }
        await sdk.reauthenticateWithPopup(user,provider);
      }
      if (auth.currentUser?.uid!==user.uid) throw Object.assign(new Error('Account cambiato'),{code:'auth/user-mismatch'});
      const store=await import(`${base}/firebase-firestore.js`);
      const db=store.getFirestore(auth.app);
      await purgeLibrary(user.uid,async () => {
        const snapshot=await store.getDocsFromServer(store.collection(db,'users',user.uid,'favorites'));
        if(snapshot.empty)return;
        const batch=store.writeBatch(db);
        for(const entry of snapshot.docs) batch.delete(entry.ref);
        await batch.commit();
      },() => sdk.deleteUser(user));
      return true;
    },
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

function bindGoogleAccount({menu, login, logout, name, status, onUser = () => {}, beforeSignOut = () => {}, purgeLibrary}, load = loadGoogleAuth) {
  let client, preparation;
  const document = logout.ownerDocument;
  const confirmation = document?.getElementById('logout-confirm');
  const deleteButton=document?.getElementById('delete-account');
  const deleteDialog=document?.getElementById('delete-account-dialog');
  const deleteStatus=document?.getElementById('delete-account-status');
  const showConfirmation = open => {
    if (!confirmation) return;
    logout.setAttribute('aria-expanded', String(open));
    const usePopover = open && logout.closest('.site-menu-panel') && typeof confirmation.showPopover === 'function';
    if (!usePopover && confirmation.hasAttribute('popover')) {
      confirmation.hidePopover();
      confirmation.removeAttribute('popover');
      confirmation.style.removeProperty('left');
      confirmation.style.removeProperty('top');
    }
    confirmation.hidden = !open;
    if (!open) return;
    if (usePopover && !confirmation.matches(':popover-open')) {
      confirmation.setAttribute('popover','manual');
      confirmation.showPopover();
    }
    const anchor = logout.getBoundingClientRect();
    const width = confirmation.offsetWidth;
    const center = anchor.left + anchor.width / 2;
    const bounded = Math.min(document.documentElement.clientWidth - width / 2 - 8, Math.max(width / 2 + 8, center));
    if (usePopover) {
      const height = confirmation.offsetHeight;
      const below = anchor.bottom + 8;
      const upward = below + height > document.documentElement.clientHeight - 8;
      const top = upward ? Math.max(8,anchor.top - height - 8) : below;
      const left = bounded - width / 2;
      confirmation.toggleAttribute('data-upward',upward);
      confirmation.style.setProperty('--logout-pointer-x',`${center - left}px`);
      confirmation.style.left = `${left}px`;
      confirmation.style.top = `${top}px`;
      return;
    }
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
        if(deleteButton) {
          deleteButton.hidden=!user;
          deleteButton.disabled=!user;
        }
        if (!user) showConfirmation(false);
        onUser(user, uid => client.favorites(uid, globalThis.TCG_LIBRARIES.validate));
      });
      login.disabled = false;
      message('');
      client.redirectResult?.().then(result=>{
        if(result?.operationType==='reauthenticate' && deleteDialog) {
          menu.open=false;
          deleteStatus.textContent='';
          deleteDialog.showModal();
        }
      }).catch(error=>{if(menu.offsetWidth)menu.open=true;message(authErrorMessage(error));});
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
    try { beforeSignOut(); await client.signOut(); message(''); }
    catch (error) { message(authErrorMessage(error)); }
    finally { logout.disabled = false; }
  });
  deleteButton?.addEventListener('click',()=>{
    menu.open=false;
    deleteStatus.textContent='';
    deleteDialog.showModal();
  });
  deleteDialog?.addEventListener('submit',async event=>{
    event.preventDefault();
    const form=event.target;
    const controls=form.querySelectorAll('button');
    if(!client || controls[0].disabled)return;
    for(const control of controls)control.disabled=true;
    deleteDialog.setAttribute('aria-busy','true');
    deleteStatus.textContent='Eliminazione in corso…';
    try {
      if(await client.deleteAccount(purgeLibrary)){
        deleteDialog.close();
        if(menu.offsetWidth)menu.open=true;
        message('Account eliminato.');
      }
    }catch(error){
      deleteStatus.textContent=error.code ? authErrorMessage(error)||'Eliminazione annullata.' : error.message||'Eliminazione non riuscita. Riprova.';
    }finally{
      deleteDialog.removeAttribute('aria-busy');
      for(const control of controls)control.disabled=false;
    }
  });
  deleteDialog?.addEventListener('cancel',event=>{
    if(deleteDialog.hasAttribute('aria-busy'))event.preventDefault();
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
  globalThis.TCG_ACCOUNT=bindGoogleAccount({menu:byId('site-menu'),login:byId('google-login'),logout:byId('google-logout'),name:byId('account-name'),status:byId('auth-status'),beforeSignOut:()=>globalThis.TCG_BEFORE_SIGN_OUT?.(),purgeLibrary:(...args)=>globalThis.TCG_PURGE_LIBRARY(...args),onUser:(user,connect) => window.dispatchEvent(new CustomEvent('tcg-account-changed',{detail:{uid:user?.uid || null,connect}}))});
}
