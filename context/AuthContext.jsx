
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

import { supabase } from '../lib/supabase';

const AuthContext = createContext(null);

// Convert Supabase technical errors into readable messages.
const friendlyMessage = (error) => {
  const text = (error?.message || '').toLowerCase();

  if (text.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please try again.';
  }

  if (
    text.includes('already registered') ||
    error?.code === 'user_already_exists'
  ) {
    return 'An account with this email already exists.';
  }

  if (text.includes('fetch') || text.includes('network')) {
    return 'Could not connect. Check your internet and try again.';
  }

  if (text.includes('email not confirmed')) {
    return 'Please confirm your email first. Check your inbox for the link.';
  }

  if (
    text.includes('expired or is invalid') ||
    text.includes('otp')
  ) {
    return 'That code is wrong or has expired. Check it, or request a new code.';
  }

  if (text.includes('different from the old password')) {
    return 'Choose a password you have not used before.';
  }

  if (text.includes('session') && text.includes('missing')) {
    return 'This reset link has expired. Please request a new one.';
  }

  if (
    text.includes('rate limit') ||
    text.includes('security purposes')
  ) {
    return 'Too many attempts. Please wait a moment and try again.';
  }

  return 'Something went wrong. Please try again.';
};

export const AuthProvider = ({ children }) => {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  const quiet = useRef(false);

  // Current authenticated user's role.
  const [roleState, setRoleState] = useState({
    userId: null,
    role: 'member',
  });

  // Listen for authentication changes.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        if (quiet.current) return;

        setSession(nextSession);
        setLoading(false);
      }
    );

    return () => {
      data.subscription.unsubscribe();
    };
  }, []);

  const userId = session?.user?.id ?? null;

  // Determine whether the authenticated account is an admin or member.
  useEffect(() => {
    if (!userId) {
      setRoleState({
        userId: null,
        role: 'member',
      });

      return undefined;
    }

    let cancelled = false;

    const loadRole = async () => {
      try {
        // user_roles is the source of truth for account roles.
        const { data: roleData, error: roleError } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', userId)
          .maybeSingle();

        if (roleError) throw roleError;

        let role =
          roleData?.role === 'admin' ? 'admin' : 'member';

        // Fallback for installations that use the is_admin() RPC.
        if (role === 'member') {
          const { data: serverSaysAdmin, error: rpcError } =
            await supabase.rpc('is_admin');

          if (!rpcError && serverSaysAdmin === true) {
            role = 'admin';
          }
        }

        if (!cancelled) {
          setRoleState({
            userId,
            role,
          });
        }
      } catch (error) {
        console.error('Unable to load user role:', error);

        if (!cancelled) {
          setRoleState({
            userId,
            role: 'member',
          });
        }
      }
    };

    loadRole();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const roleLoading =
    userId !== null && roleState.userId !== userId;

  const role = roleLoading ? 'member' : roleState.role;

  const isAdmin = !roleLoading && role === 'admin';
  const isMember = !roleLoading && role === 'member';

  const user = session
    ? {
        id: session.user.id,
        name: session.user.user_metadata?.full_name || '',
        email: session.user.email,
      }
    : null;

  // LOGIN
  const login = async (email, password) => {
    try {
      const { data, error } =
        await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });

      if (error) {
        return {
          ok: false,
          message: friendlyMessage(error),
        };
      }

      if (!data.session) {
        return {
          ok: false,
          message: 'Unable to create a login session. Please try again.',
        };
      }

      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        message: friendlyMessage(error),
      };
    }
  };

  // REGISTRATION
  const register = async (name, email, password) => {
    quiet.current = true;

    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: {
            full_name: name.trim(),
          },
        },
      });

      if (error) {
        return {
          ok: false,
          message: friendlyMessage(error),
        };
      }

      const needsConfirmation = !data.session;

      // Do not automatically log in after registration.
      if (data.session) {
        await supabase.auth.signOut();
      }

      return {
        ok: true,
        needsConfirmation,
      };
    } catch (error) {
      return {
        ok: false,
        message: friendlyMessage(error),
      };
    } finally {
      quiet.current = false;
    }
  };

  // REQUEST PASSWORD RESET
  const requestPasswordReset = async (email) => {
    try {
      const { error } =
        await supabase.auth.resetPasswordForEmail(
          email.trim().toLowerCase()
        );

      if (error) {
        return {
          ok: false,
          message: friendlyMessage(error),
        };
      }

      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        message: friendlyMessage(error),
      };
    }
  };

  // STEP 1 OF 2: CHECK THE 6-DIGIT RESET CODE
  // A correct code opens a short recovery session. While the person picks a
  // new password, that session must NOT log them in to the app, so `quiet`
  // stays on until updateResetPassword() or cancelPasswordReset() finishes.
  const verifyResetCode = async (email, code) => {
    quiet.current = true;

    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: code.trim(),
        type: 'recovery',
      });

      if (error || !data?.session) {
        quiet.current = false;

        return {
          ok: false,
          message: error
            ? friendlyMessage(error)
            : 'That code is wrong or has expired. Check it, or request a new code.',
        };
      }

      return { ok: true };
    } catch (error) {
      quiet.current = false;

      return {
        ok: false,
        message: friendlyMessage(error),
      };
    }
  };

  // STEP 2 OF 2: SAVE THE NEW PASSWORD (only after verifyResetCode succeeded)
  const updateResetPassword = async (newPassword) => {
    try {
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) {
        const text = (updateError.message || '').toLowerCase();
        const expired = text.includes('session');

        if (expired) {
          quiet.current = false;
        }

        return {
          ok: false,
          expired,
          message: friendlyMessage(updateError),
        };
      }

      // Finish: end the recovery session so the person logs in normally.
      await supabase.auth.signOut();
      quiet.current = false;

      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        message: friendlyMessage(error),
      };
    }
  };

  // Leave the reset flow (back button, different email, closing the screen).
  const cancelPasswordReset = async () => {
    try {
      await supabase.auth.signOut();
    } catch {
      // Nothing to clean up if the session is already gone.
    } finally {
      quiet.current = false;
    }
  };

  // LOGOUT
  const logout = async () => {
    try {
      const { error } = await supabase.auth.signOut();

      if (error) {
        return {
          ok: false,
          message: friendlyMessage(error),
        };
      }

      setSession(null);

      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        message: friendlyMessage(error),
      };
    }
  };

  const value = {
    user,
    role,

    isLoggedIn: user !== null,

    isAdmin,
    isMember,

    roleLoading,
    loading,

    login,
    register,
    requestPasswordReset,
    verifyResetCode,
    updateResetPassword,
    cancelPasswordReset,
    logout,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      'useAuth must be used inside <AuthProvider>.'
    );
  }

  return context;
};
