import { getCurrentUser } from "@/lib/auth";

export const dynamic="force-dynamic";
export async function GET() {
  const user=await getCurrentUser();
  const path=user?.role==="STUDENT" ? "/student/messages" :
    user?.role==="PRO_ADMIN" ? "/admin-pro/messages" : "/login";
  return new Response(null,{status:303,headers:{Location:path,"Cache-Control":"private, no-store"}});
}
