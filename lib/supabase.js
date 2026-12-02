import {createBrowserClient} from "@supabase/ssr";
let client;
export function createClient(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)return null;
 if(!client)client=createBrowserClient(url,key);
 return client;
}
