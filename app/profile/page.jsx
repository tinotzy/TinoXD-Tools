"use client";
import {useEffect} from "react";
import Link from "next/link";
import {createClient} from "../../lib/supabase";
import {useAuth} from "../providers";
export default function ProfilePage(){
 const {user,loading}=useAuth();
 useEffect(()=>{if(!loading&&!user)window.location.replace("/login");},[loading,user]);
 if(loading||!user)return <main className="auth-page"><p>Loading account...</p></main>;
 const displayName=user.user_metadata?.full_name||user.user_metadata?.name||"Tino Tools user";
 return <main className="auth-page"><section className="auth-panel profile-panel"><div className="section-kicker">ACCOUNT / PROFILE</div><h1>Your account.</h1><div className="profile-avatar">{(displayName||user.email||"T").slice(0,1).toUpperCase()}</div><h2>{displayName}</h2><p>{user.email}</p><button className="auth-submit" onClick={async()=>{const supabase=createClient();if(supabase){await supabase.auth.signOut();window.location.href="/";}}}>Sign out</button><Link className="auth-back" href="/">← Back to tools</Link></section></main>;
}
