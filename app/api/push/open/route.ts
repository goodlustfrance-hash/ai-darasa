import { getCurrentUser } from "@/lib/auth";

export const dynamic="force-dynamic";
export async function GET(req:Request) {
  const user=await getCurrentUser();
  const id=new URL(req.url).searchParams.get("thread");
  if(id==="demo-ios-b" || id==="demo-android-a")
    return new Response(null,{status:303,headers:{Location:"/clic?thread="+id,"Cache-Control":"no-store"}});
  const query=id && /^[\w-]{1,36}$/.test(id)?"?thread="+encodeURIComponent(id):"";
  const path=user?.role==="STUDENT" ? "/student/messages"+query :
    user?.role==="PRO_ADMIN" ? "/admin-pro/messages"+query :
    !user && query ? "/login?next="+encodeURIComponent("/api/push/open"+query) : "/login";
  return new Response(null,{status:303,headers:{Location:path,"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
}
