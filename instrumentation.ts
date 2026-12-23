export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NODE_ENV === "production" &&
      process.env.NEXT_PHASE !== "phase-production-build") {
    const {sweepTrash}=await import("./lib/db/corbeille");
    let busy=false;
    const run=async()=>{
      if(busy)return;
      busy=true;
      try { await sweepTrash(); } catch { console.error("trash sweep failed"); }
      finally {busy=false;}
    };
    setTimeout(run,60000).unref();
    setInterval(run,3600000).unref();
  }
}
