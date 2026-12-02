import {NextResponse} from "next/server";
import {createServerClient} from "@supabase/ssr";
export async function GET(request){
 const url=new URL(request.url);const code=url.searchParams.get("code");
 if(code){
  let response=NextResponse.redirect(new URL("/profile",url.origin));
  const supabase=createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,{
   cookies:{getAll(){return request.cookies.getAll();},setAll(cookies){cookies.forEach(({name,value,options})=>response.cookies.set(name,value,options));}}
  });
  const {error}=await supabase.auth.exchangeCodeForSession(code);
  if(!error)return response;
 }
 return NextResponse.redirect(new URL("/login?error=oauth",url.origin));
}
