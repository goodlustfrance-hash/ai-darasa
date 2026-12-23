import { requireProAdmin, AuthError } from "@/lib/auth";
import { canManage, changeTrash, listTrash } from "@/lib/db/corbeille";
export const dynamic = "force-dynamic";

async function handle(req:Request) {
  try {
    const me=await requireProAdmin();
    if(!canManage(me)) return new Response(null,{status:403});
    if(req.method==="GET") return Response.json(await listTrash(me),{headers:{"Cache-Control":"private, no-store"}});
    if(!req.headers.get("content-type")?.startsWith("application/json"))return new Response(null,{status:415});
    const data=await req.json().catch(()=>null);
    if(typeof data?.id!=="string" || !Number.isSafeInteger(data.at))return new Response(null,{status:400});
    const ok=await changeTrash(me,data.id,data.at,req.method==="PATCH");
    return new Response(null,{status:ok?204:409});
  } catch(e) {
    return new Response(null,{status:e instanceof AuthError?403:500});
  }
}
export {handle as GET,handle as PATCH,handle as DELETE};
