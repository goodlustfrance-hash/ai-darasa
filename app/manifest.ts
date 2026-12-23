import type { MetadataRoute } from "next";

export default function manifest():MetadataRoute.Manifest {
  return {
    name:"AI Darasa", short_name:"AI Darasa", id:"/", scope:"/", start_url:"/", display:"standalone",
    background_color:"#f8f6f0", theme_color:"#0b203a",
    icons:[192,512].map(n=>({src:`/darasa-${n}.png`,sizes:`${n}x${n}`,type:"image/png"})),
  };
}
