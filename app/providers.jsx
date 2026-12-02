"use client";
import { createContext,useContext,useEffect,useState } from "react";
import { createClient } from "../lib/supabase";
const AuthContext=createContext({user:null,loading:true});
export function AuthProvider({children}){
 const [user,setUser]=useState(null);const [loading,setLoading]=useState(true);
 useEffect(()=>{
  const supabase=createClient();
  if(!supabase){setLoading(false);return;}
  supabase.auth.getSession().then(({data})=>{setUser(data.session?.user??null);setLoading(false);});
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{setUser(session?.user??null);setLoading(false);});
  return ()=>subscription.unsubscribe();
 },[]);
 return <AuthContext.Provider value={{user,loading}}>{children}</AuthContext.Provider>;
}
export const useAuth=()=>useContext(AuthContext);
