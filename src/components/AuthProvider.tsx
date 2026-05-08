import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, User, signInWithPopup, GoogleAuthProvider, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { UserProfile, UserRole } from '../types';

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  signIn: (role: UserRole) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setUser(user);
      if (user) {
        try {
          const docRef = doc(db, 'users', user.uid);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            setProfile(docSnap.data() as UserProfile);
          } else {
            setProfile(null);
          }
        } catch (error) {
          console.error("Profile fetch error:", error);
        }
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const [isSigningIn, setIsSigningIn] = useState(false);

  const signIn = async (role: UserRole) => {
    if (isSigningIn) return;
    
    try {
      setIsSigningIn(true);
      setLoading(true);
      
      const provider = new GoogleAuthProvider();
      // Force prompt select_account to help with session stickiness in iframes
      provider.setCustomParameters({ prompt: 'select_account' });
      
      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      const docRef = doc(db, 'users', user.uid);
      const docSnap = await getDoc(docRef);

      let finalProfile: UserProfile;

      if (!docSnap.exists()) {
        finalProfile = {
          uid: user.uid,
          email: user.email || '',
          role: role,
          displayName: user.displayName || 'Anonymous',
        };
        await setDoc(docRef, finalProfile);
      } else {
        const existingProfile = docSnap.data() as UserProfile;
        if (existingProfile.role !== role) {
          const confirmSwitch = window.confirm(`You are currently registered as a ${existingProfile.role}. Would you like to switch your role to ${role}?`);
          if (confirmSwitch) {
            finalProfile = { ...existingProfile, role };
            await setDoc(docRef, finalProfile);
          } else {
            finalProfile = existingProfile;
          }
        } else {
          finalProfile = existingProfile;
        }
      }
      
      setProfile(finalProfile);
    } catch (error: any) {
      // Silence common UI actions that aren't real "errors"
      if (error.code === 'auth/popup-closed-by-user' || error.code === 'auth/cancelled-popup-request') {
        console.log("User cancelled login flow.");
        return;
      }
      
      console.error("Sign In Error:", error);
      alert(`Login failed: ${error.message || 'Check your internet connection or try a different account.'}`);
    } finally {
      setLoading(false);
      setIsSigningIn(false);
    }
  };

  const logout = () => signOut(auth);

  return (
    <AuthContext.Provider value={{ user, profile, loading, signIn, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
