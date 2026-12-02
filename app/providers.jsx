"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../lib/firebase";
const AuthContext=createContext({user:null,loading:true});
export function AuthProvider({children}) {
 const [user,setUser]=useState(null); const [loading,setLoading]=useState(true);
 useEffect(()=>{if(!auth){setLoading(false);return;}return onAuthStateChanged(auth,(next)=>{setUser(next);setLoading(false);});},[]);
 return <AuthContext.Provider value={{user,loading}}>{children}</AuthContext.Provider>;
}
export const useAuth=()=>useContext(AuthContext);
