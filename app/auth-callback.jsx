import { Redirect } from 'expo-router';

// The Google / Facebook login returns to gymsubscription://auth-callback.
// The session is finished inside AuthContext, so this screen only has to
// send the person on; the navigation guards in _layout.jsx pick the right
// place (member tabs, admin, or back to welcome).
export default function AuthCallback() {
  return <Redirect href="/" />;
}
