"use client";
import {useState} from "react";
import Link from "next/link";
import {createClient} from "../../lib/supabase";
export default function LoginPage(){
 const [mode,setMode]=useState("login");const [name,setName]=useState("");const [email,setEmail]=useState("");const [password,setPassword]=useState("");const [error,setError]=useState("");const [notice,setNotice]=useState("");const [busy,setBusy]=useState(false);
 async function submit(e){
  e.preventDefault();setError("");setNotice("");const supabase=createClient();
  if(!supabase){setError("Supabase belum dikonfigurasi. Tambahkan URL dan anon key di Environment Variables Vercel.");return;}
  setBusy(true);
  try{
   if(mode==="register"){
    const {data,error}=await supabase.auth.signUp({email,password,options:{data:{full_name:name.trim()},emailRedirectTo:window.location.origin+"/auth/callback"}});
    if(error)throw error;
    if(data.session)window.location.href="/profile";else setNotice("Pendaftaran berhasil. Periksa email untuk mengonfirmasi akun sebelum login.");
   }else{
    const {error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;window.location.href="/profile";
   }
  }catch(err){setError(err.message||"Terjadi kesalahan.");}finally{setBusy(false);}
 }
 async function google(){
  setError("");setNotice("");const supabase=createClient();
  if(!supabase){setError("Supabase belum dikonfigurasi. Tambahkan URL dan anon key di Vercel.");return;}
  setBusy(true);
  try{const {error}=await supabase.auth.signInWithOAuth({provider:"google",options:{redirectTo:window.location.origin+"/auth/callback"}});if(error)throw error;}
  catch(err){setError(err.message||"Login Google gagal.");setBusy(false);}
 }
 return <main className="auth-page"><div className="auth-wrap"><Link className="auth-brand" href="/"><span className="brand-mark">T.</span> TINO<span>TOOLS</span></Link><section className="auth-panel"><div className="section-kicker">YOUR TINO TOOLS ACCOUNT</div><h1>{mode==="login"?"Welcome back.":"Create your account."}</h1><p className="auth-sub">{mode==="login"?"Masuk untuk melanjutkan.":"Daftar untuk mulai menggunakan akun Tino Tools."}</p><button className="google-auth" onClick={google} disabled={busy}><b>G</b> Continue with Google</button><div className="auth-divider"><span>OR CONTINUE WITH EMAIL</span></div><form onSubmit={submit}>{mode==="register"&&<label>Nama<input value={name} onChange={e=>setName(e.target.value)} placeholder="Nama kamu" required/></label>}<label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="nama@email.com" required/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Minimal 6 karakter" minLength={6} required/></label><button className="auth-submit" disabled={busy}>{busy?"Please wait...":mode==="login"?"Sign in":"Create account"}</button></form>{error&&<p className="auth-error">{error}</p>}{notice&&<p className="auth-sub">{notice}</p>}<p className="auth-switch">{mode==="login"?"Belum punya akun?":"Sudah punya akun?"} <button onClick={()=>{setMode(mode==="login"?"register":"login");setError("");setNotice("");}}>{mode==="login"?"Daftar":"Login"}</button></p></section><Link className="auth-back" href="/">← Back to Tino Tools</Link></div></main>;
}
