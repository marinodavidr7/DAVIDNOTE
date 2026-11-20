import { initializeApp, getApps } from 'firebase/app';
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged, User } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
const auth = getAuth(app);

const chatProvider = new GoogleAuthProvider();
chatProvider.addScope('https://www.googleapis.com/auth/chat.messages');
chatProvider.addScope('https://www.googleapis.com/auth/chat.messages.create');
chatProvider.addScope('https://www.googleapis.com/auth/chat.spaces');
chatProvider.addScope('https://www.googleapis.com/auth/chat.spaces.readonly');
chatProvider.setCustomParameters({ prompt: 'select_account' });

const gmailProvider = new GoogleAuthProvider();
gmailProvider.addScope('https://www.googleapis.com/auth/gmail.send');
gmailProvider.setCustomParameters({ prompt: 'select_account' });

let isSigningIn = false;
let cachedAccessToken: string | null = null;
let cachedUser: User | null = null;

function mapFirebaseAuthError(error: any): Error {
  const code = String(error?.code || '');
  const host = typeof window !== 'undefined' ? window.location.hostname : 'tu-dominio';
  if (code === 'auth/popup-blocked') {
    return new Error('El navegador bloqueó la ventana emergente de Google. Permite los popups para este sitio e intenta de nuevo.');
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return new Error('Cerraste la ventana de inicio de sesión antes de completar la autorización.');
  }
  if (code === 'auth/unauthorized-domain') {
    return new Error(
      `El dominio "${host}" aún no está autorizado en Firebase Auth (proyecto ${firebaseConfig.projectId}). Agrégalo en Firebase Console → Authentication → Settings → Authorized domains.`
    );
  }
  if (code === 'auth/internal-error') {
    return new Error(
      `No se pudo completar Google Sign-In en "${host}" (auth/internal-error). Verifica que "${host}" esté agregado en Authorized domains de Firebase (${firebaseConfig.projectId}) y que no haya bloqueadores de scripts o popups.`
    );
  }
  return error instanceof Error ? error : new Error(error?.message || 'Error al iniciar sesión con Google.');
}

async function signInWithProvider(targetProvider: GoogleAuthProvider): Promise<{ user: User; accessToken: string } | null> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, targetProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('No se recibió el token de acceso de Google. Intenta autorizar nuevamente.');
    }
    cachedAccessToken = credential.accessToken;
    cachedUser = result.user;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    console.error('Google sign in error:', error);
    throw mapFirebaseAuthError(error);
  } finally {
    isSigningIn = false;
  }
}

export const initChatAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    cachedUser = user;
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

export const chatGoogleSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  return signInWithProvider(chatProvider);
};

export const gmailGoogleSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  return signInWithProvider(gmailProvider);
};

export const getChatAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const getChatCurrentUser = (): User | null => {
  return cachedUser || auth.currentUser;
};

export const chatLogout = async () => {
  await auth.signOut();
  cachedAccessToken = null;
  cachedUser = null;
};

export interface ChatSpace {
  name: string;
  displayName?: string;
  type?: string;
  singleUserBotDm?: boolean;
}

export interface FetchSpacesResult {
  spaces: ChatSpace[];
  chatDisabled?: boolean;
  errorMessage?: string;
}

export const fetchChatSpaces = async (token: string): Promise<FetchSpacesResult> => {
  try {
    const res = await fetch('https://chat.googleapis.com/v1/spaces', {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });
    if (!res.ok) {
      const errText = await res.text();
      let isChatOff = false;
      try {
        const parsed = JSON.parse(errText);
        const msg = String(parsed?.error?.message || '').toLowerCase();
        if (msg.includes('google chat is turned off') || parsed?.error?.status === 'FAILED_PRECONDITION') {
          isChatOff = true;
        }
      } catch {}

      if (isChatOff) {
        console.warn('Google Chat está desactivado en la cuenta de Google utilizada.');
        return {
          spaces: [],
          chatDisabled: true,
          errorMessage: 'Google Chat está desactivado en tu cuenta de Google. Puedes usar un Webhook para enviar mensajes.'
        };
      }

      return {
        spaces: [],
        errorMessage: `No se pudieron cargar los espacios (Código ${res.status})`
      };
    }
    const data = await res.json();
    return {
      spaces: data.spaces || [],
      chatDisabled: false
    };
  } catch (err: any) {
    console.warn('Advertencia en fetchChatSpaces:', err?.message || err);
    return {
      spaces: [],
      errorMessage: err?.message || 'Error de conexión con Google Chat'
    };
  }
};

export const sendChatMessage = async (token: string, spaceName: string, text: string): Promise<any> => {
  try {
    const res = await fetch(`https://chat.googleapis.com/v1/spaces/${spaceName}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ text })
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Error sending message: ${errText}`);
    }
    return await res.json();
  } catch (err) {
    console.warn('sendChatMessage warning:', err);
    throw err;
  }
};

export const sendChatWebhookMessage = async (webhookUrl: string, text: string): Promise<any> => {
  const cleanUrl = webhookUrl.trim();
  if (!cleanUrl.startsWith('http')) {
    throw new Error('La URL del Webhook debe comenzar con https://');
  }
  const res = await fetch(cleanUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ text })
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Error en el Webhook de Google Chat: ${errText || res.statusText}`);
  }
  return await res.json();
};
